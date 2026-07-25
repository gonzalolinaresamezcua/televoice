import { Router } from "express";
import { z } from "zod";
import { defaultTenantConfig } from "@televoice/config";
import type { Sector } from "@televoice/shared";
import { audit, getUser, requireAuth } from "../lib/auth";
import { prisma } from "../lib/prisma";
import { parseTenantConfig } from "../lib/tenant";

export const tenantRouter = Router();
tenantRouter.use(requireAuth);

tenantRouter.get("/settings", async (req, res) => {
  const user = getUser(req);
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  res.json({
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    sector: tenant.sector,
    active: tenant.active,
    config: parseTenantConfig(tenant),
  });
});

tenantRouter.put("/settings", async (req, res) => {
  const user = getUser(req);
  if (!["owner", "admin"].includes(user.role)) {
    return res.status(403).json({ error: "Sin permiso" });
  }
  const body = z
    .object({
      name: z.string().min(2).optional(),
      sector: z.string().optional(),
      config: z.record(z.unknown()).optional(),
    })
    .safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Datos inválidos" });

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: user.tenantId },
  });
  const current = parseTenantConfig(tenant);
  const nextConfig = {
    ...current,
    ...(body.data.config || {}),
    sector: (body.data.sector as Sector) || current.sector,
  };

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      name: body.data.name ?? tenant.name,
      sector: body.data.sector ?? tenant.sector,
      configJson: JSON.stringify(nextConfig),
    },
  });

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "tenant.settings.update",
    entity: "tenant",
    entityId: tenant.id,
  });

  res.json({
    id: updated.id,
    slug: updated.slug,
    name: updated.name,
    sector: updated.sector,
    config: parseTenantConfig(updated),
  });
});

tenantRouter.get("/analytics", async (req, res) => {
  const user = getUser(req);
  const since = new Date(Date.now() - 30 * 86400000);

  const [appointments, leads, conversations, escalated, contacts] =
    await Promise.all([
      prisma.appointment.count({
        where: { tenantId: user.tenantId, createdAt: { gte: since } },
      }),
      prisma.lead.count({
        where: { tenantId: user.tenantId, createdAt: { gte: since } },
      }),
      prisma.conversation.count({
        where: { tenantId: user.tenantId, startedAt: { gte: since } },
      }),
      prisma.conversation.count({
        where: {
          tenantId: user.tenantId,
          needsHuman: true,
          startedAt: { gte: since },
        },
      }),
      prisma.contact.count({ where: { tenantId: user.tenantId } }),
    ]);

  const byStatus = await prisma.appointment.groupBy({
    by: ["status"],
    where: { tenantId: user.tenantId, createdAt: { gte: since } },
    _count: true,
  });

  res.json({
    periodDays: 30,
    appointments,
    leads,
    conversations,
    escalated,
    contacts,
    appointmentsByStatus: byStatus.map((b) => ({
      status: b.status,
      count: b._count,
    })),
  });
});

tenantRouter.get("/audit", async (req, res) => {
  const user = getUser(req);
  const items = await prisma.auditLog.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  res.json(
    items.map((i) => ({
      ...i,
      detail: JSON.parse(i.detailJson || "{}"),
    }))
  );
});

tenantRouter.get("/defaults", async (_req, res) => {
  res.json({ config: defaultTenantConfig("general") });
});
