import { generateSlots } from "@televoice/crm";
import type { TenantConfig } from "@televoice/shared";
import { prisma } from "../lib/prisma";
import { sendEmail, sendSms } from "./notifications";

export async function runVoiceTool(params: {
  tenantId: string;
  config: TenantConfig;
  conversationId: string;
  name: string;
  args: Record<string, unknown>;
}): Promise<unknown> {
  const { tenantId, config, conversationId, name, args } = params;

  switch (name) {
    case "check_availability": {
      const dateStr = String(args.date || "");
      const date = new Date(`${dateStr}T12:00:00`);
      if (Number.isNaN(date.getTime())) {
        return { error: "Fecha inválida. Use YYYY-MM-DD." };
      }
      const dayStart = new Date(date);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);
      const busy = await prisma.appointment.findMany({
        where: {
          tenantId,
          status: { not: "cancelled" },
          startsAt: { gte: dayStart, lte: dayEnd },
        },
      });
      const slots = generateSlots({
        date,
        businessHours: config.businessHours,
        slotMinutes: config.slotMinutes,
        busy: busy.map((b) => ({ startsAt: b.startsAt, endsAt: b.endsAt })),
      });
      return {
        date: dateStr,
        slotMinutes: config.slotMinutes,
        slots: slots.slice(0, 12).map((s) => ({
          startsAt: s.startsAt.toISOString(),
          endsAt: s.endsAt.toISOString(),
          label: s.startsAt.toLocaleTimeString("es-ES", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        })),
      };
    }
    case "create_appointment": {
      const startsAt = new Date(String(args.startsAt));
      if (Number.isNaN(startsAt.getTime())) {
        return { error: "startsAt inválido" };
      }
      const endsAt = new Date(
        startsAt.getTime() + config.slotMinutes * 60_000
      );
      const nameCustomer = String(args.customerName || "Cliente");
      const phone = args.customerPhone ? String(args.customerPhone) : null;
      const email = args.customerEmail ? String(args.customerEmail) : null;
      const service = args.service ? String(args.service) : null;

      let contact = phone
        ? await prisma.contact.findFirst({ where: { tenantId, phone } })
        : null;
      if (!contact) {
        contact = await prisma.contact.create({
          data: {
            tenantId,
            name: nameCustomer,
            phone,
            email,
          },
        });
      }

      const appt = await prisma.appointment.create({
        data: {
          tenantId,
          contactId: contact.id,
          title: service || `Cita ${nameCustomer}`,
          service,
          startsAt,
          endsAt,
          status: "confirmed",
          notes: args.notes ? String(args.notes) : null,
          source: "voice",
        },
      });

      if (phone) {
        await sendSms({
          to: phone,
          body: `Confirmación TeleVoice: cita el ${startsAt.toLocaleString("es-ES")}.`,
        });
      }
      if (email) {
        await sendEmail({
          to: email,
          subject: "Confirmación de cita",
          text: `Su cita queda confirmada el ${startsAt.toLocaleString("es-ES")}.`,
        });
      }

      return {
        ok: true,
        appointmentId: appt.id,
        startsAt: appt.startsAt.toISOString(),
        endsAt: appt.endsAt.toISOString(),
      };
    }
    case "cancel_appointment": {
      let appt = null as Awaited<
        ReturnType<typeof prisma.appointment.findFirst>
      >;
      if (args.appointmentId) {
        appt = await prisma.appointment.findFirst({
          where: { id: String(args.appointmentId), tenantId },
        });
      } else if (args.customerPhone && args.date) {
        const dayStart = new Date(`${String(args.date)}T00:00:00`);
        const dayEnd = new Date(`${String(args.date)}T23:59:59`);
        appt = await prisma.appointment.findFirst({
          where: {
            tenantId,
            status: { not: "cancelled" },
            startsAt: { gte: dayStart, lte: dayEnd },
            contact: { phone: String(args.customerPhone) },
          },
        });
      }
      if (!appt) return { ok: false, error: "Cita no encontrada" };
      const updated = await prisma.appointment.update({
        where: { id: appt.id },
        data: {
          status: "cancelled",
          notes: [appt.notes, args.reason ? `Cancel: ${args.reason}` : null]
            .filter(Boolean)
            .join(" | "),
        },
      });
      return { ok: true, appointmentId: updated.id, status: updated.status };
    }
    case "qualify_lead": {
      const lead = await prisma.lead.create({
        data: {
          tenantId,
          name: String(args.name || "Lead"),
          phone: args.phone ? String(args.phone) : null,
          email: args.email ? String(args.email) : null,
          interest: String(args.interest || "consulta"),
          notes: args.notes ? String(args.notes) : null,
          score: typeof args.score === "number" ? args.score : 60,
          status: "qualified",
          source: "voice",
        },
      });
      return { ok: true, leadId: lead.id, status: lead.status };
    }
    case "answer_faq": {
      const q = String(args.question || "").toLowerCase();
      const faqs = await prisma.faq.findMany({
        where: { tenantId, active: true },
      });
      const hit =
        faqs.find(
          (f) =>
            f.question.toLowerCase().includes(q) ||
            q.includes(f.question.toLowerCase().slice(0, 12)) ||
            f.tags
              .toLowerCase()
              .split(",")
              .some((t) => t.trim() && q.includes(t.trim()))
        ) || faqs[0];
      if (!hit) {
        return {
          found: false,
          answer:
            "No tengo esa información en FAQs. Puedo tomar sus datos para que le llamemos.",
        };
      }
      return {
        found: true,
        question: hit.question,
        answer: hit.answer,
      };
    }
    case "request_human_takeover": {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          needsHuman: true,
          status: "escalated",
          summary: args.reason ? String(args.reason) : "Solicitud humana",
        },
      });
      return { ok: true, escalated: true };
    }
    default:
      return { error: `Tool desconocida: ${name}` };
  }
}
