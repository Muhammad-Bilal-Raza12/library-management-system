# Alder & Oak Municipal Library — Library Management System (LMS)

A full-stack Library Management System built with Next.js (App Router), TypeScript, Tailwind CSS (custom design tokens), Express, Prisma, PostgreSQL, and `node-cron`.

## Architecture Overview

- **`client/`**: Next.js 14 (App Router) + TypeScript + Tailwind CSS (custom token palette, self-hosted `Newsreader`, `IBM Plex Sans`, and `JetBrains Mono` via `@fontsource`), React Hook Form + Zod, TanStack Query, and `lucide-react` icons (uniform `1.75` stroke weight).
- **`server/`**: Node.js + Express + TypeScript REST API, Zod request validation, Argon2 password hashing, JWT access + refresh tokens in `httpOnly` `SameSite=Lax` cookies, CSRF origin check, login rate limiting, Prisma ORM, `node-cron` scheduled jobs, Nodemailer, and Swagger/OpenAPI 3.0.3 documentation at `/api/docs`.
- **`docs/`**:
  - `docs/design-brief.md` — Personas, devices, contexts, and layout architecture
  - `docs/design-tokens.json` — Single source of truth for colors, typography, spacing, radii, shadows, and motion
  - `docs/decisions.md` — Architectural and implementation decisions
  - `docs/er-diagram.md` — Database ER diagram, foreign keys, and custom PostgreSQL indexes
  - `docs/api-reference.md` & `docs/openapi.json` — REST API documentation and exported OpenAPI 3.0.3 spec
  - `docs/acceptance-report.md` — Automated test, design audit, accessibility, and Lighthouse verification report
- **`e2e/`**: Playwright end-to-end acceptance tests.

## Local Setup

### Prerequisites
- Node.js 18+ (Node 20 LTS recommended)
- Docker & Docker Compose (for PostgreSQL 15) — or a local PostgreSQL 15+ instance

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (in `server/.env` or root `.env`) and adjust secrets as needed:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `4000` | Express API port |
| `CLIENT_ORIGIN` | Yes | `http://localhost:3000` | Allowed CORS & CSRF origin |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string (e.g. `postgresql://lms_user:lms_password@localhost:5432/lms_dev?schema=public`) |
| `JWT_ACCESS_SECRET` | Yes | — | Secret (>= 16 chars, 32+ recommended) for signing 15-minute access JWTs |
| `JWT_REFRESH_SECRET` | Yes | — | Secret (>= 16 chars, 32+ recommended) for signing 7-day refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Refresh token lifetime |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | No | — | Optional SMTP credentials; when omitted in dev, emails log to console |
| `EMAIL_FROM` | No | `Alder & Oak Library <noreply@alderoaklibrary.org>` | Sender header for outbound notifications |
| `NEXT_PUBLIC_API_URL` | No | Dynamic `http://<host>:4000/api` | Override API base URL in the Next.js frontend |

### 3. Install Dependencies, Run Migrations, and Seed Realistic Data
```bash
# Root dev tooling (Playwright, Prettier)
npm install

# Backend
cd server
npm install
npx prisma generate
npx prisma migrate deploy
npm run seed

# Frontend
cd ../client
npm install
```

The seed script populates **96 real books**, **225 physical copies**, **117 authors**, **19 hierarchical categories**, library settings (`loan_days=14`, `max_loans=5`, `max_renewals=2`, `fine_per_day=1.00`, `hold_days=3`, `max_unpaid_fines=10.00`), sample loans, overdue fines, reservations, notifications, audit logs, and demo accounts.

To import the extended ~10,000-book catalog idempotently (preserving the 96 curated books, repairing ISBN-10 leading zeros and rounded ISBN-13s, generating shelf call numbers and 1–5 copies per book, and attaching real demo loans to a few zero-available-copy books):
```bash
npm --prefix server run db:import-books
# Add --allow-remote only when intentionally targeting a hosted production DATABASE_URL
```
Dataset credit: [`malcolmosh/goodbooks-10k-extended`](https://github.com/malcolmosh/goodbooks-10k) (expanding Zygmunt Zając's original `goodbooks-10k`), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Missing covers fall back to Open Library Covers or the built-in placeholder.

### 4. Run in Development
```bash
# Terminal 1 — Express API (http://localhost:4000) & Swagger UI (http://localhost:4000/api/docs)
cd server && npm run dev

# Terminal 2 — Next.js Frontend (http://localhost:3000)
cd client && npm run dev
```

## Seeded Demo Accounts

| Role | Name | Email | Password | Notes |
| --- | --- | --- | --- | --- |
| Admin | Tariq Mahmood | `tariq.mahmood@alderoaklibrary.org` | `AdminPass123!` | Full settings, staff, categories, audit log |
| Librarian | Nadia Farooq | `nadia.farooq@alderoaklibrary.org` | `LibrarianPass123!` | Circulation desk, acquisitions, fines, reports |
| Librarian | Claire Whitaker | `claire.whitaker@alderoaklibrary.org` | `LibrarianPass123!` | Circulation desk & catalog staff |
| Member (Active) | Amina Siddiqui | `amina.siddiqui@example.org` | `MemberPass123!` | `MEM-2025-0001`, active loans |
| Member (Blocked) | Daniel Okafor | `daniel.okafor@example.org` | `MemberPass123!` | `MEM-2024-0042`, \$14.00 unpaid fine (blocked) |
| Member (Hold Ready) | Sana Khalid | `sana.khalid@example.org` | `MemberPass123!` | `MEM-2025-0018`, ready reservation hold |
| Member (Suspended) | Robert Chen | `robert.chen@example.org` | `MemberPass123!` | `MEM-2023-0109`, suspended account |
| Member (Expired) | Maria Gonzalez | `maria.gonzalez@example.org` | `MemberPass123!` | `MEM-2022-0077`, expired membership |

## Running Tests & Quality Checks

```bash
# Backend unit + Supertest integration tests (against lms_test DB)
cd server
npm run typecheck
npm run lint
npm test

# Frontend typecheck, ESLint, and production build
cd client
npm run typecheck
npm run lint
npm run build

# End-to-End Playwright tests (start production server + client first)
npx playwright test
```

## Production Deployment Notes

1. **HTTPS & Secure Cookies**: Set `NODE_ENV=production` and `CLIENT_ORIGIN=https://your-library-domain.org`. Auth cookies automatically enable `Secure=true` when `CLIENT_ORIGIN` starts with `https://`.
2. **Database**: Provision PostgreSQL 15+ with the `pg_trgm` extension enabled, then run `npx prisma migrate deploy`.
3. **Background Jobs**: `server/src/jobs/scheduler.ts` schedules daily `node-cron` jobs for due-soon reminders, overdue fine accrual, reservation hold expiry auto-pass, and membership expiry notices. In multi-replica deployments, run scheduled jobs on a single designated worker instance.
4. **SMTP**: Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` for production email delivery.
