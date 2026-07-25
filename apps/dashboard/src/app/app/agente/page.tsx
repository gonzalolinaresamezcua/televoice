"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { startRealtimeVoice, type RealtimeSession } from "@/lib/realtime";

type Msg = { role: "user" | "assistant" | "system"; content: string };

type RealtimeStatus = {
  configured: boolean;
  model: string;
  voice: string;
  productNote: string;
};

export default function AgentePage() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [mode, setMode] = useState("");
  const [needsHuman, setNeedsHuman] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const [rtInfo, setRtInfo] = useState<RealtimeStatus | null>(null);
  const sessionRef = useRef<RealtimeSession | null>(null);

  useEffect(() => {
    api<RealtimeStatus>("/voice/realtime/status")
      .then(setRtInfo)
      .catch(() => setRtInfo(null));
    return () => {
      sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  async function startLive() {
    setError("");
    setLoading(true);
    try {
      const session = await api<{
        conversationId: string;
        model: string;
        voice: string;
        disclosure: string | null;
      }>("/voice/realtime/session", {
        method: "POST",
        body: JSON.stringify({ callerName: "Llamada web Realtime" }),
      });
      setConversationId(session.conversationId);
      setNeedsHuman(false);
      setMode(`realtime · ${session.model}`);
      setMessages(
        session.disclosure
          ? [{ role: "system", content: `Aviso AI Act: ${session.disclosure}` }]
          : []
      );

      const live = await startRealtimeVoice({
        conversationId: session.conversationId,
        handlers: {
          onStatus: setLiveStatus,
          onUserTranscript: (t) =>
            setMessages((m) => [...m, { role: "user", content: t }]),
          onAssistantTranscript: (t) =>
            setMessages((m) => [...m, { role: "assistant", content: t }]),
          onNeedsHuman: () => setNeedsHuman(true),
          onError: (msg) => setError(msg),
        },
      });
      sessionRef.current = live;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error Realtime");
      setConversationId(null);
    } finally {
      setLoading(false);
    }
  }

  async function startText() {
    setError("");
    setLoading(true);
    try {
      const conv = await api<{
        id: string;
        disclosure: string | null;
      }>("/voice/conversations", {
        method: "POST",
        body: JSON.stringify({ channel: "chat", callerName: "Demo texto" }),
      });
      setConversationId(conv.id);
      setNeedsHuman(false);
      setMode("texto / demo");
      setLiveStatus("");
      setMessages(
        conv.disclosure
          ? [{ role: "assistant", content: conv.disclosure }]
          : []
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!conversationId || !text.trim()) return;
    const userText = text.trim();
    setText("");

    if (sessionRef.current) {
      setMessages((m) => [...m, { role: "user", content: userText }]);
      sessionRef.current.sendText(userText);
      return;
    }

    setMessages((m) => [...m, { role: "user", content: userText }]);
    setLoading(true);
    setError("");
    try {
      const res = await api<{
        reply: string;
        mode: string;
        needsHuman: boolean;
      }>(`/voice/conversations/${conversationId}/message`, {
        method: "POST",
        body: JSON.stringify({ text: userText }),
      });
      setMode(res.mode);
      setNeedsHuman(res.needsHuman);
      setMessages((m) => [...m, { role: "assistant", content: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  async function takeover() {
    if (!conversationId) return;
    await api(`/voice/conversations/${conversationId}/takeover`, {
      method: "POST",
      body: JSON.stringify({ note: "Takeover manual desde dashboard" }),
    });
    setNeedsHuman(true);
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        content: "Conversación marcada para atención humana.",
      },
    ]);
  }

  async function complete() {
    if (!conversationId) return;
    sessionRef.current?.stop();
    sessionRef.current = null;
    await api(`/voice/conversations/${conversationId}/complete`, {
      method: "POST",
    });
    setConversationId(null);
    setLiveStatus("");
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Agente de voz</h1>
          <p>
            Conversación speech-to-speech en tiempo real (OpenAI Realtime /
            equivalente API a GPT Live) con tools CRM.
          </p>
        </div>
        <div className="row">
          {!conversationId ? (
            <>
              <button
                className="btn"
                onClick={startLive}
                disabled={loading || rtInfo?.configured === false}
              >
                Llamada en vivo (Realtime)
              </button>
              <button
                className="btn secondary"
                onClick={startText}
                disabled={loading}
              >
                Modo texto / demo
              </button>
            </>
          ) : (
            <>
              <button className="btn secondary" onClick={takeover}>
                Takeover humano
              </button>
              <button className="btn secondary" onClick={complete}>
                Finalizar
              </button>
            </>
          )}
        </div>
      </div>

      {rtInfo ? (
        <div className="panel" style={{ marginBottom: "1rem" }}>
          <div className="row">
            <span className={`badge ${rtInfo.configured ? "" : "warn"}`}>
              {rtInfo.configured ? "Realtime listo" : "Falta OPENAI_API_KEY"}
            </span>
            <span className="badge">modelo {rtInfo.model}</span>
            <span className="badge">voz {rtInfo.voice}</span>
          </div>
          <p style={{ color: "var(--muted)", marginBottom: 0, marginTop: 10 }}>
            {rtInfo.productNote}
          </p>
        </div>
      ) : null}

      {error ? <div className="error">{error}</div> : null}

      <div className="panel">
        <div className="row" style={{ marginBottom: "0.8rem" }}>
          {mode ? <span className="badge">modo {mode}</span> : null}
          {liveStatus ? <span className="badge warn">{liveStatus}</span> : null}
          {needsHuman ? (
            <span className="badge danger">requiere humano</span>
          ) : null}
          {conversationId ? (
            <span className="badge">{conversationId.slice(0, 8)}</span>
          ) : null}
        </div>
        <div className="chat">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`bubble ${m.role === "user" ? "user" : "assistant"}`}
            >
              {m.content}
            </div>
          ))}
          {!messages.length ? (
            <div style={{ color: "var(--muted)" }}>
              Pulse «Llamada en vivo» para hablar por micrófono con el modelo
              Realtime (baja latencia, audio nativo). Sin API key use el modo
              texto/demo con tools CRM reales.
            </div>
          ) : null}
        </div>
        <form className="row" style={{ marginTop: "1rem" }} onSubmit={send}>
          <input
            style={{ flex: 1, background: "rgba(0,0,0,.25)", border: "1px solid var(--border)", color: "var(--text)", borderRadius: 10, padding: "0.7rem 0.8rem" }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              sessionRef.current
                ? "También puede escribir durante la llamada…"
                : "Escriba como si hablara por teléfono…"
            }
            disabled={!conversationId || loading}
          />
          <button className="btn" disabled={!conversationId || loading}>
            Enviar
          </button>
        </form>
      </div>
    </>
  );
}
