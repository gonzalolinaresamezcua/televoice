import { Router } from "express";
import { z } from "zod";
import {
  audit,
  getUser,
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
} from "../lib/auth";
import { prisma } from "../lib/prisma";

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const body = z
    .object({
      email: z.string().email(),
      password: z.string().min(4),
      tenantSlug: z.string().optional(),
    })
    .safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: "Datos inválidos" });
  }

  const user = await prisma.user.findFirst({
    where: {
      email: body.data.email.toLowerCase(),
      active: true,
      ...(body.data.tenantSlug
        ? { tenant: { slug: body.data.tenantSlug } }
        : {}),
    },
    include: { tenant: true },
  });
  if (!user || !(await verifyPassword(body.data.password, user.passwordHash))) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }

  const token = signToken({
    id: user.id,
    tenantId: user.tenantId,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "auth.login",
    entity: "user",
    entityId: user.id,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenant: {
        id: user.tenant.id,
        slug: user.tenant.slug,
        name: user.tenant.name,
        sector: user.tenant.sector,
      },
    },
  });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const auth = getUser(req);
  const user = await prisma.user.findUnique({
    where: { id: auth.id },
    include: { tenant: true },
  });
  if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
  return res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenant: {
      id: user.tenant.id,
      slug: user.tenant.slug,
      name: user.tenant.name,
      sector: user.tenant.sector,
    },
  });
});

authRouter.post("/register-demo", async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(403).json({ error: "Deshabilitado en producción" });
  }
  const body = z
    .object({
      businessName: z.string().min(2),
      slug: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      name: z.string().min(2),
      sector: z.string().default("general"),
    })
    .safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: "Datos inválidos" });
  }

  const exists = await prisma.tenant.findUnique({
    where: { slug: body.data.slug },
  });
  if (exists) return res.status(409).json({ error: "Slug ya existe" });

  const tenant = await prisma.tenant.create({
    data: {
      name: body.data.businessName,
      slug: body.data.slug,
      sector: body.data.sector,
      users: {
        create: {
          email: body.data.email.toLowerCase(),
          name: body.data.name,
          passwordHash: await hashPassword(body.data.password),
          role: "owner",
        },
      },
    },
    include: { users: true },
  });

  const user = tenant.users[0];
  const token = signToken({
    id: user.id,
    tenantId: tenant.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return res.status(201).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        sector: tenant.sector,
      },
    },
  });
});
