# Design Brief — Alder & Oak Municipal Library (LMS)

## 1. Who Uses This System
1. **Patrons & Students (Guests & Members)**
   - **Devices**: Smartphones in the stacks (360–414 px), laptops at study tables (1024–1440 px).
   - **Situations**: Looking up whether a specific edition is on the shelf right now, checking when a current loan is due, renewing a book before a fine accrues, or joining a hold queue for a high-demand title.
   - **Needs**: Fast catalog search, immediate availability status with shelf call numbers, due dates shown prominently before anything else, plain-language messages.
2. **Circulation Librarians**
   - **Devices**: Desktop monitors at a busy service desk (1280–1440 px), occasionally tablets in the stacks (768–1024 px).
   - **Situations**: Checking out 4 books to a waiting patron in under 15 seconds using keyboard/barcode scanner input only; processing a stack of returns; handling overdue fines or damaged copies; resolving hold pickups.
   - **Needs**: Autofocused, large barcode/member inputs; keyboard-first flow (Enter to submit, clear shortcuts, zero mouse-hunting); unmistakable success/block feedback with exact policy reasons.
3. **Library Administrators**
   - **Devices**: Office desktops (1280–1440 px).
   - **Situations**: Adjusting loan policies or holiday calendars, reviewing overdue reports, exporting CSVs for board meetings, inspecting the staff audit log.
   - **Needs**: Information-dense sortable tables, clean filters, explicit confirmation dialogs for destructive actions.

## 2. Visual Identity & Aesthetic Reference
Inspired by **archival catalog cards, brass shelf signage, and clothbound reference volumes**:
- **Calm Base**: Warm archival paper (`#F8F6F1`) with crisp white card surfaces (`#FFFFFF`) and subtle stone borders (`#DDD6C8`) — reduces glare during long desk shifts while feeling unmistakably like a library.
- **Primary Brand Color**: Deep Library Forest (`#1B4332`, hover `#143326`) — grounded, authoritative, high contrast (> 10:1 on white/paper).
- **Accent Color**: Terracotta Ochre (`#9A4E24`) — used sparingly for active indicators, bookplates, and key callouts.
- **Semantic Status Colors (never color-alone; always paired with text + icon)**:
  - **Available / Success**: Moss Green (`#1E6B45` text on `#E8F4ED` surface)
  - **Due Soon / Reserved / Warning**: Amber Ochre (`#8A4F08` text on `#FDF3E3` surface)
  - **Overdue / Blocked / Danger**: Crimson Ink (`#9E2A2B` text on `#FBEAEA` surface)
  - **Neutral / Archived / Withdrawn**: Warm Slate (`#4A463F` text on `#EFECE6` surface)
- **Strict Prohibitions**: Zero gradients on hero/text/buttons, zero glassmorphism or blurred blobs, zero emoji or sparkle icons, zero marketing slogans, zero default Tailwind indigo/slate/emerald palettes.

## 3. Typography
- **Display & Book Titles**: `Newsreader` (serif, weights 500, 600, 700) — evokes book typography and creates clear distinction between catalog titles and UI controls.
- **Interface & Body**: `IBM Plex Sans` (sans-serif, weights 400, 500, 600) — crisp legibility at small table sizes and high information density.
- **Monospace Data**: `JetBrains Mono` (weights 400, 500) — used exclusively for ISBNs, barcodes, member numbers, and shelf call numbers.
- **Strict Type Scale** (5 sizes only, plus 12px micro-label for table headers/metadata):
  - `12px` (`xs` — metadata, table column headers, barcodes)
  - `14px` (`sm` — dense table cells, filter labels, helper text)
  - `16px` (`base` — primary UI copy, inputs, buttons)
  - `20px` (`lg` — section headings, book titles in lists)
  - `28px` (`xl` — page headings)
  - `40px` (`2xl` — primary book detail title / catalog hero heading)

## 4. Layout Differentiation by Task
- **Catalog (`/catalog`)**: Left sticky filter rail (260 px) + dense, scannable left-aligned list/grid of books with real shelf call numbers, publication year, language, and availability counts. No centered hero banner.
- **Book Detail (`/books/[id]`)**: Asymmetric two-column layout — cover (real or typographic) + quick action panel on left (300 px), bibliographic metadata and full physical-copies table on right.
- **Member Dashboard (`/dashboard`)**: Due-dates-first layout — active loans sorted by soonest due date at the top, followed by active holds and fine balance in a side column.
- **Circulation Desk (`/desk`)**: Split operational workspace — oversized autofocused keyboard-first Issue / Return terminal on left (60%), live session receipt & recent desk activity log on right (40%).
- **Admin & Reports (`/admin`, `/reports`)**: Full-width dense workspace with compact tabs, sortable data tables, and CSV export controls.

## 5. Iconography & Motion
- **Icons**: `lucide-react` exclusively, uniform `strokeWidth={1.75}`, sized to `16px` (inline/buttons) or `20px` (navigation/headers).
- **Motion**: `150ms–200ms` ease-out transitions only for meaningful state feedback (toast arrival, row update highlight, focus ring). Full `@media (prefers-reduced-motion: reduce)` compliance.
