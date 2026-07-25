"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Lead = {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  interest: string;
  status: string;
  score: number;
  notes?: string | null;
  createdAt: string;
};

export default function LeadsPage() {
  const [items, setItems] = useState<Lead[]>([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      setItems(await api<Lead[]>("/crm/leads"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function updateStatus(id: string, status: string) {
    await api(`/crm/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Leads</h1>
          <p>Cualificación y seguimiento de solicitudes</p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Lead</th>
              <th>Interés</th>
              <th>Score</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong>{l.name}</strong>
                  <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                    {l.phone || l.email || "Sin contacto"}
                  </div>
                </td>
                <td>{l.interest}</td>
                <td>{l.score}</td>
                <td>
                  <span className="badge">{l.status}</span>
                </td>
                <td className="row">
                  <button
                    className="btn secondary"
                    onClick={() => updateStatus(l.id, "qualified")}
                  >
                    Cualificar
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() => updateStatus(l.id, "won")}
                  >
                    Ganado
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() => updateStatus(l.id, "lost")}
                  >
                    Perdido
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
