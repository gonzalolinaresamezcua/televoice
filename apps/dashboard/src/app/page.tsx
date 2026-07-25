"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@demo.televoice");
  const [password, setPassword] = useState("demo1234");
  const [tenantSlug, setTenantSlug] = useState("clinica-demo");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await api<{ token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, tenantSlug }),
      });
      setToken(data.token);
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de acceso");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={onSubmit}>
        <h1>TeleVoice</h1>
        <p className="tagline">
          Agente de voz con IA y CRM para atención telefónica 24/7.
        </p>
        {error ? <div className="error">{error}</div> : null}
        <div className="field">
          <label>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label>Contraseña</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Tenant (slug)</label>
          <input
            value={tenantSlug}
            onChange={(e) => setTenantSlug(e.target.value)}
          />
        </div>
        <button className="btn" disabled={loading} style={{ width: "100%" }}>
          {loading ? "Entrando…" : "Entrar al panel"}
        </button>
        <p className="tagline" style={{ marginTop: "1rem", marginBottom: 0 }}>
          Demo: admin@demo.televoice / demo1234 · clinica-demo
        </p>
      </form>
    </div>
  );
}
