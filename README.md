# TACTALAB — Universal Classroom & Accessibility Engine

Offline-first inclusive education platform for Rwanda and Africa. One standard lesson
generates four accessible learning paths (visual, hearing, motor, cognitive) and runs
on a phone or laptop with or without internet.

## Requirements

- Node.js 18+ and npm
- A modern browser (Chrome/Edge recommended for Web Serial and OCR)

## Setup

```bash
npm install
npm run build
npm start
```

The server starts on port `8787` and serves both the built PWA (`dist/`) and the
`/api/*` endpoints. It prints the machine's local Wi-Fi LAN IP so other devices on
the same network can reach it.

Open:

- Local: `http://localhost:8787`
- LAN: `http://<printed-lan-ip>:8787`

## Development

Run the dev frontend and API together:

```bash
npm run app
```

This starts Vite on `http://localhost:5173` (with `/api` proxied to the API) and the
API on `http://localhost:8787`.

Other scripts:

```bash
npm run dev        # frontend only
npm run dev:api    # API only
npm run typecheck  # TypeScript check
npm run test       # unit tests
npm run build      # production build
```

## Demo accounts

All demo passwords are intentionally public for testing.

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Teacher | Marie Claire Uwimana | teacher@tactalab.rw | Teach123! |
| Student (visual) | Aline Uwase | aline@tactalab.rw | Learn123! |
| Student (hearing) | Eric Niyonzima | eric@tactalab.rw | Learn123! |
| Student (motor) | Claudine Mukamana | claudine@tactalab.rw | Learn123! |
| Student (cognitive) | Jean Bosco Habimana | jeanbosco@tactalab.rw | Learn123! |
| Student (visual + motor) | Keza Uwera | keza@tactalab.rw | Learn123! |
| Parent / Guardian | Patrick Habimana | parent@tactalab.rw | Parent123! |
| SNECO / Admin | Grace Mukeshimana | sneco@tactalab.rw | SNECO123! |

## Security & compliance

- Rwanda Law No. 058/2021 Article 9: learners under 16 stay locked until a
  parent/guardian records consent.
- DPO right-to-erasure and redacted compliance export are available in Settings
  for SNECO/admin accounts.
- HTTP security headers (CSP, X-Frame-Options, X-Content-Type-Options, etc.),
  API rate limiting, and HMAC-SHA256 signed sync bundles are enabled.

## Data

Server-side data is stored in `server/data/tactalab-db.json` with an automatic
backup at `server/data/tactalab-db.json.bak` (legacy `tactalab-db.backup.json`
is also kept for compatibility). Client data is stored locally in
IndexedDB (with a localStorage fallback) so the app works offline.

## Phase 5 — Commercial licensing, early screening, teacher CPD & REB ecosystem

- **Multi-tenant licensing:** Four tiers (Community Free, School Pro, NGO/Donor Sponsored Cohort, Ministry/District Enterprise). Cryptographic offline `.tactalicense` keys signed with HMAC-SHA256; procurement quote & invoice generator with RWF/USD pricing, Mobile Money / Bank Transfer details, printable PDF invoices.
- **Early disability screening:** Non-stigmatizing 5-minute functional screening (visual, audio, reading, motor) generating a recommended accessibility profile and a parent referral summary.
- **Teacher CPD micro-academy:** Three interactive modules (UDL, multi-disabled learners, exam accommodations) with quick checks and a printable Inclusive Educator Certificate stamped with a SHA-256 verification ID.
- **School accessibility audit:** Readiness scorecard for headteachers/district officers with a prioritized district/donor upgrade proposal export.
- **REB / Moodle export:** Teacher Studio exports adapted lessons as IMS Common Cartridge / SCORM-ready XML for `elearning.reb.rw` or any national LMS.
- **Hybrid database adapter:** `server/index.mjs` uses Postgres when `DATABASE_URL` is set, otherwise permanent atomic local disk storage.

## Phase 4 — MINEDUC, NESA and multi-school features

- **Multi-school hierarchy:** lessons, users and analytics carry Province → District → Sector → School (default: Western Province → Nyabihu → Mukamira → Mukamira Secondary School).
- **MINEDUC / NESA compliance reporting:** SNECO/Admin dashboard aggregates learners by disability category, gender, accommodation usage and mastery rate; exports SDMS-compatible CSV and printable ministry summaries.
- **Bulk roster import:** Students page accepts CSV roster uploads for rapid school onboarding.
- **NESA Exam Accommodation Mode:** Exams page supports 1.0x / 1.25x / 1.5x / untimed extra time, a Web Speech voice-to-text scribe with manual fallback, and printable SNECO accommodation passports.
- **Teacher accessibility linter & guided tour:** Teacher Studio scores lessons 0–100% before publishing and offers one-click fixes; a toggleable 3-step tour (English/Kinyarwanda) guides first-time teachers.
- **Conflict-free delta sync:** Classroom hub exports/imports signed `.tactasync` bundles that merge lessons, language packs and quiz progress without overwriting newer timestamps.
- **Cloud resilience:** SNECO dashboard provides one-click full state snapshot export/restore for ephemeral hosts.
