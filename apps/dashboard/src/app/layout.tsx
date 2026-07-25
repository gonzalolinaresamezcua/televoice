import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TeleVoice",
  description:
    "Agente de voz con IA y CRM multi-tenant para atención telefónica 24/7",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
