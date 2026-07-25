"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Appointment = {
  id: string;
  title: string;
  service?: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  notes?: string | null;
  contact?: { name: string; phone?: string | null } | null;
};

export default function AgendaPage() {
  const [items, setItems] = useState<Appointment[]>([]);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("Consulta");
  const [startsAt, setStartsAt] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  async function load() {
    try {
      const data = await api<Appointment[]>("/crm/appointments");
      setItems(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api("/crm/appointments", {
        method: "POST",
        body: JSON.stringify({
          title,
          startsAt: new Date(startsAt).toISOString(),
          contactName,
          contactPhone,
          notify: true,
        }),
      });
      setContactName("");
      setContactPhone("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function setStatus(id: string, status: string) {
    await api(`/crm/appointments/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Agenda CRM</h1>
          <p>Altas, modificaciones, cancelaciones y estados</p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="grid" style={{ gridTemplateColumns: "1.1fr 1.4fr" }}>
        <form className="panel" onSubmit={create}>
          <h3 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
            Nueva cita
          </h3>
          <div className="field">
            <label>Título</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label>Inicio</label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Cliente</label>
            <input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Teléfono</label>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </div>
          <button className="btn">Crear</button>
        </form>
        <div className="panel">
          <table className="table">
            <thead>
              <tr>
                <th>Cuándo</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div>{a.title}</div>
                    <small style={{ color: "var(--muted)" }}>
                      {new Date(a.startsAt).toLocaleString("es-ES")}
                    </small>
                  </td>
                  <td>
                    {a.contact?.name || "—"}
                    <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      {a.contact?.phone}
                    </div>
                  </td>
                  <td>
                    <span
                      className={
                        a.status === "cancelled" ? "badge danger" : "badge"
                      }
                    >
                      {a.status}
                    </span>
                  </td>
                  <td className="row">
                    {a.status !== "cancelled" ? (
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => setStatus(a.id, "cancelled")}
                      >
                        Cancelar
                      </button>
                    ) : null}
                    {a.status === "confirmed" ? (
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => setStatus(a.id, "completed")}
                      >
                        Completar
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
