export type Sector =
  | "general"
  | "restaurante"
  | "clinica"
  | "taller"
  | "hotel"
  | "peluqueria"
  | "despacho"
  | "comercio"
  | "domicilio";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed"
  | "no_show";

export type LeadStatus = "new" | "qualified" | "won" | "lost";

export type ConversationChannel = "voice" | "chat" | "phone";

export type ConversationStatus =
  | "active"
  | "completed"
  | "escalated"
  | "failed";

export interface BusinessHoursSlot {
  day: number; // 0=domingo ... 6=sábado
  open: string; // HH:mm
  close: string; // HH:mm
  enabled: boolean;
}

export interface TenantConfig {
  sector: Sector;
  timezone: string;
  language: string;
  aiDisclosureEnabled: boolean;
  aiDisclosureText: string;
  systemPromptExtra: string;
  businessHours: BusinessHoursSlot[];
  slotMinutes: number;
  reminderHoursBefore: number;
  customFields: Array<{ key: string; label: string; type: string }>;
}

export const DEFAULT_BUSINESS_HOURS: BusinessHoursSlot[] = [
  { day: 0, open: "10:00", close: "14:00", enabled: false },
  { day: 1, open: "09:00", close: "14:00", enabled: true },
  { day: 2, open: "09:00", close: "14:00", enabled: true },
  { day: 3, open: "09:00", close: "14:00", enabled: true },
  { day: 4, open: "09:00", close: "14:00", enabled: true },
  { day: 5, open: "09:00", close: "14:00", enabled: true },
  { day: 6, open: "10:00", close: "13:00", enabled: true },
];

export const DEFAULT_AI_DISCLOSURE =
  "Le atiende un asistente de inteligencia artificial. Esta llamada puede quedar registrada con fines de calidad y cumplimiento normativo. Puede solicitar hablar con una persona en cualquier momento.";

export const SECTOR_LABELS: Record<Sector, string> = {
  general: "General",
  restaurante: "Restaurante",
  clinica: "Clínica",
  taller: "Taller",
  hotel: "Hotel",
  peluqueria: "Peluquería",
  despacho: "Despacho profesional",
  comercio: "Comercio",
  domicilio: "Servicios a domicilio",
};
