import { z } from "zod";
import {
  DEFAULT_AI_DISCLOSURE,
  DEFAULT_BUSINESS_HOURS,
  type Sector,
  type TenantConfig,
} from "@televoice/shared";

export const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  OPENAI_API_KEY: z.string().optional().default(""),
  /** Chat Completions (fallback texto). */
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  /**
   * Modelo Realtime speech-to-speech (equivalente API a GPT Live / ChatGPT voice).
   * GPT Live como producto de ChatGPT no se expone con ese nombre; el modelo
   * público más cercano es gpt-realtime-2.1 vía Realtime API.
   */
  OPENAI_REALTIME_MODEL: z.string().default("gpt-realtime-2.1"),
  /** Voz Realtime (p. ej. marin, cedar, alloy…). */
  OPENAI_REALTIME_VOICE: z.string().default("marin"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("noreply@televoice.local"),
  TWILIO_ACCOUNT_SID: z.string().optional().default(""),
  TWILIO_AUTH_TOKEN: z.string().optional().default(""),
  TWILIO_FROM_NUMBER: z.string().optional().default(""),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Variables de entorno inválidas: ${msg}`);
  }
  return parsed.data;
}

export function defaultTenantConfig(sector: Sector = "general"): TenantConfig {
  return {
    sector,
    timezone: "Europe/Madrid",
    language: "es-ES",
    aiDisclosureEnabled: true,
    aiDisclosureText: DEFAULT_AI_DISCLOSURE,
    systemPromptExtra: "",
    businessHours: DEFAULT_BUSINESS_HOURS,
    slotMinutes: 30,
    reminderHoursBefore: 24,
    customFields: [],
  };
}

export const SECTOR_PROMPT_HINTS: Record<Sector, string> = {
  general:
    "Ayuda con información, citas/reservas y cualificación de solicitudes del negocio.",
  restaurante:
    "Prioriza reservas de mesa (fecha, hora, comensales, alergias) y carta/horarios.",
  clinica:
    "Prioriza citas médicas o de salud, urgencias vs no urgencias y datos del paciente.",
  taller:
    "Prioriza citas de revisión/reparación, matrícula del vehículo y síntomas.",
  hotel:
    "Prioriza reservas de habitación, fechas de entrada/salida y número de huéspedes.",
  peluqueria:
    "Prioriza citas de servicio (corte, color, etc.), estilista preferido y duración.",
  despacho:
    "Prioriza agenda de consultas, motivo de la llamada y datos de contacto.",
  comercio:
    "Prioriza disponibilidad de producto, pedidos y recogida/entrega.",
  domicilio:
    "Prioriza visitas a domicilio, dirección, franja horaria y tipo de servicio.",
};
