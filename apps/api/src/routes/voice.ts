import { Router } from "express";
import { z } from "zod";
import { createHash } from "crypto";
import { getUser, requireAuth, audit } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { parseTenantConfig } from "../lib/tenant";
import { handleAgentTurn } from "../services/agent";
import {
  createRealtimeCall,
  realtimeConfigured,
} from "../services/realtime";
import { runVoiceTool } from "../services/voiceTools";
import { env } from "../lib/env";

export const voiceRouter = Router();

voiceRouter.get("/realtime/status", requireAuth, async (_req, res) => {
  res.json({
    configured: realtimeConfigured(),
    model: env.OPENAI_REALTIME_MODEL,
    voice: env.OPENAI_REALTIME_VOICE,
    endpoint: "https://api.openai.com/v1/realtime/calls",
    productNote:
      "GPT Live (ChatGPT) no se expone como modelo API con ese nombre. TeleVoice usa OpenAI Realtime speech-to-speech (gpt-realtime-2.1), el equivalente público más cercano a conversación de voz en tiempo real estilo GPT Live.",
  });
});

voiceRouter.post("/realtime/session", requireAuth, async (req, res) => {
  const user = getUser(req);
  if (!realtimeConfigured()) {
    return res.status(503).json({
      error:
        "Realtime no configurado. Defina OPENAI_API_KEY para voz en tiempo real.",
      model: env.OPENAI_REALTIME_MODEL,
    });
  }

  const body = z
    .object({
      callerPhone: z.string().optional(),
      callerName: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const config = parseTenantConfig(tenant);

  const conversation = await prisma.conversation.create({
    data: {
      tenantId: user.tenantId,
      channel: "voice",
      callerPhone: body.data.callerPhone,
      callerName: body.data.callerName || "Llamada web Realtime",
      status: "active",
      transcriptJson: "[]",
      metaJson: JSON.stringify({
        transport: "webrtc",
        model: env.OPENAI_REALTIME_MODEL,
        voice: env.OPENAI_REALTIME_VOICE,
        aiDisclosureEnabled: config.aiDisclosureEnabled,
      }),
    },
  });

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "conversation.realtime.start",
    entity: "conversation",
    entityId: conversation.id,
  });

  res.status(201).json({
    conversationId: conversation.id,
    model: env.OPENAI_REALTIME_MODEL,
    voice: env.OPENAI_REALTIME_VOICE,
    disclosure: config.aiDisclosureEnabled ? config.aiDisclosureText : null,
  });
});

/**
 * Negociación SDP unificada: el navegador envía el offer SDP;
 * el backend autentica con OPENAI_API_KEY hacia /v1/realtime/calls.
 */
voiceRouter.post("/realtime/calls", requireAuth, async (req, res) => {
  const user = getUser(req);
  const conversationId = String(req.query.conversationId || "");
  if (!conversationId) {
    return res.status(400).json({ error: "conversationId requerido" });
  }

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, tenantId: user.tenantId },
  });
  if (!conversation) return res.status(404).json({ error: "No encontrada" });

  const sdp =
    typeof req.body === "string"
      ? req.body
      : typeof req.body?.sdp === "string"
        ? req.body.sdp
        : "";
  if (!sdp.includes("v=0")) {
    return res.status(400).json({ error: "SDP offer inválido" });
  }

  try {
    const safetyIdentifier = createHash("sha256")
      .update(`${user.tenantId}:${user.id}`)
      .digest("hex");
    const result = await createRealtimeCall({
      sdp,
      tenantId: user.tenantId,
      safetyIdentifier,
    });
    res.type("application/sdp").send(result.sdpAnswer);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error Realtime";
    res.status(502).json({ error: message });
  }
});

voiceRouter.post("/realtime/tool", requireAuth, async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      conversationId: z.string(),
      name: z.string(),
      arguments: z.record(z.unknown()).default({}),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const conversation = await prisma.conversation.findFirst({
    where: { id: body.data.conversationId, tenantId: user.tenantId },
  });
  if (!conversation) return res.status(404).json({ error: "No encontrada" });

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const config = parseTenantConfig(tenant);
  const result = await runVoiceTool({
    tenantId: user.tenantId,
    config,
    conversationId: conversation.id,
    name: body.data.name,
    args: body.data.arguments,
  });

  const transcript = JSON.parse(
    conversation.transcriptJson || "[]"
  ) as Array<Record<string, unknown>>;
  transcript.push({
    role: "tool",
    toolName: body.data.name,
    content: JSON.stringify(result),
    at: new Date().toISOString(),
  });
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      transcriptJson: JSON.stringify(transcript),
      needsHuman:
        body.data.name === "request_human_takeover"
          ? true
          : conversation.needsHuman,
      status:
        body.data.name === "request_human_takeover"
          ? "escalated"
          : conversation.status,
      aiDisclosureSaid: true,
    },
  });

  res.json({ result });
});

voiceRouter.post("/realtime/transcript", requireAuth, async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      conversationId: z.string(),
      role: z.enum(["user", "assistant"]),
      content: z.string().min(1),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const conversation = await prisma.conversation.findFirst({
    where: { id: body.data.conversationId, tenantId: user.tenantId },
  });
  if (!conversation) return res.status(404).json({ error: "No encontrada" });

  const transcript = JSON.parse(
    conversation.transcriptJson || "[]"
  ) as Array<Record<string, unknown>>;
  transcript.push({
    role: body.data.role,
    content: body.data.content,
    at: new Date().toISOString(),
  });
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      transcriptJson: JSON.stringify(transcript),
      aiDisclosureSaid: true,
    },
  });
  res.json({ ok: true });
});

voiceRouter.post("/conversations", requireAuth, async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      channel: z.enum(["voice", "chat", "phone"]).default("chat"),
      callerPhone: z.string().optional(),
      callerName: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const config = parseTenantConfig(tenant);

  const conversation = await prisma.conversation.create({
    data: {
      tenantId: user.tenantId,
      channel: body.data.channel,
      callerPhone: body.data.callerPhone,
      callerName: body.data.callerName,
      status: "active",
      transcriptJson: "[]",
      metaJson: JSON.stringify({
        aiDisclosureEnabled: config.aiDisclosureEnabled,
      }),
    },
  });

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "conversation.start",
    entity: "conversation",
    entityId: conversation.id,
  });

  res.status(201).json({
    ...conversation,
    disclosure: config.aiDisclosureEnabled ? config.aiDisclosureText : null,
  });
});

voiceRouter.post(
  "/conversations/:id/message",
  requireAuth,
  async (req, res) => {
    const user = getUser(req);
    const body = z
      .object({ text: z.string().min(1) })
      .safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "text requerido" });

    const conversation = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), tenantId: user.tenantId },
    });
    if (!conversation) return res.status(404).json({ error: "No encontrada" });

    const result = await handleAgentTurn({
      tenantId: user.tenantId,
      conversationId: conversation.id,
      userText: body.data.text,
    });

    res.json(result);
  }
);

voiceRouter.post(
  "/conversations/:id/takeover",
  requireAuth,
  async (req, res) => {
    const user = getUser(req);
    const body = z
      .object({ note: z.string().optional() })
      .safeParse(req.body ?? {});
    const conversation = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), tenantId: user.tenantId },
    });
    if (!conversation) return res.status(404).json({ error: "No encontrada" });

    const updated = await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        needsHuman: true,
        status: "escalated",
        summary: body.success ? body.data.note : conversation.summary,
      },
    });

    await audit({
      tenantId: user.tenantId,
      actorId: user.id,
      action: "conversation.takeover",
      entity: "conversation",
      entityId: updated.id,
    });

    res.json(updated);
  }
);

voiceRouter.post(
  "/conversations/:id/complete",
  requireAuth,
  async (req, res) => {
    const user = getUser(req);
    const conversation = await prisma.conversation.findFirst({
      where: { id: String(req.params.id), tenantId: user.tenantId },
    });
    if (!conversation) return res.status(404).json({ error: "No encontrada" });
    const updated = await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        status: conversation.needsHuman ? "escalated" : "completed",
        endedAt: new Date(),
      },
    });
    res.json(updated);
  }
);

voiceRouter.get("/conversations", requireAuth, async (req, res) => {
  const user = getUser(req);
  const items = await prisma.conversation.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { startedAt: "desc" },
    take: 100,
  });
  res.json(
    items.map((c) => ({
      ...c,
      transcript: JSON.parse(c.transcriptJson || "[]"),
      meta: JSON.parse(c.metaJson || "{}"),
    }))
  );
});

voiceRouter.get("/conversations/:id", requireAuth, async (req, res) => {
  const user = getUser(req);
  const item = await prisma.conversation.findFirst({
    where: { id: String(req.params.id), tenantId: user.tenantId },
  });
  if (!item) return res.status(404).json({ error: "No encontrada" });
  res.json({
    ...item,
    transcript: JSON.parse(item.transcriptJson || "[]"),
    meta: JSON.parse(item.metaJson || "{}"),
  });
});
