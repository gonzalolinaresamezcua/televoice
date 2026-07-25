import OpenAI from "openai";
import {
  TOOL_DEFINITIONS,
  buildSystemPrompt,
  mockAgentReply,
} from "@televoice/voice-agent";
import type { TenantConfig } from "@televoice/shared";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { parseTenantConfig } from "../lib/tenant";
import { runVoiceTool } from "./voiceTools";

type TranscriptMsg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  at: string;
  toolName?: string;
};

export async function handleAgentTurn(params: {
  tenantId: string;
  conversationId: string;
  userText: string;
}): Promise<{
  reply: string;
  mode: "openai" | "demo";
  needsHuman: boolean;
  aiDisclosureSaid: boolean;
  toolsUsed: string[];
}> {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: params.tenantId },
  });
  const config = parseTenantConfig(tenant);
  const conversation = await prisma.conversation.findFirstOrThrow({
    where: { id: params.conversationId, tenantId: params.tenantId },
  });

  const faqs = await prisma.faq.findMany({
    where: { tenantId: params.tenantId, active: true },
    take: 30,
  });
  const faqText = faqs
    .map((f) => `P: ${f.question}\nR: ${f.answer}`)
    .join("\n\n");

  const transcript = JSON.parse(
    conversation.transcriptJson || "[]"
  ) as TranscriptMsg[];

  transcript.push({
    role: "user",
    content: params.userText,
    at: new Date().toISOString(),
  });

  let reply = "";
  let mode: "openai" | "demo" = "demo";
  let aiDisclosureSaid = conversation.aiDisclosureSaid;
  let needsHuman = conversation.needsHuman;
  const toolsUsed: string[] = [];

  if (env.OPENAI_API_KEY) {
    mode = "openai";
    const result = await runOpenAITurn({
      tenantName: tenant.name,
      config,
      faqText,
      transcript,
      tenantId: params.tenantId,
      conversationId: params.conversationId,
      aiDisclosureSaid,
    });
    reply = result.reply;
    aiDisclosureSaid = result.aiDisclosureSaid;
    needsHuman = result.needsHuman || needsHuman;
    toolsUsed.push(...result.toolsUsed);
    transcript.push(...result.newMessages);
  } else {
    const mock = mockAgentReply(params.userText, aiDisclosureSaid);
    reply = mock.reply;
    if (mock.disclosureJustSaid) aiDisclosureSaid = true;

    if (mock.suggestTool === "check_availability") {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const date = tomorrow.toISOString().slice(0, 10);
      const toolResult = await runVoiceTool({
        tenantId: params.tenantId,
        config,
        conversationId: params.conversationId,
        name: "check_availability",
        args: { date },
      });
      toolsUsed.push("check_availability");
      const slots = (toolResult as { slots?: Array<{ label: string }> }).slots;
      if (slots?.length) {
        reply += ` Huecos libres el ${date}: ${slots
          .slice(0, 5)
          .map((s) => s.label)
          .join(", ")}.`;
      } else {
        reply += ` No hay huecos libres el ${date}.`;
      }
    } else if (mock.suggestTool === "answer_faq") {
      const toolResult = await runVoiceTool({
        tenantId: params.tenantId,
        config,
        conversationId: params.conversationId,
        name: "answer_faq",
        args: { question: params.userText },
      });
      toolsUsed.push("answer_faq");
      const answer = (toolResult as { answer?: string }).answer;
      if (answer) reply = answer;
    } else if (mock.suggestTool === "request_human_takeover") {
      await runVoiceTool({
        tenantId: params.tenantId,
        config,
        conversationId: params.conversationId,
        name: "request_human_takeover",
        args: { reason: params.userText },
      });
      toolsUsed.push("request_human_takeover");
      needsHuman = true;
    }

    transcript.push({
      role: "assistant",
      content: reply,
      at: new Date().toISOString(),
    });
  }

  const updated = await prisma.conversation.update({
    where: { id: params.conversationId },
    data: {
      transcriptJson: JSON.stringify(transcript),
      aiDisclosureSaid,
      needsHuman,
      status: needsHuman ? "escalated" : conversation.status,
      callerName: conversation.callerName || undefined,
    },
  });

  return {
    reply,
    mode,
    needsHuman: updated.needsHuman,
    aiDisclosureSaid: updated.aiDisclosureSaid,
    toolsUsed,
  };
}

async function runOpenAITurn(params: {
  tenantName: string;
  config: TenantConfig;
  faqText: string;
  transcript: TranscriptMsg[];
  tenantId: string;
  conversationId: string;
  aiDisclosureSaid: boolean;
}): Promise<{
  reply: string;
  aiDisclosureSaid: boolean;
  needsHuman: boolean;
  toolsUsed: string[];
  newMessages: TranscriptMsg[];
}> {
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const system = buildSystemPrompt({
    businessName: params.tenantName,
    config: params.config,
    faqText: params.faqText,
  });

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    ...params.transcript
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
  ];

  const toolsUsed: string[] = [];
  const newMessages: TranscriptMsg[] = [];
  let aiDisclosureSaid = params.aiDisclosureSaid;
  let needsHuman = false;
  let reply = "";

  for (let i = 0; i < 4; i++) {
    const completion = await client.chat.completions.create({
      model: env.OPENAI_MODEL,
      messages,
      tools: TOOL_DEFINITIONS,
      tool_choice: "auto",
      temperature: 0.4,
    });
    const msg = completion.choices[0]?.message;
    if (!msg) break;

    if (msg.tool_calls?.length) {
      messages.push(msg);
      for (const call of msg.tool_calls) {
        const args = JSON.parse(call.function.arguments || "{}") as Record<
          string,
          unknown
        >;
        const result = await runVoiceTool({
          tenantId: params.tenantId,
          config: params.config,
          conversationId: params.conversationId,
          name: call.function.name,
          args,
        });
        toolsUsed.push(call.function.name);
        if (call.function.name === "request_human_takeover") needsHuman = true;
        newMessages.push({
          role: "tool",
          content: JSON.stringify(result),
          at: new Date().toISOString(),
          toolName: call.function.name,
        });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result),
        });
      }
      continue;
    }

    reply = msg.content || "¿En qué más puedo ayudarle?";
    if (
      !aiDisclosureSaid &&
      (reply.toLowerCase().includes("inteligencia artificial") ||
        reply.toLowerCase().includes("asistente"))
    ) {
      aiDisclosureSaid = true;
    }
    newMessages.push({
      role: "assistant",
      content: reply,
      at: new Date().toISOString(),
    });
    break;
  }

  if (!reply) {
    reply = "Disculpe, ¿puede repetirme su solicitud?";
    newMessages.push({
      role: "assistant",
      content: reply,
      at: new Date().toISOString(),
    });
  }

  if (!aiDisclosureSaid && params.config.aiDisclosureEnabled) {
    reply = `${params.config.aiDisclosureText}\n\n${reply}`;
    aiDisclosureSaid = true;
  }

  return { reply, aiDisclosureSaid, needsHuman, toolsUsed, newMessages };
}
