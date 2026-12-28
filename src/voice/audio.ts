export function encodePcm(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

export class VoiceAudio {
  private readonly context = new AudioContext({ latencyHint: "interactive" });
  private readonly input = this.context.createAnalyser();
  private readonly output = this.context.createAnalyser();
  private readonly inputSamples = new Float32Array(this.input.fftSize);
  private readonly outputSamples = new Float32Array(this.output.fftSize);
  private stream?: MediaStream;
  private source?: MediaStreamAudioSourceNode;
  private capture?: AudioWorkletNode;
  private readonly playing = new Set<AudioBufferSourceNode>();
  private nextStart = 0;
  private playbackStart = 0;

  constructor() {
    this.output.connect(this.context.destination);
  }

  activity() {
    if (this.context.state !== "running") return;
    const now = this.context.currentTime;
    const playing = now >= this.playbackStart && now < this.nextStart;
    this.input.getFloatTimeDomainData(this.inputSamples);
    if (playing) this.output.getFloatTimeDomainData(this.outputSamples);
    return { playing, input: this.inputSamples, output: this.outputSamples };
  }

  get inputRate() {
    return this.context.sampleRate;
  }

  async prepare(signal: AbortSignal, onDeviceLost: () => void) {
    await this.context.resume();
    signal.throwIfAborted();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (signal.aborted) {
      stream.getTracks().forEach((track) => track.stop());
      signal.throwIfAborted();
    }
    this.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.addEventListener("ended", onDeviceLost, { once: true });
    }
    await this.context.audioWorklet.addModule("/microphone-worklet.js");
  }

  startCapture(send: (pcm: ArrayBuffer) => void, onError: () => void) {
    if (!this.stream) throw new Error("Microphone is unavailable.");
    this.source = this.context.createMediaStreamSource(this.stream);
    this.capture = new AudioWorkletNode(this.context, "microphone-capture", {
      channelCount: 1,
      channelCountMode: "explicit",
      numberOfOutputs: 0,
    });
    this.capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) => send(event.data);
    this.capture.addEventListener("processorerror", onError, { once: true });
    this.source.connect(this.capture);
    this.source.connect(this.input);
  }

  play(data: string) {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    if (!bytes.length || bytes.length % 2 !== 0) throw new Error("Gemini returned invalid audio.");
    const pcm = new DataView(bytes.buffer);
    const audio = this.context.createBuffer(1, bytes.length / 2, 24_000);
    const samples = audio.getChannelData(0);
    for (let index = 0; index < samples.length; index++) {
      samples[index] = pcm.getInt16(index * 2, true) / 32768;
    }

    const source = this.context.createBufferSource();
    source.buffer = audio;
    source.connect(this.output);
    source.onended = () => {
      this.playing.delete(source);
      source.disconnect();
    };
    const start = Math.max(this.nextStart, this.context.currentTime + 0.025);
    if (this.nextStart <= this.context.currentTime) this.playbackStart = start;
    source.start(start);
    this.playing.add(source);
    this.nextStart = start + audio.duration;
  }

  interrupt() {
    for (const source of this.playing) source.stop();
    this.playing.clear();
    this.nextStart = 0;
    this.playbackStart = 0;
  }

  close() {
    this.source?.disconnect();
    this.capture?.port.close();
    this.capture?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.interrupt();
    void this.context.close().catch(() => undefined);
  }
}
