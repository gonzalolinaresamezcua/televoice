"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Analytics = {
  appointments: number;
  leads: number;
  conversations: number;
  escalated: number;
  contacts: number;
  appointmentsByStatus: Array<{ status: string; count: number }>;
};

export default function DashboardPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Analytics>("/tenant/analytics")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Resumen operativo</h1>
          <p>Últimos 30 días · multi-tenant · trazabilidad AI Act / RGPD</p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="grid stats">
        <div className="panel stat">
          <div className="label">Citas / reservas</div>
          <div className="value">{data?.appointments ?? "—"}</div>
        </div>
        <div className="panel stat">
          <div className="label">Leads</div>
          <div className="value">{data?.leads ?? "—"}</div>
        </div>
        <div className="panel stat">
          <div className="label">Conversaciones</div>
          <div className="value">{data?.conversations ?? "—"}</div>
        </div>
        <div className="panel stat">
          <div className="label">Takeovers humanos</div>
          <div className="value">{data?.escalated ?? "—"}</div>
        </div>
      </div>
      <div className="panel" style={{ marginTop: "1rem" }}>
        <h3 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
          Estados de agenda
        </h3>
        <table className="table">
          <thead>
            <tr>
              <th>Estado</th>
              <th>Cantidad</th>
            </tr>
          </thead>
          <tbody>
            {(data?.appointmentsByStatus || []).map((row) => (
              <tr key={row.status}>
                <td>
                  <span className="badge">{row.status}</span>
                </td>
                <td>{row.count}</td>
              </tr>
            ))}
            {!data?.appointmentsByStatus?.length ? (
              <tr>
                <td colSpan={2} style={{ color: "var(--muted)" }}>
                  Sin datos todavía
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
