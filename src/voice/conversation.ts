import { GoogleGenAI, VoiceActivityType, type LiveServerMessage, type Session } from "@google/genai";
import type { OrderSession } from "../orders/session";
import { encodePcm, VoiceAudio } from "./audio";
import { liveApiVersion, liveConfig, liveModel } from "./config";

export type Speaker = "retailer" | "agent";
export type TranscriptLine = { id: number; speaker: Speaker; text: string };
export type VoiceStatus = "idle" | "microphone" | "connecting" | "connected" | "ended" | "error";

class ConversationError extends Error {}

function isRateLimit(message: string) {
  return /quota|rate.limit|resource.?exhausted|\b429\b|too many/i.test(message);
}

function connectionError(code: number, reason: string) {
  if (code === 1013 || isRateLimit(reason)) {
    return "Gemini is busy or has reached its usage limit. Try again later.";
  }
  if (code === 1000 || /expir|go.?away/i.test(reason)) {
    return "The Gemini session ended. Start a new conversation to continue.";
  }
  if (code === 1008) {
    return "Gemini rejected the session. Check project access and Live API settings.";
  }
  return "The Gemini connection dropped. Check your network and start a new conversation.";
}

function startupError(error: unknown, stage: VoiceStatus) {
  if (error instanceof ConversationError) return error.message;
  if (error instanceof Error && isRateLimit(error.message)) return connectionError(1013, "");
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
      case "SecurityError":
        return "Microphone access was blocked. Allow access in your browser and try again.";
      case "NotFoundError":
        return "No microphone was found. Connect one and try again.";
      case "NotReadableError":
      case "AbortError":
        if (stage === "microphone") return "The microphone could not start. Check whether another application is using it.";
        break;
    }
  }
  if (stage === "microphone") return "Audio could not start. Try a current browser with microphone support.";
  return "Could not connect to Gemini Live. Check your network and try again.";
}

export class Conversation {
  private readonly abort = new AbortController();
  private audio?: VoiceAudio;
  private session?: Session;
  private connectTimer?: ReturnType<typeof setTimeout>;
  private endTimer?: ReturnType<typeof setTimeout>;
  private lines: TranscriptLine[] = [];
  private readonly openLines: Partial<Record<Speaker, number>> = {};
  private processing = false;
  private retailerSpeaking = false;

  activity() {
    const audio = this.audio?.activity();
    return { audio, processing: this.processing, retailerSpeaking: this.retailerSpeaking };
  }

  constructor(
    private readonly events: {
      status: (status: VoiceStatus, message?: string) => void;
      transcript: (lines: TranscriptLine[]) => void;
    },
    private readonly order: Pick<OrderSession, "execute" | "observeRetailer" | "observeAgentAudio" | "completeAgentTurn" | "interruptAgentTurn">,
  ) {}

  async start() {
    const signal = this.abort.signal;
    let stage: VoiceStatus = "microphone";
    this.events.status(stage);

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
        throw new ConversationError("Use localhost or HTTPS in a browser that supports microphone capture.");
      }

      const audio = new VoiceAudio();
      this.audio = audio;
      await audio.prepare(signal, () => this.finish("error", "Microphone disconnected. Reconnect it and try again."));
      signal.throwIfAborted();

      stage = "connecting";
      this.events.status(stage);
      this.connectTimer = setTimeout(() => {
        this.finish("error", "Connecting to Gemini took too long. Check your network and try again.");
      }, 20_000);

      const response = await fetch("/api/live-token", {
        method: "POST",
        cache: "no-store",
        signal,
      });
      const result: { token?: string; error?: string } = await response.json();
      if (!response.ok || !result.token) {
        throw new ConversationError(result.error ?? "Could not create a voice session. Try again.");
      }

      const client = new GoogleGenAI({
        apiKey: result.token,
        httpOptions: { apiVersion: liveApiVersion },
      });
      const session = await client.live.connect({
        model: liveModel,
        config: structuredClone(liveConfig),
        callbacks: {
          onmessage: (message) => this.receive(message),
          onclose: ({ code, reason }) => this.finish(
            this.session && [1000, 1001, 1006].includes(code) ? "ended" : "error",
            connectionError(code, reason),
          ),
        },
      });

      if (signal.aborted) {
        session.close();
        return;
      }

      this.session = session;
      clearTimeout(this.connectTimer);
      audio.startCapture((pcm) => {
        if (signal.aborted) return;
        try {
          session.sendRealtimeInput({
            audio: { data: encodePcm(pcm), mimeType: "audio/pcm;rate=" + audio.inputRate },
          });
        } catch {
          this.finish("error", "Microphone audio could not be sent. Start a new conversation.");
        }
      }, () => this.finish("error", "Microphone capture stopped unexpectedly. Start a new conversation."));
      this.events.status("connected");
    } catch (error) {
      if (!signal.aborted) this.finish("error", startupError(error, stage));
    }
  }

  close() {
    if (this.abort.signal.aborted) return;
    this.abort.abort();
    clearTimeout(this.connectTimer);
    clearTimeout(this.endTimer);
    this.audio?.close();
    this.session?.close();
  }

  private finish(status: "ended" | "error", message: string) {
    if (this.abort.signal.aborted) return;
    this.close();
    this.events.status(status, message);
  }

  private append(speaker: Speaker, text?: string, finished?: boolean) {
    const index = this.openLines[speaker];
    if (text) {
      if (index === undefined) {
        this.openLines[speaker] = this.lines.length;
        this.lines = [...this.lines, { id: this.lines.length, speaker, text }];
      } else {
        const lines = this.lines.slice();
        const line = lines[index];
        lines[index] = { ...line, text: line.text + text };
        this.lines = lines;
      }
      this.events.transcript(this.lines);
    }
    if (finished) delete this.openLines[speaker];
  }

  private receive(message: LiveServerMessage) {
    if (this.abort.signal.aborted) return;
    try {
      const signal = message.voiceActivity;
      const activity = signal?.voiceActivityType ?? (signal && "type" in signal ? signal.type : undefined);
      if (activity === VoiceActivityType.ACTIVITY_START) {
        this.retailerSpeaking = true;
        this.processing = false;
      }
      if (activity === VoiceActivityType.ACTIVITY_END) {
        this.retailerSpeaking = false;
        this.processing = true;
      }
      const content = message.serverContent;
      if (content) {
        const { interrupted, inputTranscription, outputTranscription } = content;
        if (interrupted) {
          this.audio?.interrupt();
          this.processing = false;
          this.order.interruptAgentTurn();
          delete this.openLines.agent;
        }
        if (inputTranscription?.finished && !interrupted && this.retailerSpeaking) {
          this.retailerSpeaking = false;
          this.processing = true;
        }
        this.order.observeRetailer(inputTranscription?.text, inputTranscription?.finished);
        this.append("retailer", inputTranscription?.text, inputTranscription?.finished);
        if (!interrupted) {
          this.append("agent", outputTranscription?.text, outputTranscription?.finished);
          for (const part of content.modelTurn?.parts ?? []) {
            const audio = part.inlineData;
            if (audio?.data && audio.mimeType?.startsWith("audio/pcm")) {
              this.retailerSpeaking = false;
              this.processing = true;
              this.audio?.play(audio.data);
              this.order.observeAgentAudio();
            }
          }
        }
        if (content.waitingForInput || content.generationComplete || content.turnComplete) {
          this.processing = false;
        }
        if (content.turnComplete) {
          this.retailerSpeaking = false;
          this.order.completeAgentTurn();
          delete this.openLines.retailer;
          delete this.openLines.agent;
        }
      }

      const canceled = message.toolCallCancellation?.ids ?? [];
      const calls = message.toolCall?.functionCalls?.filter(({ id }) => !canceled.includes(id ?? ""));
      if (calls?.length) {
        this.retailerSpeaking = false;
        this.processing = true;
        if (!this.session || calls.some(({ id, name }) => !id || !name)) {
          throw new ConversationError("Gemini sent an incomplete tool request. Start a new conversation.");
        }
        this.session.sendToolResponse({
          functionResponses: calls.map(({ id, name, args }) => ({
            id, name,
            response: this.order.execute(id ?? "", name ?? "", args),
          })),
        });
      }

      if (message.goAway && !this.endTimer) {
        const seconds = Number(message.goAway.timeLeft?.replace(/s$/, ""));
        const delay = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 5000;
        this.endTimer = setTimeout(() => this.finish("ended", "The Gemini session reached its time limit. Start another conversation."), delay);
      }
    } catch (error) {
      this.finish("error", error instanceof ConversationError ? error.message : "The voice session could not process a Gemini response. Try again.");
    }
  }
}
