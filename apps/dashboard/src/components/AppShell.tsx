"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken, setToken } from "@/lib/api";

const links = [
  { href: "/app", label: "Resumen" },
  { href: "/app/agenda", label: "Agenda" },
  { href: "/app/leads", label: "Leads" },
  { href: "/app/agente", label: "Agente de voz" },
  { href: "/app/conversaciones", label: "Conversaciones" },
  { href: "/app/faqs", label: "FAQs" },
  { href: "/app/ajustes", label: "Ajustes" },
];

type Me = {
  name: string;
  email: string;
  tenant: { name: string; slug: string; sector: string };
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/");
      return;
    }
    api<Me>("/auth/me")
      .then(setMe)
      .catch(() => {
        setToken(null);
        router.replace("/");
      });
  }, [router]);

  function logout() {
    setToken(null);
    router.replace("/");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <strong>TeleVoice</strong>
          <span>{me?.tenant.name || "Cargando…"}</span>
        </div>
        <nav className="nav">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={
                pathname === l.href ||
                (l.href !== "/app" && pathname.startsWith(l.href))
                  ? "active"
                  : ""
              }
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: "auto" }}>
          <div style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: 8 }}>
            {me?.email}
          </div>
          <button className="btn secondary" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
