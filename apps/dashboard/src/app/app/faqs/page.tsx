"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Faq = {
  id: string;
  question: string;
  answer: string;
  tags: string;
};

export default function FaqsPage() {
  const [items, setItems] = useState<Faq[]>([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setItems(await api<Faq[]>("/crm/faqs"));
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/crm/faqs", {
        method: "POST",
        body: JSON.stringify({ question, answer, tags }),
      });
      setQuestion("");
      setAnswer("");
      setTags("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function remove(id: string) {
    await api(`/crm/faqs/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>FAQs del negocio</h1>
          <p>Base de conocimiento usada por el agente de voz</p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="grid" style={{ gridTemplateColumns: "1fr 1.2fr" }}>
        <form className="panel" onSubmit={create}>
          <div className="field">
            <label>Pregunta</label>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Respuesta</label>
            <textarea
              rows={4}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Tags</label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="horario,precio"
            />
          </div>
          <button className="btn">Añadir FAQ</button>
        </form>
        <div className="panel">
          {items.map((f) => (
            <div
              key={f.id}
              style={{
                borderBottom: "1px solid var(--border)",
                padding: "0.8rem 0",
              }}
            >
              <strong>{f.question}</strong>
              <p style={{ color: "var(--muted)", margin: "0.35rem 0" }}>
                {f.answer}
              </p>
              <div className="row">
                <span className="badge">{f.tags || "sin tags"}</span>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => remove(f.id)}
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
