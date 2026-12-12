# REST API Reference

Interactive Swagger UI is served at **`GET /api/docs`** and the raw OpenAPI 3.0.3 JSON specification is available at **`GET /api/docs.json`** (also exported to `docs/openapi.json`).

## Response Envelope

Every JSON response follows a consistent shape:

```json
{
  "data": {},
  "error": null,
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 96,
    "totalPages": 5
  }
}
```

Errors return `data: null` with `error: { code, message, details? }` and standard HTTP status codes (`400`, `401`, `403`, `404`, `409`, `429`, `500`). Stack traces are never exposed.

## Endpoints Summary

### Auth & Session
- `POST /api/auth/register` — Register a new member account (`201`)
- `POST /api/auth/login` — Sign in with email/password; rate-limited; sets `httpOnly` `access_token` and `refresh_token` cookies (`200`)
- `GET /api/auth/session` — Return current authenticated user or `null` (`200`)
- `POST /api/auth/refresh` — Rotate refresh token and issue new access cookie (`200`)
- `POST /api/auth/logout` — Revoke refresh token and clear cookies (`200`)
- `POST /api/auth/forgot-password` — Generate single-use password reset token (`200`)
- `POST /api/auth/reset-password` — Reset password using valid token (`200`)

### Member Profile & Self-Service
- `GET /api/me` — Authenticated user profile (`member | librarian | admin`)
- `PATCH /api/me` — Update name, phone, or address
- `GET /api/me/loans` — Authenticated member's active and historical loans

### Catalog & Physical Copies
- `GET /api/books` — Search (`q`), filter (`category`, `language`, `yearFrom`, `yearTo`, `available`), sort, and paginate
- `GET /api/books/meta` — Available categories, languages, and year bounds
- `GET /api/books/:id` — Title details, all physical copies, shelf locations, and hold queue count
- `POST /api/books` — Create title (`librarian | admin`)
- `PATCH /api/books/:id` — Update title metadata (`librarian | admin`)
- `DELETE /api/books/:id` — Archive (if loan history exists) or delete (`librarian | admin`)
- `POST /api/books/:id/copies` — Add physical copy with unique barcode (`librarian | admin`)
- `PATCH /api/books/copies/:copyId` — Update copy location, condition, or status (`librarian | admin`)
- `GET /api/categories` — List categories with book counts
- `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id` — Manage categories (`admin`)

### Circulation (Transactional)
- `GET /api/loans` — List loans (scoped to self for members, all for staff)
- `POST /api/loans` — Issue a copy inside a PostgreSQL transaction after checking active status, membership expiry, loan limit, unpaid fine threshold, and copy availability (`librarian | admin`)
- `POST /api/loans/return-by-barcode` — Return an open loan by scanning copy barcode (`librarian | admin`)
- `POST /api/loans/:id/return` — Return a loan by ID, assess overdue fine if late, and promote next FIFO hold (`librarian | admin`)
- `POST /api/loans/:id/renew` — Renew active loan if within `max_renewals`, not overdue, and no active holds

### Reservations, Fines & Notifications
- `GET /api/reservations`, `POST /api/reservations`, `POST /api/reservations/:id/cancel` — FIFO hold queues and auto-pass on cancellation/expiry
- `GET /api/fines`, `POST /api/fines`, `POST /api/fines/:id/pay`, `POST /api/fines/:id/waive` — Fine ledger, lost/damaged charges, payments, and mandatory written waiver reasons
- `GET /api/notifications`, `POST /api/notifications/read-all`, `POST /api/notifications/:id/read` — In-app notification feed

### Members, Reports & Admin
- `GET /api/members`, `PATCH /api/members/:id/status` — Staff member lookup and suspend/reactivate (`librarian | admin`)
- `GET /api/reports/dashboard` — Live role-specific dashboard counts
- `GET /api/reports/most-borrowed` (`?format=csv`)
- `GET /api/reports/overdue` (`?format=csv`)
- `GET /api/reports/active-members` (`?format=csv`)
- `GET /api/reports/fines-collected` (`?format=csv`)
- `GET /api/reports/inventory-status` (`?format=csv`)
- `GET /api/admin/settings`, `PATCH /api/admin/settings` — Library circulation & fine rules (`admin`)
- `GET /api/admin/staff`, `POST /api/admin/staff` — Manage librarian/admin accounts (`admin`)
- `GET /api/admin/audit-logs` — Paginated audit trail of every staff action (`admin`)
