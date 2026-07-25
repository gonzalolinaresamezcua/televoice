# TeleVoice

Plataforma de **agente de voz con IA** + **CRM multi-tenant** para atención telefónica 24/7 (citas/reservas, FAQs, leads y takeover humano). Orientada a cualquier sector y preparada para despliegue en Linux/Plesk.

> Basado en `plan.txt`. MVP funcional: API + dashboard + CRM + voz Realtime + cumplimiento básico AI Act/RGPD.

## Stack

| Capa | Tecnología |
|------|------------|
| Monorepo | npm workspaces (`apps/*`, `packages/*`) |
| API | Node.js + Express + Prisma + SQLite (dev) / PostgreSQL (prod) |
| Dashboard | Next.js (App Router) |
| CRM | Package `@televoice/crm` (disponibilidad, citas, leads) |
| Voz | **OpenAI Realtime API** (speech-to-speech WebRTC) |
| Infra | Docker Compose listo para Plesk |

## Voz en tiempo real (GPT Live → Realtime API)

[GPT Live](https://openai.com/es-ES/index/introducing-gpt-live/) es la experiencia de voz conversacional de ChatGPT. **Ese nombre de producto no se expone como modelo en la API pública.**

TeleVoice integra el **equivalente oficial más cercano**: la **OpenAI Realtime API** con el modelo speech-to-speech:

| Concepto | Valor en TeleVoice |
|----------|--------------------|
| Producto ChatGPT | GPT Live (referencia UX) |
| API | OpenAI **Realtime API** |
| Modelo por defecto | `gpt-realtime-2.1` |
| Transporte | **WebRTC** (navegador ↔ OpenAI) |
| Negociación SDP | `POST https://api.openai.com/v1/realtime/calls` (desde el **servidor**, con `OPENAI_API_KEY`) |
| Voz por defecto | `marin` (`OPENAI_REALTIME_VOICE`) |
| Tools CRM | Disponibilidad, citas, cancelación, leads, FAQs, takeover |

Arquitectura: el micrófono del navegador envía audio nativo; el modelo responde en audio con baja latencia (no es un pipeline STT → LLM → TTS clásico). Las function tools se ejecutan en la API TeleVoice y el resultado vuelve por el data channel WebRTC.

### Variables de voz

```env
OPENAI_API_KEY=sk-...
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
OPENAI_REALTIME_VOICE=marin
```

Sin `OPENAI_API_KEY`, el panel ofrece **modo texto/demo** con el mismo CRM (tools reales) y un agente mock.

## Arranque rápido (Windows / PowerShell)

```powershell
cd $env:USERPROFILE\projects\televoice
Copy-Item .env.example .env
# Edite .env y ponga OPENAI_API_KEY si quiere voz Realtime

npm install

# Generar cliente Prisma + esquema SQLite + datos demo
cd apps\api
$env:DATABASE_URL="file:./dev.db"
npx prisma db push
npm run db:seed
cd ..\..

# Terminal 1 — API
npm run dev:api

# Terminal 2 — Dashboard
npm run dev:dashboard
```

- Dashboard: http://localhost:3000  
- API health: http://localhost:4000/health  

### Credenciales demo

| Campo | Valor |
|-------|--------|
| Email | `admin@demo.televoice` |
| Contraseña | `demo1234` |
| Tenant slug | `clinica-demo` |

## Estructura

```
apps/api            API Express + Prisma + Realtime proxy
apps/dashboard      Panel multi-tenant Next.js
packages/shared     Tipos y defaults
packages/config     Env Zod + hints por sector
packages/crm        Motor de disponibilidad
packages/voice-agent Prompts + tools Realtime
infra/              Docker Compose / Dockerfiles
docs/               Despliegue Plesk + cumplimiento
prompts/            Prompts base y por sector
```

## Funcionalidades MVP

- Multi-tenant (negocio / slug / roles)
- CRM: citas, disponibilidad, leads, contactos, FAQs
- Agente de voz **Realtime WebRTC** + fallback texto
- Takeover humano y registro de conversaciones
- Aviso de IA configurable (AI Act)
- Audit log
- Notificaciones SMS/Email (Twilio/SMTP o log si no hay claves)

## Despliegue Plesk

Ver [docs/DEPLOY-PLESK.md](docs/DEPLOY-PLESK.md). Resumen: PostgreSQL en Plesk, Docker Compose o Node nativo, SSL y dominio del dashboard/API.

## Cumplimiento

Ver [docs/COMPLIANCE.md](docs/COMPLIANCE.md) (RGPD + AI Act: transparencia, logs, supervisión humana, residencia UE).

## Licencia

MIT — ver `LICENSE`.
