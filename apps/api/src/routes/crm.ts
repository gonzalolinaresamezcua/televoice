import { Router } from "express";
import { z } from "zod";
import { generateSlots } from "@televoice/crm";
import { audit, getUser, requireAuth } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { parseTenantConfig } from "../lib/tenant";
import { sendEmail, sendSms } from "../services/notifications";

export const crmRouter = Router();
crmRouter.use(requireAuth);

crmRouter.get("/appointments", async (req, res) => {
  const user = getUser(req);
  const from = req.query.from
    ? new Date(String(req.query.from))
    : new Date(Date.now() - 7 * 86400000);
  const to = req.query.to
    ? new Date(String(req.query.to))
    : new Date(Date.now() + 30 * 86400000);

  const items = await prisma.appointment.findMany({
    where: {
      tenantId: user.tenantId,
      startsAt: { gte: from, lte: to },
    },
    include: { contact: true },
    orderBy: { startsAt: "asc" },
  });
  res.json(items);
});

crmRouter.post("/appointments", async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      title: z.string().min(1),
      service: z.string().optional(),
      startsAt: z.string(),
      endsAt: z.string().optional(),
      notes: z.string().optional(),
      contactName: z.string().optional(),
      contactPhone: z.string().optional(),
      contactEmail: z.string().optional(),
      notify: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const config = parseTenantConfig(tenant);
  const startsAt = new Date(body.data.startsAt);
  const endsAt = body.data.endsAt
    ? new Date(body.data.endsAt)
    : new Date(startsAt.getTime() + config.slotMinutes * 60_000);

  let contactId: string | undefined;
  if (body.data.contactName || body.data.contactPhone) {
    const contact = await prisma.contact.create({
      data: {
        tenantId: user.tenantId,
        name: body.data.contactName || "Cliente",
        phone: body.data.contactPhone,
        email: body.data.contactEmail,
      },
    });
    contactId = contact.id;
  }

  const appt = await prisma.appointment.create({
    data: {
      tenantId: user.tenantId,
      contactId,
      title: body.data.title,
      service: body.data.service,
      startsAt,
      endsAt,
      notes: body.data.notes,
      status: "confirmed",
      source: "dashboard",
    },
    include: { contact: true },
  });

  if (body.data.notify && appt.contact?.phone) {
    await sendSms({
      to: appt.contact.phone,
      body: `Cita confirmada: ${startsAt.toLocaleString("es-ES")}`,
    });
  }
  if (body.data.notify && appt.contact?.email) {
    await sendEmail({
      to: appt.contact.email,
      subject: "Cita confirmada",
      text: `Su cita queda confirmada el ${startsAt.toLocaleString("es-ES")}.`,
    });
  }

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "appointment.create",
    entity: "appointment",
    entityId: appt.id,
  });

  res.status(201).json(appt);
});

crmRouter.patch("/appointments/:id", async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      status: z.string().optional(),
      startsAt: z.string().optional(),
      endsAt: z.string().optional(),
      notes: z.string().optional(),
      title: z.string().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const existing = await prisma.appointment.findFirst({
    where: { id: String(req.params.id), tenantId: user.tenantId },
  });
  if (!existing) return res.status(404).json({ error: "No encontrada" });

  const updated = await prisma.appointment.update({
    where: { id: existing.id },
    data: {
      status: body.data.status,
      notes: body.data.notes,
      title: body.data.title,
      startsAt: body.data.startsAt ? new Date(body.data.startsAt) : undefined,
      endsAt: body.data.endsAt ? new Date(body.data.endsAt) : undefined,
    },
    include: { contact: true },
  });

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "appointment.update",
    entity: "appointment",
    entityId: updated.id,
    detail: body.data,
  });

  res.json(updated);
});

crmRouter.get("/availability", async (req, res) => {
  const user = getUser(req);
  const dateStr = String(req.query.date || "");
  const date = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return res.status(400).json({ error: "date requerido (YYYY-MM-DD)" });
  }
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const config = parseTenantConfig(tenant);
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);
  const busy = await prisma.appointment.findMany({
    where: {
      tenantId: user.tenantId,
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
  res.json({
    date: dateStr,
    slots: slots.map((s) => ({
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
    })),
  });
});

crmRouter.get("/leads", async (req, res) => {
  const user = getUser(req);
  const items = await prisma.lead.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  res.json(items);
});

crmRouter.patch("/leads/:id", async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      status: z.string().optional(),
      score: z.number().optional(),
      notes: z.string().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });
  const existing = await prisma.lead.findFirst({
    where: { id: String(req.params.id), tenantId: user.tenantId },
  });
  if (!existing) return res.status(404).json({ error: "No encontrado" });
  const updated = await prisma.lead.update({
    where: { id: existing.id },
    data: body.data,
  });
  res.json(updated);
});

crmRouter.get("/contacts", async (req, res) => {
  const user = getUser(req);
  const items = await prisma.contact.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  res.json(items);
});

crmRouter.get("/faqs", async (req, res) => {
  const user = getUser(req);
  const items = await prisma.faq.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { updatedAt: "desc" },
  });
  res.json(items);
});

crmRouter.post("/faqs", async (req, res) => {
  const user = getUser(req);
  const body = z
    .object({
      question: z.string().min(2),
      answer: z.string().min(2),
      tags: z.string().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });
  const item = await prisma.faq.create({
    data: {
      tenantId: user.tenantId,
      question: body.data.question,
      answer: body.data.answer,
      tags: body.data.tags || "",
    },
  });
  res.status(201).json(item);
});

crmRouter.delete("/faqs/:id", async (req, res) => {
  const user = getUser(req);
  const existing = await prisma.faq.findFirst({
    where: { id: String(req.params.id), tenantId: user.tenantId },
  });
  if (!existing) return res.status(404).json({ error: "No encontrada" });
  await prisma.faq.delete({ where: { id: existing.id } });
  res.status(204).end();
});
