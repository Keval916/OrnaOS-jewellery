# OrnaOS Feature Status

**Updated:** 2026-12-20  
**Current milestone:** Phase 1 security hardening in progress.

## Completed or Present

- Next.js App Router UI, API route handlers, Prisma/PostgreSQL data layer and local Windows/Linux launch scripts.
- Credentials login, bcrypt password hashes, JWT sessions, basic roles and user/company module booleans.
- Showroom catalogue, rates, sales, returns, purchases, parties, customer orders/repairs and exports.
- Manufacturing raw materials, designs, karigars, production orders, job cards, stage logs, material movements, scrap and dispatch.
- Decimal.js helpers, PostgreSQL decimal fields, ledger/audit helper functions and transaction use in selected workflows.
- Local Ollama, Whisper.cpp and Tesseract integrations; approved AI tool registry; optional Gemini-backed voice/TTS code.
- Worker automation and basic PostgreSQL dump support.
- Local PostgreSQL startup preflight, detached from app console lifecycle.
- One-time first-owner setup for empty databases; setup requires a non-placeholder Auth.js secret, creates the company/owner atomically, enforces a 12-character password minimum and records an initial audit event.
- Demo login and data seeding are opt-in; regular login no longer pre-fills shared demo credentials.
- Persistent HMAC-keyed per-account login throttling: five failed attempts in a 15-minute window trigger a 15-minute lock; successful login clears the counter.
- Ed25519 license payload verifier, per-installation Company ID, LicenseRecord persistence, owner license import/status page, internal issuer tools, module and AI-feature gates on reviewed routes, and user-count limit enforcement.
- Server-side direct-URL guards for showroom, manufacturing, accounts, AI Center and owner settings sections.
- Gold/silver rates and Ahmedabad live-rate preview/sync are now accessible across **ALL licensed modules** (`CORE` access): added top-level `/rates` route, global live gold rate pill in `AppShell`, unrestricted rate read in `/api/dashboard`, and moved `sync_ahmedabad_live_rates` out of showroom-only AI tool restriction.
- Phase 1 security changes in this iteration: HTTP security headers & CSP baseline in `next.config.ts`; centralized `src/lib/security.ts` (prompt injection defense, secret redaction in audit logs, CSV formula-injection neutralization, upload validation, field-level RBAC matrix, rate limiting helper); tenant-scoped karigar balance updates in `src/lib/ledger.ts`.
- Phase 2–8 core additions: deterministic Production Profit Simulator (`src/lib/manufacturing/profit-simulator.ts` + `/api/manufacturing/profit-simulator`), Gold Reconciliation & Karigar Aging API (`/api/manufacturing/gold-reconciliation`), global `Ctrl+K` Command Palette in `AppShell`, hardened Electron desktop shell & preload (`electron/main.cjs`, `electron/preload.cjs`, `electron/electron-builder.yml`), optional Roboflow/local CV adapter (`src/lib/vision/roboflow.ts` + `/api/ai/vision`), and deterministic CAD manufacturability validator (`src/lib/cad/validation.ts`).
- Automated core logic verification suite added: `scripts/verify-core-logic.ts` (9 passing suites covering Ed25519 licensing, prompt injection, secret redaction, CSV sanitization, upload validation, RBAC, profit simulator, CAD validation, and disabled-by-default vision).
- Full UI/UX & workflow expansion:
  - **Workshop 3D CAD Studio (`/manufacturing/designs`)**: integrated `validateCadDesign` live casting-safety report, **Voice-to-3D CAD Prompt** modal, and **Send to Order** link.
  - **Manufacturing Command Center (`/manufacturing`)**: added live 24K rate & karigar exposure ribbon, stage distribution bar chart, and quick buttons to **3D CAD Studio**, **Gold & Profit Hub**, and **Vision QC**.
  - **Gold Reconciliation & Profit Simulator (`/manufacturing/intelligence`)**: live fine-metal ledger breakdown, karigar aging table (`Current` to `30+ days`), printable karigar statement, and side-by-side **Company-Owned vs Customer-Supplied Gold** profitability simulator.
  - **Roboflow Computer Vision & QC Studio (`/vision`)**: webcam + file upload inspection, 4 Roboflow task modes, local Photo-to-Product tagging, dataset schema JSON export, and step-by-step training workflow.
  - **AI Voice Agent (`/api/ai/voice` + `VoiceEntryModal`)**: added live gold rate queries (EN/GU/HI) and 3D CAD prompt handoff alongside karigar checks and split-gold transactions.
  - **Owner Control Center (`/settings` + `/api/settings`)**: tabbed UI with **User Edit / Active Toggle / Reset Password** (bcrypt cost 12, min 8 chars), **Append-Only Audit Log viewer**, formatted backup sizes, and module switches.
  - **Global UI Polish (`AppShell.tsx` & Dashboard)**: added Online/Offline connectivity badge, `Ctrl+K` Command Palette, header live `24K | 22K` gold rate pill, and quick-launch hero banner.
  - **Documentation**: created `docs/USER_GUIDE_AND_CREDENTIALS.md` detailing every module, existing DB accounts, safe password reset process, and Roboflow.com setup.

## Partial or Not Yet Release-Ready

- Company isolation: application filters are common but no RLS, branch model, or comprehensive cross-tenant test suite.
- RBAC: coarse role enum and two module flags; not custom roles, per-action policies, field-level access or complete role coverage.
- Gold ledger: ledger tables/helpers exist, but not every custody workflow is represented as a balanced atomic movement with full lineage.
- Production: orders, split cards and stages exist; routes, merge genealogy, QC/hallmarking, work-job challans and full costing remain incomplete.
- AI assistant: approved tools and local fallback exist; per-user tool policies, per-feature entitlements, prompt-injection evaluations, usage limits and complete approval workflows remain incomplete.
- Voice: local Whisper plus optional Gemini calls exist; no tested Gujarati accuracy report or full consent/recording lifecycle.
- Backup: local full PostgreSQL dump is required; failure no longer creates a misleading partial snapshot. Attachments/configuration, encryption, retention, integrity checks and restore are still unimplemented/unverified.
- Demo mode: seed data is labelled, but shared credentials are visible in the login UI and isolation from a customer installation is not enforced.

## Not Implemented / Unverified

- License renewal/device migration, public-key deployment/rotation, branches, additional branch quotas, custom roles and per-user AI entitlements. Current customer `.env` has no public license key; production APIs require a valid license, while development has a local-only no-license bypass.
- MFA, IP/global login throttling, detailed failed-login event monitoring and reauthentication. The initial owner setup currently uses bcrypt cost 12; Argon2id evaluation remains open.
- PostgreSQL RLS, least-privilege application DB role, encrypted secrets/backups and verified restore.
- Electron desktop installer, secure IPC/preload, signed updates and first-run activation.
- Roboflow training/export pipeline, evaluated local inspection models and model rollback.
- Manufacturing-grade parametric CAD validation, STEP export, dimension/tolerance checks and production approval.
- Digital scale/device adapters, weighing-scale certification and machine availability.
- Vitest/Playwright suite, isolated test database, tenant security tests and backup restore tests.
- Commercial license inventory/approval for application dependencies, pretrained models, PostgreSQL/Ollama/Whisper runtime binaries and datasets.

## Modified Files in Phase 1

See Git diff for this milestone. The pre-change checkpoint is commit `4558c8a`; the PostgreSQL pre-Phase-1 backup is `backups/pre-phase1-20261220-141210.sql`.

## Verification

- Full `npm run typecheck` and `npm run build` passed after Phase 1 route edits.
- Direct upload authorization checks passed: 401 unauthenticated, 200 same company, 404 different company path.
- Showroom-only salesperson was denied manufacturing API access (403), retained product access (200), and received no job-card search hits.
- A Windows Ctrl+C interruption still appeared in the PostgreSQL log during a later tool run; the startup preflight recovered it, but the signal source must be isolated before claiming uninterrupted service lifetime.
- `npm audit --omit=dev`: 15 advisories at review date.
- `npm run lint`: not a usable gate; invokes an interactive ESLint configuration wizard.
