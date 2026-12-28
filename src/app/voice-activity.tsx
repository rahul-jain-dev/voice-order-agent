"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { Conversation, VoiceStatus } from "../voice/conversation";

const labels: Record<VoiceStatus, string> = {
  idle: "Ready",
  microphone: "Connecting",
  connecting: "Connecting",
  connected: "Listening",
  ended: "Disconnected",
  error: "Error",
};

type Activity = "listening" | "retailer" | "processing" | "agent";
const activeLabels: Record<Activity, string> = {
  listening: "Listening",
  retailer: "Listening · You’re speaking",
  processing: "Processing",
  agent: "Speaking · Agent",
};

export function VoiceActivity({ status, conversation }: {
  status: VoiceStatus;
  conversation: RefObject<Conversation | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [activity, setActivity] = useState<Activity>("listening");

  useEffect(() => {
    const surface = canvas.current;
    const drawing = surface?.getContext("2d");
    if (!surface || !drawing) return;

    let frame = 0;
    let lastSound = -Infinity;
    let width = 0;
    let height = 0;
    let lastActivity: Activity | undefined;
    const bars = 46;

    function draw(now: number) {
      if (!surface || !drawing) return;
      const state = status === "connected" ? conversation.current?.activity() : undefined;
      const audio = state?.audio;
      const pixelRatio = window.devicePixelRatio || 1;
      const nextWidth = Math.round(surface.clientWidth * pixelRatio);
      const nextHeight = Math.round(surface.clientHeight * pixelRatio);
      if (nextWidth !== width || nextHeight !== height) {
        surface.width = width = nextWidth;
        surface.height = height = nextHeight;
      }
      if (audio && !audio.playing) {
        let squareSum = 0;
        for (const value of audio.input) squareSum += value * value;
        if (Math.sqrt(squareSum / audio.input.length) >= 0.028) lastSound = now;
      }
      const retailer = !audio?.playing && (state?.retailerSpeaking || now - lastSound < 180);
      const current = audio?.playing ? "agent" : retailer ? "retailer" : state?.processing ? "processing" : "listening";
      if (current !== lastActivity) {
        setActivity(current);
        lastActivity = current;
      }

      const samples = audio?.playing ? audio.output : audio?.input;
      drawing.clearRect(0, 0, width, height);
      drawing.fillStyle = current === "agent" ? "#9fe7d2" : retailer ? "#f9d7a1" : "#527374";
      const gap = width * 0.015;
      const pitch = (width - gap * 2) / bars;
      for (let index = 0; index < bars; index++) {
        let peak = 0;
        if (samples) {
          const from = Math.floor(index * samples.length / bars);
          const to = Math.floor((index + 1) * samples.length / bars);
          for (let sample = from; sample < to; sample++) peak = Math.max(peak, Math.abs(samples[sample]));
        }
        const barHeight = Math.max(3 * pixelRatio, Math.min(height * 0.84, Math.sqrt(peak) * height * 0.87));
        drawing.fillRect(gap + pitch * index, (height - barHeight) / 2, pitch * 0.46, barHeight);
      }
      if (status === "connected") frame = requestAnimationFrame(draw);
    }

    const observer = new ResizeObserver(() => {
      if (status !== "connected") draw(0);
    });
    observer.observe(surface);
    draw(performance.now());
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [status, conversation]);

  const connected = status === "connected";
  return (
    <div className="voice-monitor">
      <div className="monitor-status" data-activity={connected ? activity : status} role="status">
        <span className="monitor-dot" aria-hidden="true" />
        {connected ? activeLabels[activity] : labels[status]}
      </div>
      <canvas className="voice-waveform" ref={canvas} aria-hidden="true" />
      <div className="monitor-legend" aria-hidden="true">
        <span><i className="legend-you" />You</span><span><i className="legend-agent" />Agent</span>
      </div>
    </div>
  );
}
