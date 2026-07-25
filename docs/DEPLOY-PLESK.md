# Despliegue en Linux + Plesk

## Componentes

1. **PostgreSQL** (base de datos gestionada en Plesk)
2. **API Node.js** (`apps/api`) en un subdomain, p. ej. `api.tudominio.com`
3. **Dashboard Next.js** (`apps/dashboard`) en `app.tudominio.com`
4. SSL Let's Encrypt desde Plesk
5. Variables de entorno (nunca en el frontend salvo `NEXT_PUBLIC_API_URL`)

## Variables de producción

```env
NODE_ENV=production
DATABASE_URL=postgresql://USER:PASS@localhost:5432/televoice?schema=public
JWT_SECRET=<secreto-largo>
CORS_ORIGIN=https://app.tudominio.com
OPENAI_API_KEY=sk-...
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
OPENAI_REALTIME_VOICE=marin
NEXT_PUBLIC_API_URL=https://api.tudominio.com
```

## Opción A — Docker Compose

En el servidor:

```bash
cp .env.example .env
# editar .env
docker compose -f infra/docker-compose.yml up -d --build
```

Asegúrese de que Plesk proxy/reverse-proxy apunte a los puertos publicados (API 4000, dashboard 3000) o use la red Docker con proxy nginx de Plesk.

## Opción B — Node nativo en Plesk

1. Subir el repo o clonar desde GitHub.
2. Node.js 20+ en el dominio.
3. `npm install && npm run build`
4. En `apps/api`: cambiar Prisma a `provider = "postgresql"` (o usar URL postgres con el schema actual si migra) y `npx prisma db push`.
5. Process manager (Passenger / systemd) para `node apps/api/dist/index.js` y `npm run start -w @televoice/dashboard`.

> Nota MVP: el schema Prisma usa SQLite por defecto. Para producción cambie `datasource.provider` a `postgresql` en `apps/api/prisma/schema.prisma` y regenere.

## Checklist post-despliegue

- [ ] HTTPS activo
- [ ] Seed o usuario owner creado
- [ ] `OPENAI_API_KEY` con acceso a Realtime
- [ ] CORS apunta al dominio del dashboard
- [ ] Backups Plesk de PostgreSQL
- [ ] DPA / residencia UE documentada con subencargados (OpenAI, Twilio, etc.)
