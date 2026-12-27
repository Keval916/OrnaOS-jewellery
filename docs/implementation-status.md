# OrnaOS — Movement Control Implementation Status (`docs/implementation-status.md`)

**Branch:** `feat/movement-control-journal` (isolated from `main`; all unrelated working-tree changes preserved)  
**Disposable Test DB:** `ornaos_movement_test` on `localhost:5432` (**zero writes or destructive changes to live `/ornaos`**)  
**Production Deployment:** None (per brief rules).

---

## 1. Migration & Schema IDs
- **Migration ID:** `20261227_movement_control_journal`
- **Path:** `prisma/migrations/20261227_movement_control_journal/migration.sql`
- **Safety Check:** Strictly additive (`CREATE TYPE` / `CREATE TABLE` / `CREATE INDEX` + `FOREIGN KEY` constraints **only on new tables**). Zero `DROP`, zero alterations to existing tables.
- **New Models Added:**
  - `MovementContainer`, `TrackedEntity`, `ContainerMembership`
  - `MovementEvent`, `MovementEventLine`
  - `CustodyObligation`, `TrayReconciliationRun`, `StationHealthHeartbeat`, `MovementOutbox`, `Section7Record`

---

## 2. Files Created / Modified
- **Docs:**
  - `docs/movement-coverage.md` (Section 1 full 20-workflow baseline audit)
  - `docs/implementation-status.md` (this status log)
- **Domain & Command Services:**
  - `src/lib/movement/math.ts` (exact `Decimal.js` fine-weight formula, mass-balance conservation, equal-count swap detection, Gujarati missing-handover hint, offline sequence-gap check, container cycle guard)
  - `src/lib/movement/command-service.ts` (append-only canonical journal writer, optimistic version locking, idempotency + payload hash conflict guard, negative-balance prevention, atomic outbox, bidirectional tray reconciliation, closing gate, append-only reversal, Known-Then vs Corrected-Now timeline)
  - `src/lib/movement/section7.ts` (deterministic Section 7 engines: `#15 Customer Promises`, `#1 Smart Pairing`, `#2 Order Reassignment`, `#9 Last Change Deadline`, `#3 Final Weight Forecast`, `#10 Waiting Time`, `#13 Chain Cutting`, `#5 Family Gold Allocation`)
- **APIs (Auth + Zod + Tenant-Scoped):**
  - `src/app/api/movement/journal/route.ts`
  - `src/app/api/movement/section7/route.ts`
- **UI & Navigation:**
  - `src/app/(dashboard)/movement-control/page.tsx` (One-Scan Timeline, Equal-Count Tray Swap Check, Obligations & Closing Gate, Capture Coverage, Section 7 Customer Promises Workbench)
  - `src/components/layout/AppShell.tsx`, `src/lib/permissions/tabs.ts`, `src/lib/i18n/phrases.ts`
- **Executable Tests:**
  - `scripts/verify-movement-acceptance.ts`

---

## 3. Exact Verification Commands & Actual Results

### `npx.cmd tsx scripts/verify-movement-acceptance.ts` (on `ornaos_movement_test`)
Result: **16/16 PASSED** (15 `PASS`, 1 `SIMULATED` honestly labelled for RFID observation)

| Check | Status | Actual Evidence |
|---|---|---|
| `HIERARCHY-CYCLE` | **PASS** | Cycle `vault -> counter -> vault` rejected |
| `T01` (Equal-count tray swap) | **PASS** | Both trays flagged `SWAP_DETECTED` despite equal counts & weights |
| `T02` (Try-on obligation & Gujarati hint) | **PASS** | `"બુટ્ટી E-02 છેલ્લે કાઉન્ટર ૨ પર ચકાસાઈ હતી. ટ્રે T-07માં પરત મૂક્યાની પુષ્ટિ બાકી છે."` |
| `T03` (Jangad conservation) | **PASS** | `10` Jangad: `4` returned, `3` sold, `2` outside ⇒ `1` unexplained |
| `T04` (Sealed packet + idempotency conflict) | **PASS** | Retry deduplicated; different payload threw `IDEMPOTENCY_CONFLICT` |
| `T05` (Fine-metal conservation) | **PASS** | `0.5000g` unresolved preserved even when tolerance is `0.75g` |
| `T06` (Purity & owner isolation) | **PASS** | Unverified purity stays `null`; verified `10g@916 = 9.1600g`; customer-owned mixing blocked |
| `T07` (Stone count & carat) | **PASS** | `12` stones: `9` set, `2` returned, `1` broken tracked independently |
| `T08` (Concurrent double-sell race) | **PASS** | `Promise.allSettled`: `1` succeeded, `1` blocked via optimistic version lock |
| `T09` (Noisy RFID observation) | **SIMULATED** | Simulated RFID observation did NOT mutate custody, location, or qty |
| `T10` (Offline sequence gaps) | **PASS** | Detected missing `seq=[3,6]`, duplicate `[5]` |
| `T11` (Negative balance guard) | **PASS** | Double output strictly rejected with `NEGATIVE_BALANCE` |
| `T12` (Append-only reversal & timeline) | **PASS** | `KnownThen=3`, `CorrectedNow=4`; customer-safe copy omits internal actor/reason |
| `T13` (Cross-company tenant isolation) | **PASS** | Cross-company timeline returned `0` rows |
| `T14` (Closing gate) | **PASS** | Clean close blocked (`1` open obligation, `2` swap incidents); provisional close allowed |
| `T15` (Section 7 deterministic checks) | **PASS** | `<20g != <=20g`, pairs `2→1` on tighter spread, engraved excluded, stale casting blocked, forecast suppressed (`n=2`), wait `unknown=1`, family over-alloc blocked, chain cut conserved |

### Pending / Next Incomplete Items (Honest Disclosure)
1. **Apply migration to live local `/ornaos`** only after backing up `/ornaos` and restarting the dev server (Windows DLL lock cleared).
2. **Legacy route migration:** Route existing `sales`, `purchases`, `memos`, `transfers`, and `job-cards` endpoints to also emit `postMovementEvent` rows under a branch feature flag (shadow comparison first, zero double posting).
3. **Additional Section 7 UI forms:** Expose dedicated tabs inside `/movement-control` for `#1–#14` (currently `#15 Customer Promises` has a live UI form; all core math functions are implemented and tested in `src/lib/movement/section7.ts` and `/api/movement/section7`).
4. **Physical hardware pilot:** Validate scan time, missed reads, false alerts, and tare checks with a real weighing scale, thermal printer, and UHF RFID reader (never represented by simulated tests).
5. **Prisma DLL reload:** Stop/restart local `next dev` server before running `npx prisma generate` so `query_engine-windows.dll.node` updates cleanly (types in `index.d.ts` are already updated).
