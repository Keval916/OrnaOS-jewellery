# AUDIT_BASELINE — OrnaOS Mission No. 1

- **Audit Date:** 2027-01-01
- **Repository:** `https://github.com/Keval916/OrnaOS-jewellery`
- **Branch:** `main`
- **Verified HEAD Commit:** `6cbb6f95972db955b2e2cb009df53bda73853267` (*"little functionality wise changes doing"*)
- **Working Tree State:** **CLEAN** (`git status --short` returned empty at start of G0 audit)
- **Live Production URL:** `https://orna-os-jewellery.vercel.app/` (metadata reported `READY` at same SHA — **not** proof of functional or security readiness)
- **Mode:** **READ-ONLY DISCOVERY (G0)** — Zero production code edits, zero DB mutations, zero deployments, zero secrets read or printed.

## Exact Verified Repository Scope (`6cbb6f9`)
- **API Route Handlers (`src/app/api/**/route.ts`):** `93`
  - `noAuth`: `6` (includes auth/public/lineage/health/setup endpoints — requires per-route review)
  - `noTenant` (`companyId` absent): `10`
  - `noMod` (no `hasModuleAccess` / `hasTallyAccess` / `hasAiFeatureAccess`): `38`
  - `noRole` (no `.role` / `hasRole` / `ADMIN_REVERSAL_ROLES` / `canManage`): `55`
  - `mutationsWithoutTx` (mutation handler with no `$transaction`): `53`
  - `mutationsWithoutIdempotency` (mutation handler with no `idempotencyKey`): `59`
- **Documentation Present:** `23` markdown docs across `docs/` including `SECURITY_AUDIT.md`, `HARDWARE_TEST_REPORT.md`, `movement-coverage.md`, `implementation-status.md`, and `next-gen/` reports.
- **Package Scripts (`package.json`):**
  - `dev`, `build`, `postinstall`, `vercel-build`, `start`, `worker`, `lint`, `typecheck`, `db:*`, `license:*`
  - **Gap Confirmed (F09):** No `test` / `test:unit` / `test:e2e` script exists in `package.json`.
  - **Gap Confirmed (F09):** `vercel-build` executes `(prisma migrate resolve --rolled-back 0_init || true) && (prisma migrate resolve --rolled-back 20261227_movement_control_journal || true) && prisma migrate deploy && next build --turbopack`.

## Confirmed Baseline Source Findings (`F01`–`F11`)
| ID | Severity | Status | Verified Source Evidence (`6cbb6f9`) |
|---|---|---|---|
| **F01** | **P0** | CONFIRMED | `src/app/api/movement/journal/route.ts:218–290` — `POST` checks `getActiveSession()` only on `REGISTER_CONTAINER`, `REGISTER_ENTITY`, `POST_EVENT`, `RECONCILE_TRAYS`; lacks module/role/branch gates. |
| **F02** | **P0** | CONFIRMED | `src/app/api/movement/section7/route.ts:18–30, 106–130, 167` — `GET` and draft `POST` check session only; `REVIEW_RECORD` sets status directly without transition table or self-approval block. |
| **F03** | **P0** | CONFIRMED | `src/app/api/smartweigh/measurements/route.ts:27–122` — client supplies `source`/`isStable`/`isOverload`; `stationId`/`referenceId` unvalidated; duplicate `idempotencyKey` skips payload hash check; measurement & audit log not in `$transaction`. |
| **F04** | **P0** | CONFIRMED | `src/lib/ledger.ts:56–60, 88–94, 120–124` — global `idempotencyKey` lookup (not tenant-scoped) and non-atomic cached `karigar.goldBalanceFineG` read-compute-write. |
| **F05** | **P0** | CONFIRMED | `src/app/api/sales/route.ts` — count-based invoice numbering and `productId`-scoped metal ledger key (repeated product lines alias). |
| **F06** | **P0** | CONFIRMED | Legacy routes (`sales`, `purchases`, `memos`, `transfers`, `job-cards`) do not call canonical `postMovementEvent()` yet. |
| **F07** | **P0** | CONFIRMED | `src/app/api/enterprise/transfers/route.ts:55–128` — `POST`/`PATCH` check session only; no role/module/branch ownership check; count-based `challanNo`; arbitrary `PATCH` state writes. |
| **F08** | **P0** | CONFIRMED | `src/app/api/enterprise/einvoice/route.ts:139–197` — client-supplied `irnNumber` sets `status: "SIGNED_LIVE"`; `PATCH` checks session only and updates fields directly. |
| **F09** | **P0** | CONFIRMED | `package.json:10` — `vercel-build` runs blind `prisma migrate resolve --rolled-back ... \|\| true`; no automated `test` script. |
| **F10** | **P0** | PARTIAL / RESCAN | Security controls exist partially (`isActive`/`tokenVersion` checks in `src/lib/auth.ts`), but full dependency/secret scan, RLS evaluation, and encrypted backup+restore remain pending. |
| **F11** | **P1** | CONFIRMED | `src/lib/cad/validation.ts:18–95` — explicitly sets `requiresExpertApproval: true`; lacks watertight/manifold/self-intersection/stone-seat topology checks. |
| **F12** | **P1** | EXTERNAL_DEPENDENCY | Physical RS232/USB/BLE scales, raw ZPL/TSPL printers, UHF RFID portals, and real hold-out Vision QC datasets remain uncertified. |
| **F13** | **P1** | PARTIAL | Conflicting status wording between `docs/next-gen/ORNAOS_QA_AUDIT_REPORT.md` and `docs/next-gen/ORNAOS_FEATURE_STATUS.md`. |
| **F14** | **P1** | UNKNOWN / PARTIAL | Full competitor data migration wizard (`Orna Switch`) with dry-run/quarantine/reversible batch not yet built/verified end-to-end. |
| **F15** | **P1** | PARTIAL | Cloud vs local-offline desktop data boundaries need explicit mode-specific user notices and isolated testing. |

## Release Gate Position
- **Current Gate:** **`G0 — READ-ONLY BASELINE COMPLETE`**
- **Action Required:** Keval's explicit approval before creating an isolated feature branch and implementing **P0A/P0B** fixes (one PR-sized slice at a time).
