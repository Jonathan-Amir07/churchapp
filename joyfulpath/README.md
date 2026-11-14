# Nwesl w Nwasl ll Sama — نوصل ونوصل للسماء

Gamified Coptic Orthodox Sunday School platform for students, parents, servants
(Khadem), priests (Abouna) and administrators. Arabic-first (RTL), light mode only.

```
apps/web      Next.js 16 frontend (all roles)
apps/api      NestJS 11 modular monolith (auth, permissions, business rules)
apps/mobile   Expo app (early stage, not part of V1)
packages/database   Prisma schema, migrations, seed
```

## Run it locally

```bash
npm install
cp .env.example .env          # set JWT_SECRET (see the file)
cp .env apps/web/.env.local   # web needs API_URL and the same JWT_SECRET
npm run db:up                 # PostgreSQL in Docker, host port 5433
npm run db:migrate
npm run db:seed               # demo data
npm run dev                   # API on :3001, web on :3000
```

Demo accounts (development only, password `password123`):
`test_admin`, `test_priest`, `test_instructor`, `test_parent`, `test_student`.

## Roles

| Role | Can do |
|---|---|
| Admin | everything: users, classes, instructor assignment, events, rewards, imports |
| Priest | supervise: search any student, parents' phones, instructors, classes, reports |
| Instructor | manage **assigned classes only**: students, Excel import, attendance, lessons, tasks, quizzes, award requests |
| Parent | see their own children's attendance, progress, points and rewards |
| Student | lessons, tasks, quizzes, games, store requests, own progress |

Every permission is enforced by the API (`apps/api/src/common/access.service.ts`);
the web app only hides what a role cannot use.

## Business rules enforced on the backend
- XP/points for an activity are granted **once** (unique `XpEntry` per user+source).
- Store requests deduct points atomically; a rejected request refunds exactly once.
- Deleting a student or class is a soft delete; history is preserved.
- Excel import is all-or-nothing, validated again on the server, limited to the
  instructor's classes, with random temporary passwords stored only as hashes.

## Tests

```bash
npm test -w api              # unit
cd apps/api && npx jest --config ./test/jest-e2e.json   # 29 end-to-end tests (uses a *_test database)
```

See `DEPLOYMENT.md` for production setup.
