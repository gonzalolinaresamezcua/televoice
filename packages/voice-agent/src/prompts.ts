import { SECTOR_PROMPT_HINTS } from "@televoice/config";
import type { Sector, TenantConfig } from "@televoice/shared";

export function buildSystemPrompt(params: {
  businessName: string;
  config: TenantConfig;
  faqText?: string;
}): string {
  const sector = params.config.sector as Sector;
  const disclosure = params.config.aiDisclosureEnabled
    ? `Al inicio de la conversación debes informar: "${params.config.aiDisclosureText}"`
    : "No es obligatorio el aviso de IA en esta configuración.";

  return [
    `Eres el agente de voz de "${params.businessName}" (TeleVoice).`,
    `Idioma principal: español de España (${params.config.language}). Puedes atender en otros idiomas si el cliente lo pide.`,
    `Sector: ${sector}. ${SECTOR_PROMPT_HINTS[sector] ?? SECTOR_PROMPT_HINTS.general}`,
    disclosure,
    "Sé cordial, breve y profesional. Confirma datos críticos (fecha, hora, nombre, teléfono).",
    "Usa las herramientas disponibles para consultar disponibilidad, crear/modificar/cancelar citas o reservas, registrar leads y consultar FAQs.",
    "Si el cliente pide hablar con una persona, marca la conversación para transferencia humana (takeover).",
    "No inventes horarios ni confirmaciones: usa tools.",
    "Minimiza datos personales (RGPD): pide solo lo necesario.",
    params.config.systemPromptExtra
      ? `Instrucciones del negocio:\n${params.config.systemPromptExtra}`
      : "",
    params.faqText ? `FAQs del negocio:\n${params.faqText}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Tools en formato plano (Realtime API / session.tools). */
export const REALTIME_TOOLS = [
  {
    type: "function" as const,
    name: "check_availability",
    description: "Consulta huecos libres para una fecha concreta",
    parameters: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Fecha ISO YYYY-MM-DD",
        },
        service: { type: "string", description: "Servicio opcional" },
      },
      required: ["date"],
    },
  },
  {
    type: "function" as const,
    name: "create_appointment",
    description: "Crea una cita o reserva",
    parameters: {
      type: "object",
      properties: {
        startsAt: { type: "string", description: "ISO datetime" },
        customerName: { type: "string" },
        customerPhone: { type: "string" },
        customerEmail: { type: "string" },
        notes: { type: "string" },
        service: { type: "string" },
      },
      required: ["startsAt", "customerName", "customerPhone"],
    },
  },
  {
    type: "function" as const,
    name: "cancel_appointment",
    description: "Cancela una cita existente por id o teléfono + fecha",
    parameters: {
      type: "object",
      properties: {
        appointmentId: { type: "string" },
        customerPhone: { type: "string" },
        date: { type: "string" },
        reason: { type: "string" },
      },
    },
  },
  {
    type: "function" as const,
    name: "qualify_lead",
    description: "Registra o cualifica un lead / solicitud",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        email: { type: "string" },
        interest: { type: "string" },
        notes: { type: "string" },
        score: { type: "number" },
      },
      required: ["name", "interest"],
    },
  },
  {
    type: "function" as const,
    name: "answer_faq",
    description: "Busca respuesta en FAQs del negocio",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string" },
      },
      required: ["question"],
    },
  },
  {
    type: "function" as const,
    name: "request_human_takeover",
    description: "Solicita transferencia a un agente humano",
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string" },
      },
      required: ["reason"],
    },
  },
];

/** Compatibilidad Chat Completions (modo texto / fallback). */
export const TOOL_DEFINITIONS = REALTIME_TOOLS.map((tool) => ({
  type: "function" as const,
  function: {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  },
}));
