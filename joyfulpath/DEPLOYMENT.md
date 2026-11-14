# Deployment guide — Nwesl w Nwasl ll Sama (نوصل ونوصل للسماء)

Architecture: **Next.js web app → NestJS API → Prisma → PostgreSQL.** There is no
other service. The web app proxies `/api/*` to the API, so the session cookie
stays first-party.

## 1. Requirements
- Node.js 20+
- PostgreSQL 14+ (or `docker compose up -d db` for development)
- A persistent directory for uploaded files (`UPLOAD_DIR`, default `apps/api/uploads`)

## 2. Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | API, Prisma | PostgreSQL connection string |
| `JWT_SECRET` | API **and** web | **Required**, at least 32 random characters, identical in both. The API refuses to start without it. |
| `JWT_EXPIRES_IN` | API | default `2h` |
| `PORT` | API | default `3001` |
| `CORS_ORIGINS` | API | comma-separated browser origins |
| `WEB_APP_URL` | API | used in password-reset links |
| `NODE_ENV=production` | both | enables Secure cookies, hides Swagger |
| `API_URL` | web | where the API is reachable from the web server, e.g. `http://localhost:3001` |
| `UPLOAD_DIR` | API | persistent folder for uploads |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

The API reads `apps/api/.env` or the repository root `.env`; the web app reads
`apps/web/.env.local`.

## 3. First deployment

```bash
npm install
npm run db:generate
npm run db:migrate                 # applies prisma migrations
SEED_DEMO=false npm run db:seed    # reference data only (levels, achievements)
npm run build
```

Create the first admin account by seeding once with demo data in a **non-production**
environment, or insert an admin user row with a bcrypt password hash and
`forcePasswordChange = true`. Never seed the demo accounts in production
(the seed script refuses when `NODE_ENV=production`).

Start:
```bash
node apps/api/dist/main                # API
npm run start -w @joyfulpath/web       # web (after build)
```
Put both behind HTTPS (a reverse proxy). `NODE_ENV=production` makes the API trust
one proxy hop for client IPs and sets `Secure` on the session cookie.

## 4. Operations
- Health check: `GET /api/health` (also checks the database).
- Backups: back up the PostgreSQL database and `UPLOAD_DIR`.
- New schema changes: `npm run db:migrate:dev` in development, commit the generated
  migration, `npm run db:migrate` in production.

## 5. Not included yet
- Email delivery: password-reset emails are not sent until a mail provider is
  configured in `apps/api/src/mail/mail.service.ts`. Admins can reset any password
  from **Users**.
- Push notifications.
- Object storage (S3): uploads are stored on the API server's disk.
