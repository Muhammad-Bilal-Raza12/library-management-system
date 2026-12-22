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
- **Phase 2 (Large Catalog & Real-Time Search) — DONE**:
  - Schema & migration `20261222160000_phase2_catalog_search` (applied to local `lms_dev` & `lms_test`): `books.isbn_10` (`@unique`), `books.genres`, `books.source`, and `pg_trgm` GIN indexes on `books.isbn`, `books.isbn_10`, `books.genres`, and `categories.name`.
  - ISBN repair utility (`server/src/utils/isbn.ts`) restores missing leading zeros in ISBN-10 and recomputes EAN-13 ISBN-13 from ISBN-10 when CSV float precision drops digits (e.g. `9780439023480.0` → `9780439023481`).
  - Idempotent importer (`npm --prefix server run db:import-books`) imported **9,981** unique books from `goodbooks-10k-extended` (`CC BY-SA 4.0`), keeping all **96** curated books untouched (`10,077` total books, `30,292` copies, `60` zero-available books, and 3 real demo loans for testing return & reservations). Re-run verified `0` new rows inserted.
  - Real-time search: `GET /api/books/suggest?q=...&limit=8` + accessible `BookSearchAutocomplete` on `/` and `/catalog` (2+ chars, 250ms debounce, `AbortController` + request sequence guard, arrow keys/Enter/Escape, cover/title/author/availability, `"No books found"`).
  - `/catalog` upgraded to **24 books per page** with numbered pagination window and CC BY-SA 4.0 dataset attribution. `BookCover` resets image state on `coverUrl` change.
  - Tests: 34/34 backend tests passing, server/client typecheck + lint passing.
- **Phase 3 (Borrowing, Reservations & My Books) — DONE**:
  - Self-service borrowing (`POST /api/books/:id/borrow`) and self-return (`POST /api/loans/:id/return` for loan owner or staff) enforced atomically inside PostgreSQL transactions using `pg_advisory_xact_lock` per user + `FOR UPDATE SKIP LOCKED` + conditional `updateMany`. Blocks duplicate active loans, >5 active loans, >$10 unpaid fines (including live accruing overdue fines), unverified emails, and concurrent last-copy races.
  - Branded HTML + text email notifications (including 3-day reservation hold pickup link to `/my-books?tab=reservations`).
  - `BorrowConfirmModal` on `/catalog` cards, `/books/[id]`, and `/my-books` ready holds; signed-out clicks redirect to `/login?next=/books/<id>`.
  - Added `/my-books` page linked in desktop/mobile nav and footer with **Current loans** (sorted by nearest due date, live days left, `due within 3 days` & `overdue` + `$1.00/day` fine highlights, Return & Renew), **Reservations** (queue position / hold expiry, Borrow now, Cancel), and **History** tabs.
  - Tests: 35/35 backend tests passing (including last-copy concurrency race test), server/client typecheck + lint passing.
- **Phase 4 (Hero 3D Book, Privacy/Terms & Final Polish) — DONE**:
  - Removed the hint caption and extra vertical gap beneath the animated book in `client/src/components/landing/HeroOpeningBook.tsx`.
  - Fixed closed-book 3D Z-layering (24px thickness: back `-12px`, spine flush `-12px..+12px`, cream edges recessed at `-10px`, turning leaves flat at `-2px`/`+2px` with `rotateY(0deg)` and hidden when closed, front cover solid opaque at `+12px`). Zero white bleed-through on closed cover.
  - Book starts **open** by default, closes on mouse hover (`onPointerEnter`), reopens on mouse leave (`onPointerLeave`), and toggles on tap/click.
  - Added `/privacy` and `/terms` pages linked in `SiteFooter` (plus CC BY-SA 4.0 `goodbooks-10k` credit).
  - Updated `/reports` CSV export link to use `getApiBase()` instead of hardcoded `localhost:4000`.
  - Fixed `parsePythonStringList` in `server/scripts/import-goodbooks.ts` and cleaned 1,501 bracketed author names in local `lms_dev` (`remaining: 0`).
  - Updated `/api/reports/dashboard` (`getDashboardStats`) to include live accruing overdue fines so `/dashboard` and `/my-books` match.
  - Final verification: `35/35` backend tests passing, server & client typecheck + lint + production builds passing, live browser check passed on `/`, `/catalog`, `/login`, `/my-books`, `/privacy`, and `/terms`.
- **Phase 5 (Compact Catalog Cards, Quality Ranking & 18+ Classification) — DONE**:
  - Schema & migration `20261222170000_phase5_ranking_and_mature` (applied to local `lms_dev` & `lms_test`): added `average_rating`, `ratings_count`, `quality_score`, `has_proper_cover`, and `mature` on `books`, with composite indexes on `(mature, archived, quality_score)` and `(mature, quality_score)`.
  - Quality ranking (`server/src/utils/ranking.ts`): Bayesian weighted score (`C = 3.95`, `m = 25,000`, capped log volume bonus, `NO_COVER_PENALTY = 1.25`, curated anchor `4.32`) plus page-1 diversity (up to 6 curated staples with proper covers, max 1 per series and 1 per author on page 1).
  - Mature ("18+") classifier (`server/src/utils/matureFilter.ts`): flags explicit erotica/adult titles using optional community tags, explicit title patterns, and high-precision multi-word description phrases, with exclusions protecting classics, YA coming-of-age, romance, horror, and nonfiction (48 books flagged locally). Note: Goodreads `tags.csv`/`book_tags.csv` stalled on GitHub raw bandwidth (curl exit 28), so the classifier currently runs on `books_enriched.csv` metadata; `import-goodbooks.ts` supports `--tags` and `--book-tags` whenever those files are available.
  - API enforcement (`catalog.service.ts`, `books.routes.ts`): default `sort=featured`, `limit=24`, `{ mature: 'asc' }` first in EVERY sort order and filter, `excludeMature=true` query param used on `/`, and `suggestBooks` sorts `mature: false` first and returns `mature`.
  - Frontend updates: compact uncropped `BookCover` (`size="card"`, `fit="contain"` hiding fallback text when loaded), 2 cols on phones / 3 on `sm` / 4 on `md` / 5 on `xl` in `/catalog`, `"18+"` badges on `/catalog`, `/books/[id]`, and search suggestions, ratings display on `/catalog` and `/books/[id]`, and `excludeMature=true` + `sort=featured` on `/`.
  - Verification: `40/40` backend tests passing on `lms_test`, server & client typecheck + lint + production builds passing.
