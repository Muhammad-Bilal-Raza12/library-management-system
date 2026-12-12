# Architecture & Product Decisions

This document records engineering and product decisions made where the requirements document left room for implementation choice.

## 1. Library Identity & Naming
- **Decision**: Name the demonstration institution **Alder & Oak Municipal Library** (abbreviated **AOML**) with real Dewey/LC-style call numbers and realistic catalog entries.
- **Reason**: Avoids generic placeholder branding ("My Library", "BookApp") and gives microcopy, shelf locations, and email templates a grounded, realistic voice.

## 2. Database Schema Extensions (Beyond the Core 13 Tables)
- **Decision**: Add two security-focused auxiliary tables alongside the 13 core tables specified in Section 5 of the requirements:
  1. `refresh_tokens` (`id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`, `created_at`) to support refresh token rotation and true server-side revocation on logout or password reset.
  2. `password_reset_tokens` (`id`, `user_id`, `token_hash`, `expires_at`, `used_at`, `created_at`) to implement one-time password reset links that expire after 1 hour and are invalidated immediately after use (Section 6.1).
- **Decision**: Add `waive_reason` (nullable `TEXT`) to `fines` so the written reason required when waiving a fine (FR-11, Section 6.7) is stored directly on the fine record as well as in `audit_logs`.
- **Decision**: Add `replacement_price` (nullable `DECIMAL(10,2)`) to `books` so overdue fines can optionally be capped at the book's replacement price (Section 6.4) and lost/damaged fines have a sensible default.
- **Decision**: Add `status` enum values `active` and `suspended` on `users` (matching Section 5). Self-registered members start as `active` with a 1-year `membership_expiry` and an auto-generated `member_no` (`MEM-YYYY-NNNN`), configurable via `require_member_approval` setting if librarian approval is desired later.

## 3. Partial Unique Index & Fuzzy Search
- **Decision**: Enforce "a copy can have at most one open loan" at the PostgreSQL level with a partial unique index added in SQL migration:
  ```sql
  CREATE UNIQUE INDEX loans_one_open_per_copy_idx
  ON loans (copy_id)
  WHERE returned_at IS NULL;
  ```
- **Decision**: Enable PostgreSQL `pg_trgm` extension in the initial migration and create GIN trigram indexes on `books(title)` and `authors(name)` alongside standard B-tree indexes on `books(title)`, `books(isbn)`, `copies(status)`, `loans(user_id, returned_at)`, and `loans(due_at)`.

## 4. Authentication, Cookies & CSRF Strategy
- **Decision**: Store JWT `access_token` (15m lifetime) and `refresh_token` (7d lifetime) in `httpOnly`, `sameSite: 'lax'`, `secure` (in production) cookies.
- **Decision**: Enforce CSRF protection on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) using a custom request header check (`X-Requested-With: XMLHttpRequest` or `Origin`/`Referer` verification against `CLIENT_ORIGIN`), combined with strict CORS (`credentials: true`, single allowed origin) and `SameSite=Lax` cookies.
- **Decision**: Use `argon2` (`argon2id`) for password hashing. Never return `password_hash` or stack traces in any API response.

## 5. Consistent API Response Envelope
- **Decision**: Every REST API response conforms to:
  ```json
  {
    "data": ...,
    "error": null,
    "pagination": null
  }
  ```
  On errors:
  ```json
  {
    "data": null,
    "error": {
      "code": "RULE_CONFLICT",
      "message": "Human-readable explanation",
      "details": []
    },
    "pagination": null
  }
  ```
  On paginated lists:
  ```json
  {
    "data": [...],
    "error": null,
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 85,
      "totalPages": 5
    }
  }
  ```

## 6. Default Configurable Settings
Seeded into the `settings` table (all editable by Admin without code changes):
- `loan_days`: `"14"`
- `max_loans`: `"5"`
- `max_renewals`: `"2"`
- `fine_per_day`: `"1.00"` (USD per overdue day)
- `hold_days`: `"3"` (days a ready reservation is held)
- `max_unpaid_fines`: `"10.00"` (borrowing blocked when unpaid fines exceed this threshold)
- `due_soon_days`: `"2"` (days before due date to send reminder)
- `holidays`: `"[]"` (JSON array of ISO `YYYY-MM-DD` dates skipped when calculating due dates)

## 7. File Storage for Book Covers
- **Decision**: Support external cover URLs (e.g., Open Library covers or S3/Cloudinary URLs) and local upload storage (`/uploads/covers`) in development when cloud credentials are not configured. When a book has no cover (`cover_url` is null) or fails to load, the frontend renders a deterministic typographic cover using the title, author, and category palette from our design tokens.

## 8. Version Compatibility
- **Decision**: Target Next.js 14.2.x (App Router), Express 4.x, Prisma 5.22.x, PostgreSQL 15/16, and Vitest 2.x to ensure rock-solid compatibility across Node 18 and Node 20 environments.
