"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Conversation = {
  id: string;
  channel: string;
  status: string;
  callerName?: string | null;
  callerPhone?: string | null;
  needsHuman: boolean;
  aiDisclosureSaid: boolean;
  startedAt: string;
  summary?: string | null;
  transcript: Array<{ role: string; content: string; at?: string }>;
};

export default function ConversacionesPage() {
  const [items, setItems] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Conversation[]>("/voice/conversations")
      .then(setItems)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Conversaciones</h1>
          <p>Logs, aviso de IA y trazabilidad para supervisión humana</p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="grid" style={{ gridTemplateColumns: "1fr 1.2fr" }}>
        <div className="panel">
          <table className="table">
            <thead>
              <tr>
                <th>Inicio</th>
                <th>Canal</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr
                  key={c.id}
                  style={{ cursor: "pointer" }}
                  onClick={() => setSelected(c)}
                >
                  <td>
                    {new Date(c.startedAt).toLocaleString("es-ES")}
                    <div style={{ color: "var(--muted)", fontSize: "0.8rem" }}>
                      {c.callerName || c.callerPhone || "Anónimo"}
                    </div>
                  </td>
                  <td>{c.channel}</td>
                  <td>
                    <span
                      className={
                        c.needsHuman ? "badge warn" : "badge"
                      }
                    >
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          {!selected ? (
            <p style={{ color: "var(--muted)" }}>
              Selecciona una conversación para ver el transcript.
            </p>
          ) : (
            <>
              <div className="row" style={{ marginBottom: "0.8rem" }}>
                <span className="badge">
                  IA avisada: {selected.aiDisclosureSaid ? "sí" : "no"}
                </span>
                {selected.needsHuman ? (
                  <span className="badge warn">takeover</span>
                ) : null}
              </div>
              <div className="chat">
                {selected.transcript.map((m, i) => (
                  <div
                    key={i}
                    className={`bubble ${
                      m.role === "user" ? "user" : "assistant"
                    }`}
                  >
                    <small style={{ opacity: 0.7 }}>{m.role}</small>
                    <div>{m.content}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
