import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { defaultTenantConfig } from "@televoice/config";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("demo1234", 10);
  const config = defaultTenantConfig("clinica");
  config.systemPromptExtra =
    "Somos Clínica Demo TeleVoice en Madrid. Horario habitual de mañana. Ofrecemos consultas generales y odontológicas.";

  const tenant = await prisma.tenant.upsert({
    where: { slug: "clinica-demo" },
    update: {
      name: "Clínica Demo TeleVoice",
      sector: "clinica",
      configJson: JSON.stringify(config),
    },
    create: {
      slug: "clinica-demo",
      name: "Clínica Demo TeleVoice",
      sector: "clinica",
      configJson: JSON.stringify(config),
    },
  });

  await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: "admin@demo.televoice",
      },
    },
    update: {
      passwordHash,
      name: "Admin Demo",
      role: "owner",
      active: true,
    },
    create: {
      tenantId: tenant.id,
      email: "admin@demo.televoice",
      name: "Admin Demo",
      role: "owner",
      passwordHash,
    },
  });

  await prisma.faq.deleteMany({ where: { tenantId: tenant.id } });
  await prisma.faq.createMany({
    data: [
      {
        tenantId: tenant.id,
        question: "¿Cuál es el horario?",
        answer:
          "Abrimos de lunes a viernes de 09:00 a 14:00 y sábados de 10:00 a 13:00.",
        tags: "horario,horarios,abre",
      },
      {
        tenantId: tenant.id,
        question: "¿Dónde están?",
        answer: "Estamos en Madrid centro. Puede pedir cita online o por teléfono.",
        tags: "donde,dirección,ubicacion",
      },
      {
        tenantId: tenant.id,
        question: "¿Cuánto cuesta una consulta?",
        answer:
          "La consulta general orientativa es 50€. Confirmaremos el importe según el servicio.",
        tags: "precio,coste,tarifa",
      },
    ],
  });

  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const contact = await prisma.contact.create({
    data: {
      tenantId: tenant.id,
      name: "María Ejemplo",
      phone: "+34600111222",
      email: "maria@example.com",
    },
  });

  await prisma.appointment.create({
    data: {
      tenantId: tenant.id,
      contactId: contact.id,
      title: "Consulta general",
      service: "Consulta general",
      startsAt: tomorrow,
      endsAt: new Date(tomorrow.getTime() + 30 * 60_000),
      status: "confirmed",
      source: "dashboard",
    },
  });

  await prisma.lead.create({
    data: {
      tenantId: tenant.id,
      name: "Carlos Lead",
      phone: "+34600999888",
      interest: "Primera visita odontología",
      status: "new",
      score: 70,
      source: "voice",
    },
  });

  console.log("Seed OK");
  console.log("Login: admin@demo.televoice / demo1234");
  console.log("Tenant slug: clinica-demo");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
