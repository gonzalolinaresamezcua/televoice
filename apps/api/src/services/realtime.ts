import { REALTIME_TOOLS, buildSystemPrompt } from "@televoice/voice-agent";
import type { TenantConfig } from "@televoice/shared";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { parseTenantConfig } from "../lib/tenant";

export function realtimeConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

export async function buildRealtimeSessionConfig(tenantId: string) {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
  });
  const config = parseTenantConfig(tenant);
  const faqs = await prisma.faq.findMany({
    where: { tenantId, active: true },
    take: 30,
  });
  const faqText = faqs
    .map((f) => `P: ${f.question}\nR: ${f.answer}`)
    .join("\n\n");

  const instructions = buildSystemPrompt({
    businessName: tenant.name,
    config,
    faqText,
  });

  return {
    type: "realtime" as const,
    model: env.OPENAI_REALTIME_MODEL,
    instructions,
    tools: REALTIME_TOOLS,
    tool_choice: "auto" as const,
    audio: {
      input: {
        transcription: { model: "gpt-4o-mini-transcribe" },
        turn_detection: { type: "server_vad" },
      },
      output: {
        voice: env.OPENAI_REALTIME_VOICE,
      },
    },
    config,
  };
}

/**
 * Interfaz unificada WebRTC: el servidor autentica con la API key
 * y negocia SDP con /v1/realtime/calls (no expone la clave al navegador).
 */
export async function createRealtimeCall(params: {
  sdp: string;
  tenantId: string;
  safetyIdentifier: string;
}): Promise<{ sdpAnswer: string; model: string; voice: string }> {
  if (!env.OPENAI_API_KEY) {
    throw new Error(
      "OPENAI_API_KEY no configurada. La voz Realtime requiere clave OpenAI."
    );
  }

  const session = await buildRealtimeSessionConfig(params.tenantId);
  const { config: _cfg, ...sessionPayload } = session;

  const fd = new FormData();
  fd.set("sdp", params.sdp);
  fd.set("session", JSON.stringify(sessionPayload));

  const response = await fetch("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      "OpenAI-Safety-Identifier": params.safetyIdentifier,
    },
    body: fd,
  });

  const sdpAnswer = await response.text();
  if (!response.ok) {
    throw new Error(
      `OpenAI Realtime error (${response.status}): ${sdpAnswer.slice(0, 500)}`
    );
  }

  return {
    sdpAnswer,
    model: env.OPENAI_REALTIME_MODEL,
    voice: env.OPENAI_REALTIME_VOICE,
  };
}

export type { TenantConfig };
