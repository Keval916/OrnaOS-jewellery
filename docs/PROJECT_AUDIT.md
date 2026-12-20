# OrnaOS Project Audit

**Review date:** 2026-12-20  
**Scope:** Source/configuration review of the current workspace. This is not a formal penetration test, tax/legal opinion, or commercial-license certification.

## Architecture

- **Web:** Next.js 15 App Router, React 19, TypeScript, Turbopack; server-rendered pages and route-handler APIs under `src/app`.
- **Data:** PostgreSQL 17 and Prisma. The current schema has a `Company` tenant and `companyId` on most business models. There is no `Branch`, `License`, or entitlement model, and no PostgreSQL row-level security policy was found.
- **Authentication:** Auth.js Credentials provider, JWT sessions, bcryptjs password hashes. Roles and module booleans are stored on `User`; company module booleans are on `Company`.
- **Files:** Uploads are stored on the local filesystem under `uploads/<companyId>/<subdirectory>` and served through an API route.
- **Background work:** A separate TypeScript worker processes automations and database backups.
- **AI:** Approved Prisma tools, local Ollama, local Whisper.cpp and Tesseract.js are present. Gemini-backed voice/TTS code can send data to a cloud provider when configured. CAD generation currently produces parametric mesh/STL and SVG concept output; it is not a validated production CAD workflow.

## Priority Findings

| Priority | Finding | Current status |
|---|---|---|
| High | File downloads previously had no authentication or tenant check. | Fixed in this pass: route requires a session and exact company path match. |
| High | Several mutation paths accepted foreign-company record IDs. | Fixed in reviewed sales, purchase, customer-order, repair, materials/design, production-order and AI-control paths; a full automated route sweep remains required. |
| High | Many module routes previously relied on the UI rather than server-side user/company module checks. | Central module predicate added and applied to core showroom/manufacturing routes, dashboard, search, reports, PDFs and selected AI routes. Remaining routes need continued audit. |
| High | The settings API allowed managers to create owners and change company-wide settings. | Fixed: settings reads/writes are owner-only. |
| High | Local PostgreSQL was not automatically started by `npm run dev`, and a console interrupt could stop it. | Fixed: shared startup preflight launches the bundled server detached and waits for readiness. |
| High | Production-grade signed licensing, branch isolation, MFA, network-level login limits and per-action permissions are absent. | Open; persistent HMAC-keyed per-account login throttling is now present, but this is only one part of authentication hardening. |
| High | Production dependencies reported 15 advisories (8 high, 7 moderate) in `npm audit --omit=dev` on review date. | Open; do not apply forced major-version changes without compatibility work. |
| Medium | Demo login was prefilled and demo seeding used a shared password. | Fixed for new installs: login starts blank, demo UI is opt-in, seed requires an explicit 12+ character password, and first-run owner setup is available. Existing demo records remain in this local database and must not be shipped as customer data. |
| Medium | Backup fallback exports only selected data as JSON but uses a `.sql` filename; attachment/config backup and restore verification are absent. | Open. |
| Medium | External Gemini integration is configured in local environment; explicit per-company consent, budget, usage controls and privacy notices are not implemented. | Open. |
| Medium | Automated unit/integration/browser tests are not configured. The E2E script mutates the database. | Open; add isolated test database and non-destructive test setup. |
| Low | `npm run lint` enters an ESLint configuration prompt rather than running unattended. | Open. |

## Existing Product Areas

- Showroom: product catalogue, rates, POS sales/returns, purchases, customers/suppliers, repairs/orders and exports are represented in pages/API routes.
- Manufacturing: raw materials, designs, production orders, job cards, karigars, metal movements, scrap recovery and dispatch are represented.
- AI/automation: assistant tools, voice flows, OCR, image recognition, recommendations, alerts and scheduled automation code exist, but entitlement, approval and reliability guarantees are incomplete.
- Database: decimal fields and transaction/ledger helpers exist. Not all writes are centralized through domain services, and record-level isolation needs automated coverage.

## Release Assessment

Not ready to deploy to paying customers with real business data. The build and typecheck pass, but security controls, dependency updates, test coverage, restore proof, installation hardening, licensing and customer documentation are still required. See [SECURITY_AUDIT.md](SECURITY_AUDIT.md) and [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
