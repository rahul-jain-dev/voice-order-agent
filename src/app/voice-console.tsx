"use client";

import { useEffect, useRef, useState } from "react";
import { OrderSession } from "../orders/session";
import { Conversation, type TranscriptLine, type VoiceStatus } from "../voice/conversation";
import { OrderPanel } from "./order-panel";
import { VoiceActivity } from "./voice-activity";

export function VoiceConsole() {
  const active = useRef<Conversation | null>(null);
  const activeOrder = useRef<OrderSession | null>(null);
  const transcriptEnd = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [message, setMessage] = useState<string>();
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [order, setOrder] = useState(() => new OrderSession().snapshot());
  const [feedback, setFeedback] = useState("");
  const inProgress = status === "microphone" || status === "connecting" || status === "connected";

  useEffect(() => () => active.current?.close(), []);

  useEffect(() => {
    const container = transcriptEnd.current?.parentElement;
    if (container) container.scrollTop = container.scrollHeight;
  }, [lines]);

  function start() {
    if (active.current || order.status === "confirmed") return;
    setLines([]);
    setMessage(undefined);
    setFeedback("");
    const orderSession = new OrderSession((snapshot, update) => {
      setOrder(snapshot);
      setFeedback(update);
    });
    activeOrder.current = orderSession;
    setOrder(orderSession.snapshot());
    const conversation = new Conversation({
      status: (nextStatus, detail) => {
        setStatus(nextStatus);
        setMessage(detail);
        if (nextStatus === "error" || nextStatus === "ended") active.current = null;
      },
      transcript: setLines,
    }, orderSession);
    active.current = conversation;
    void conversation.start();
  }

  function end() {
    active.current?.close();
    active.current = null;
    setStatus("ended");
    setMessage(undefined);
  }

  function newOrder() {
    active.current?.close();
    active.current = null;
    activeOrder.current = null;
    setStatus("idle");
    setMessage(undefined);
    setLines([]);
    setOrder(new OrderSession().snapshot());
    setFeedback("");
  }

  return (
    <main className="workspace">
      <header className="workspace-header">
        <div className="brand-mark" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        <span>Wholesale Voice Agent</span>
      </header>

      <div className="workspace-intro">
        <h1>Take a wholesale order</h1>
        <p>Speak in Hindi, English or Hinglish to find products, build an order and confirm it.</p>
      </div>

      <div className="workspace-grid">
        <section className="surface voice-session" aria-labelledby="voice-title">
          <h2 id="voice-title">Voice session</h2>
          <VoiceActivity status={status} conversation={active} />
          <div className="session-actions">
            {(inProgress || order.status !== "confirmed") && (
              <button className="primary-button" type="button" onClick={start} disabled={inProgress}>
                Start conversation
              </button>
            )}
            {inProgress && <button className="secondary-button" type="button" onClick={end}>End conversation</button>}
          </div>
          {message && <p role={status === "error" ? "alert" : "status"} className={status === "error" ? "session-error" : "muted mt-3 text-sm"}>{message}</p>}
        </section>

        <OrderPanel
          order={order}
          feedback={feedback}
          canConfirm={status === "connected"}
          onNewOrder={newOrder}
          onConfirm={(reviewId) => {
            if (active.current) activeOrder.current?.confirmFromPanel(reviewId);
          }}
        />

        <section className="surface transcript-panel" aria-labelledby="transcript-title">
          <h2 id="transcript-title">Live transcript</h2>
          <div className="transcript" role="log" aria-label="Conversation captions" tabIndex={0}>
            {lines.length ? lines.map((line) => (
              <div key={line.id} className={line.speaker === "agent" ? "caption-agent" : "caption-retailer"}>
                <div className="caption-speaker">{line.speaker === "agent" ? "Agent" : "You"}</div>
                <p>{line.text}</p>
              </div>
            )) : <p className="transcript-empty">{inProgress ? "Captions will appear here as you talk." : "Start a conversation to see captions here."}</p>}
            <div ref={transcriptEnd} />
          </div>
        </section>
      </div>
    </main>
  );
}
