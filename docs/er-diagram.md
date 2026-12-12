# Database Entity-Relationship Diagram

The Alder & Oak Municipal Library database runs on PostgreSQL 15+ and is managed via Prisma (`server/prisma/schema.prisma`) with custom SQL migrations for partial unique indexes and trigram search indexes.

## ER Diagram

```mermaid
erDiagram
    users ||--o| member_profiles : has
    users ||--o{ refresh_tokens : holds
    users ||--o{ password_reset_tokens : requests
    users ||--o{ loans : borrows
    users ||--o{ loans : issues_as_staff
    users ||--o{ reservations : places
    users ||--o{ fines : owes
    users ||--o{ fines : waives_as_staff
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : performs

    categories ||--o{ categories : parent_of
    categories ||--o{ books : classifies

    books ||--o{ book_authors : written_by
    authors ||--o{ book_authors : writes
    books ||--o{ copies : has_physical_copy
    books ||--o{ reservations : reserved_for

    copies ||--o{ loans : checked_out_in
    copies ||--o{ reservations : held_for

    loans ||--o{ fines : incurs

    users {
        uuid id PK
        string name
        string email UK
        string password_hash
        enum role
        enum status
        timestamptz created_at
    }

    member_profiles {
        uuid user_id PK,FK
        string member_no UK
        string phone
        string address
        date joined_on
        date membership_expiry
    }

    categories {
        uuid id PK
        string name UK
        uuid parent_id FK
    }

    authors {
        uuid id PK
        string name
        text bio
    }

    books {
        uuid id PK
        string isbn UK
        string title
        string subtitle
        text description
        string publisher
        int year
        string language
        int pages
        string cover_url
        uuid category_id FK
        boolean is_archived
        timestamptz created_at
    }

    book_authors {
        uuid book_id PK,FK
        uuid author_id PK,FK
    }

    copies {
        uuid id PK
        uuid book_id FK
        string barcode UK
        string shelf_location
        string condition
        enum status
        date acquired_on
    }

    loans {
        uuid id PK
        uuid copy_id FK
        uuid user_id FK
        uuid issued_by FK
        timestamptz issued_at
        timestamptz due_at
        timestamptz returned_at
        int renew_count
    }

    reservations {
        uuid id PK
        uuid book_id FK
        uuid user_id FK
        uuid copy_id FK
        enum status
        int queue_position
        timestamptz created_at
        timestamptz ready_at
        timestamptz expires_at
    }

    fines {
        uuid id PK
        uuid loan_id FK
        uuid user_id FK
        enum reason
        decimal amount
        enum status
        timestamptz paid_at
        uuid waived_by FK
        text waive_reason
        timestamptz created_at
    }

    notifications {
        uuid id PK
        uuid user_id FK
        string type
        string title
        text body
        timestamptz read_at
        timestamptz created_at
    }

    settings {
        string key PK
        jsonb value
        timestamptz updated_at
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK
        string action
        string entity_type
        string entity_id
        jsonb before_json
        jsonb after_json
        timestamptz created_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }

    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
```

## Key Indexes & Integrity Constraints

| Table | Index / Constraint | Purpose |
| --- | --- | --- |
| `loans` | `loans_one_open_per_copy_idx` (`UNIQUE (copy_id) WHERE returned_at IS NULL`) | Guarantees at most one active open loan per physical copy at the database level |
| `books` | `books_title_idx` & `books_title_trgm_idx` (GIN `pg_trgm`) | Fast title sorting and substring/fuzzy catalog search |
| `books` | `books_isbn_key` (Unique) | Fast ISBN lookup and deduplication |
| `authors` | `authors_name_trgm_idx` (GIN `pg_trgm`) | Fast author name search across multi-author titles |
| `copies` | `copies_status_idx`, `copies_barcode_key` | Fast availability filtering and barcode scanner lookup |
| `loans` | `loans_user_id_returned_at_idx`, `loans_due_at_idx` | Fast member active-loan lookup and daily overdue scans |
| `reservations` | `reservations_book_id_status_queue_position_idx` | FIFO hold queue ordering per title |
| `books` | `is_archived` flag | Books with circulation history are archived instead of hard-deleted |
