                                                 
![Universal Classroom and Accessibility Engine](classroom-banner.png)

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
npm run dev             # frontend only
npm run dev:api         # API only
npm run typecheck       # TypeScript check
npm run test            # unit tests
npm run build           # production build
```
                                  
## Portals and initial setup

TACTALAB uses five portals. Each portal has a one-time initial password setup.
After setup, the portal is locked and no new initial account can be created.

| Portal | Roles |
| --- | --- |
| SCHOOL | Teacher and Director |
| STUDENT | Student |
| EDUCATION ORGANIZATIONS | Organization admin and members |
| TACTA | Up to five individual developers |
| PARENTS & CAREGIVERS | Parent / Guardian |

- One-time initial password setup runs on first visit to each portal.
- Current password can be changed in Settings after login.
- No demo passwords are shipped. Create accounts through portal setup or
  provisioning by an administrator.

## Security & compliance

- Rwanda Law No. 058/2021 Article 9: learners under 16 stay locked until a
  parent/guardian records consent.
- DPO right-to-erasure and redacted compliance export are available in Settings
  for SNECO/admin accounts.
- HTTP security headers (CSP, X-Frame-Options, X-Content-Type-Options, etc.),
  API rate limiting, and HMAC-SHA256 signed sync bundles are enabled.

## Architecture & feature status

Verified working capabilities:

- Offline-first PWA (`public/sw.js` + IndexedDB).
- Local classroom LAN server (`0.0.0.0:8787` + `/api/classroom/lan-info`).
- Braille `.brf` export.
- PDF.js + Tesseract.js OCR ingestion.
- Easy-Read adaptation.
- Four clinical reading themes, including Dark High-Contrast `#FFE600` on `#000000`.
- Verified `rw`/`en` localization.
- Kinyarwanda audio caching.
- Server-side `scrypt` auth + RBAC + tenant isolation.
- Auditable academic promotion.
- Verified parent-child linking.
- Privacy-safe organization aggregate reporting.
- DPO data correction and erasure.

Partner or hardware dependent interfaces:

- USSD/SMS (`*789#` simulator and gateway hook).
- Web Serial tactile hardware bridge (requires compatible browser and USB hardware).

## Data

Server-side data is stored in `server/data/tactalab-db.json` with an automatic
backup at `server/data/tactalab-db.json.bak` (legacy `tactalab-db.backup.json`
is also kept for compatibility). Client data is stored locally in
IndexedDB (with a localStorage fallback) so the app works offline.

## African language support

The locale selector in the header switches the entire UI. Only Kinyarwanda (`rw`)
and English (`en`) are fully verified for production use. Other locales may be
partial and fall back to English.

## Deployment guide

Render deployment: run `npm run build`, then start with `npm start`. The server
listens on `PORT` (default `8787`).

Local classroom Wi-Fi: run `npm start` on a laptop connected to the classroom
Wi-Fi. Other devices on the same network open the printed LAN IP on port `8787`.

1. Install dependencies: `npm install`
2. Build the PWA: `npm run build`
3. Start the server: `npm start` (or `npm run dev:api` for API only)
4. Open `http://localhost:8787` or the printed LAN IP.
5. Optional cloud database: set `DATABASE_URL` (and `PG_SSL=false` if needed) before
   starting; the server uses Postgres and falls back to local disk otherwise.
6. Optional sync protection: set `TACTALAB_SYNC_TOKEN` to require HMAC-signed sync
   bundles.
7. Native Kinyarwanda voice: set `HF_TOKEN` (Hugging Face access token) so
   `POST /api/tts/kinyarwanda` can synthesize Meta's native Kinyarwanda model
   `facebook/mms-tts-kin` (override with `HF_TTS_MODEL`). Audio is cached forever
   in `server/data/tts-cache/<sha256>.audio`, so afterwards it plays with no
   internet at all. Hugging Face currently requires a token for inference.
8. For HTTPS deployments, serve the built `dist/` and API behind a TLS reverse
   proxy so Web Crypto and PWA features remain available.

## Phase 5 — Commercial licensing, early screening, teacher CPD & REB ecosystem

- **Multi-tenant licensing:** Four tiers (Community Free, School Pro, NGO/Donor Sponsored Cohort, Ministry/District Enterprise). Cryptographic offline `.tactalicense` keys signed with HMAC-SHA256; procurement quote & invoice generator with RWF/USD pricing, Mobile Money / Bank Transfer details, printable PDF invoices.
- **Early disability screening:** Non-stigmatizing 5-minute functional screening (visual, audio, reading, motor) generating a recommended accessibility profile and a parent referral summary.
- **Teacher CPD micro-academy:** Three interactive modules (UDL, multi-disabled learners, exam accommodations) with quick checks and a printable Inclusive Educator Certificate stamped with a SHA-256 verification ID.
- **School accessibility audit:** Readiness scorecard for headteachers/district officers with a prioritized district/donor upgrade proposal export.
- **REB / Moodle export:** Teacher Studio exports adapted lessons as IMS Common Cartridge / SCORM-ready XML for `elearning.reb.rw` or any national LMS.
- **Hybrid database adapter:** `server/index.mjs` uses Postgres when `DATABASE_URL` is set, otherwise permanent atomic local disk storage.

## Phase 7 — Daily student independence, device repair, inclusive SOS & Pan-African scale

- **Daily Study & Independence Toolkit:** Offline camera reader with on-device OCR, colour/contrast detection, read-aloud and Braille output; accessible study planner with Pomodoro pacing, step-by-step homework breakdown, sensory-calm break mode; peer buddy matcher for note-takers and sign/Braille partners.
- **Assistive Device Inventory & Repair Hub:** Schools log Perkins Braillers, Orbit Readers, hearing aids, wheelchairs and screen-reader laptops; one-tap repair tickets; Rwandan assistive-tech/rehabilitation directory; repair turnaround tracking.
- **Inclusive Emergency & Silent SOS:** Persistent one-tap silent SOS with location and assistance needed; multi-sensory school broadcast with high-contrast strobes, vibration, spoken evacuation guidance and simple 3-step icons.
- **Pan-African localization:** UI supports Kinyarwanda, English, French, Swahili, Hausa and Arabic, including automatic `dir="rtl"` for Arabic.
- **Pan-African Impact Overview:** Anonymized metrics dashboard for schools onboarded, learners supported, lessons adapted, devices maintained and SDMS readiness.
- **Role-organized navigation:** Sidebar groups features by Student, Teacher, Parent/Caregiver and SNECO/Admin.

## Phase 6 — Quality, security, compliance & resilience

- **Security & compliance:** Rwanda Law No. 058/2021 consent gates, AES-256-GCM encrypted profiles, RBAC, audit log, DPO compliance panel, data consent and redaction.
- **Resilience:** IndexedDB-first storage, outbox sync, classroom hub bundles, full-state snapshots, USSD feature-phone simulator and low-RAM mode.
- **Accessibility quality:** WCAG AAA themes, reading ruler, dwell/switch scanning, voice commands, Braille/tactile export and easy-read views.

## Phase 4 — MINEDUC, NESA and multi-school features

- **Multi-school hierarchy:** lessons, users and analytics carry Province → District → Sector → School (default: Western Province → Nyabihu → Mukamira → Mukamira Secondary School).
- **MINEDUC / NESA compliance reporting:** SNECO/Admin dashboard aggregates learners by disability category, gender, accommodation usage and mastery rate; exports SDMS-compatible CSV and printable ministry summaries.
- **Bulk roster import:** Students page accepts CSV roster uploads for rapid school onboarding.
- **NESA Exam Accommodation Mode:** Exams page supports 1.0x / 1.25x / 1.5x / untimed extra time, a Web Speech voice-to-text scribe with manual fallback, and printable SNECO accommodation passports.
- **Teacher accessibility linter & guided tour:** Teacher Studio scores lessons 0–100% before publishing and offers one-click fixes; a toggleable 3-step tour (English/Kinyarwanda) guides first-time teachers.
- **Conflict-free delta sync:** Classroom hub exports/imports signed `.tactasync` bundles that merge lessons, language packs and quiz progress without overwriting newer timestamps.
- **Cloud resilience:** SNECO dashboard provides one-click full state snapshot export/restore for ephemeral hosts.
