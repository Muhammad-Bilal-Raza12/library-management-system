# Project Notes — Alder & Oak Municipal Library (LMS)

## Overview
A full-stack Library Management System built as a monorepo with a Next.js frontend (`client/`), an Express + Prisma REST API (`server/`), Playwright end-to-end tests (`e2e/`), and supporting documentation (`docs/`).

## Tech Stack
- **Frontend (`client/`)**: Next.js 14 (App Router), TypeScript, Tailwind CSS, React Hook Form, Zod, TanStack Query, `motion`, Phosphor Icons, and Lucide icons.
- **Typography & UI Theme**: Dark-only nocturnal reading room theme (`#101826` background, `#172338` raised surfaces, `#EEF1F7` text, `#F5B841` primary brass accent, `#4FC4B5` teal, `#EF7A65` coral) with self-hosted `Bricolage Grotesque` headings and `Source Sans 3` body text.
- **Backend (`server/`)**: Node.js, Express, TypeScript, Prisma ORM, PostgreSQL 15+ (`pg_trgm`), Argon2 password hashing, JWT access/refresh tokens in `httpOnly` `SameSite=Lax` cookies, CSRF origin check, login rate limiting, Zod validation, `node-cron` scheduled jobs, Nodemailer, and Swagger/OpenAPI docs at `/api/docs`.

## Main Features & Pages
- **Public landing page (`/`)**: 12-section dark reading room showcase with full-screen hero and interactive 3D opening book, live API count-up totals, swipeable new arrivals row, asymmetric category mosaic, interactive living bookshelf (28 real books with hover/focus/tap preview), scroll-linked borrowing timeline, typographic lending rules, branch visit section, online member actions, FAQ accordion, closing CTA, and footer.
- **Catalog & book details (`/catalog`, `/books/[id]`)**: Search by title, author, or ISBN, filter by availability, subject, language, and year (drawer on mobile), and inspect per-copy barcodes, shelf locations, and statuses.
- **Authentication (`/login`, `/register`, `/forgot-password`, `/reset-password`)**: Split layout with book spine art and borrowing rules on `/register`.
- **Member portal (`/dashboard`, `/reservations`, `/fines`, `/profile`)**: Active loans, due dates, renewals, reservation holds, unpaid fines, and profile details.
- **Staff & admin workspace (`/desk`, `/acquisitions`, `/reports`, `/admin`)**: Left sidebar navigation for issuing/returning copies, managing titles/copies, live reports with CSV export, loan policy settings, holidays, categories, staff accounts, and audit logs.

## Lending Rules
- Standard loan period: 14 days
- Active loan limit: 5 items
- Renewals per loan: 2 (when no waitlist hold exists)
- Reservation hold window: 3 days
- Overdue fine rate: $1.00 per day (borrowing pauses while unpaid fines exceed $10.00)

## Local Commands
- **Frontend (`client/`)**: `npm run dev`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run start`
- **Backend (`server/`)**: `npm run dev`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm test`
- **Database**: `npx prisma generate`, `npx prisma migrate deploy`, `npm run db:seed` (configured via environment variables; see `.env.example`)

## Fix Progress (`fixes` branch)
- **Phase 1 (Accounts & Email) — DONE**:
  - Gmail SMTP via Nodemailer (`smtp.gmail.com:465` TLS default, App Password space-stripping, `EMAIL_FROM` defaults to `SMTP_USER`, no silent `jsonTransport` drop in production).
  - Forgot password: 30-min expiry, normalized `APP_URL`, atomic single-use token, generic response with server-side error logging.
  - Email OTP verification: hashed (`HMAC-SHA256`) 6-digit OTP, 10-min expiry, 5-attempt cap, 60s resend cooldown; `/verify-email` page; blocks unverified sign-in and member endpoints; `seed.ts` marks demo/staff verified and rejects weak/missing passwords in production.
  - Google OAuth 2.0 / OIDC in Express (`google-auth-library` with PKCE + signed `state`/`nonce` + ID token verification), auto-creates `member` + library card, links verified emails, strips password before linking unverified `member` accounts, blocks unverified staff auto-link.
  - Refresh-safe `GET /api/auth/session` rotates `refresh_token` when `access_token` is expired/missing.
  - Migration `20261222150000_phase1_auth_email_oauth` applied to local `lms_dev` & `lms_test` (not yet run on live DB).
  - Tests: 30/30 backend tests passing, client/server typecheck + lint + build passing.
