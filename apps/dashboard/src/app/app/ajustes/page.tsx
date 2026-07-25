"use client";

import { FormEvent, useEffect, useState } from "react";
import { SECTOR_LABELS, type Sector } from "@televoice/shared";
import { api } from "@/lib/api";

type Settings = {
  id: string;
  name: string;
  slug: string;
  sector: string;
  config: {
    timezone: string;
    language: string;
    slotMinutes: number;
    reminderHoursBefore: number;
    aiDisclosureEnabled: boolean;
    aiDisclosureText: string;
    systemPromptExtra: string;
  };
};

export default function AjustesPage() {
  const [data, setData] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    api<Settings>("/tenant/settings")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!data) return;
    setError("");
    setOk("");
    try {
      const updated = await api<Settings>("/tenant/settings", {
        method: "PUT",
        body: JSON.stringify({
          name: data.name,
          sector: data.sector,
          config: data.config,
        }),
      });
      setData(updated);
      setOk("Ajustes guardados");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  if (!data) {
    return (
      <>
        <div className="topbar">
          <div>
            <h1>Ajustes</h1>
            <p>Configuración del negocio (multi-tenant)</p>
          </div>
        </div>
        {error ? <div className="error">{error}</div> : <p>Cargando…</p>}
      </>
    );
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Ajustes</h1>
          <p>
            Tenant <strong>{data.slug}</strong> · prompts, horarios y
            cumplimiento
          </p>
        </div>
      </div>
      {error ? <div className="error">{error}</div> : null}
      {ok ? (
        <div className="panel" style={{ marginBottom: "1rem", color: "var(--ok)" }}>
          {ok}
        </div>
      ) : null}
      <form className="panel" onSubmit={save}>
        <div className="field">
          <label>Nombre del negocio</label>
          <input
            value={data.name}
            onChange={(e) => setData({ ...data, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Sector</label>
          <select
            value={data.sector}
            onChange={(e) => setData({ ...data, sector: e.target.value })}
          >
            {Object.entries(SECTOR_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Minutos por hueco</label>
          <input
            type="number"
            value={data.config.slotMinutes}
            onChange={(e) =>
              setData({
                ...data,
                config: {
                  ...data.config,
                  slotMinutes: Number(e.target.value),
                },
              })
            }
          />
        </div>
        <div className="field">
          <label>Instrucciones extra del agente</label>
          <textarea
            rows={4}
            value={data.config.systemPromptExtra}
            onChange={(e) =>
              setData({
                ...data,
                config: {
                  ...data.config,
                  systemPromptExtra: e.target.value,
                },
              })
            }
          />
        </div>
        <div className="field">
          <label>
            <input
              type="checkbox"
              checked={data.config.aiDisclosureEnabled}
              onChange={(e) =>
                setData({
                  ...data,
                  config: {
                    ...data.config,
                    aiDisclosureEnabled: e.target.checked,
                  },
                })
              }
            />{" "}
            Aviso de IA al inicio (AI Act)
          </label>
        </div>
        <div className="field">
          <label>Texto de transparencia</label>
          <textarea
            rows={3}
            value={data.config.aiDisclosureText}
            onChange={(e) =>
              setData({
                ...data,
                config: {
                  ...data.config,
                  aiDisclosureText: e.target.value,
                },
              })
            }
          />
        </div>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
          Sector actual:{" "}
          {SECTOR_LABELS[data.sector as Sector] || data.sector}
        </p>
        <button className="btn" type="submit">
          Guardar
        </button>
      </form>
    </>
  );
}
