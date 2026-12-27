# OrnaOS — Movement Control & Custody Coverage Audit (`docs/movement-coverage.md`)

**Branch:** `feat/movement-control-journal`  
**Audit Date:** 2026-12-27  
**Baseline Stack:** Next.js `15.3.0`, React `19.0.0`, TypeScript `5.8.3`, Prisma `6.6.0`, PostgreSQL (`localhost:5432/ornaos`), `decimal.js` `10.5.0`, `zod` `3.24.3`.  
**Baseline Verification:** `npm.cmd run typecheck` passed (`0` errors) prior to starting this work.  
**Unrelated Working-Tree Changes Preserved:** Earlier session BI, Smart Assistant, Smart Operations, Smart Workshop Suite, and Gujarati/Hindi global translator files remain untouched on this branch.

---

## 1. Existing Record Inspection Summary (Code-Verified)

| Model | Code Reality | Key Gaps Identified |
|---|---|---|
| `InventoryMovement` | Appended by `sales/route.ts`, `ai/voice/confirm/route.ts`, `ai/control-center/route.ts` | Product-code level (`qtyDelta`), no independent serialised piece ID, no sender/receiver confirmation, no container manifest version. |
| `MaterialMovement` | Appended by `manufacturing/job-cards/route.ts`, `manufacturing/orders/route.ts` | Separate ledger from `MetalLedgerEntry` & `InventoryMovement`; no canonical event ID, no `fine = net * verified_fineness/1000` source link. |
| `StoneMovement` | Appended by `showroom/stones/route.ts` | Strongest existing append-only pattern (`currentStatus` projection + `idempotencyKey`), **not** yet linked to canonical movement journal or fragment weights. |
| `GoldLineageLink` & `GoldMeltBatch` | Created by `customer-experience/route.ts` (`CREATE_GOLD_LINEAGE`) | Only links `OldGoldExchange` → `Product`; does not link casting trees across multiple `JobCard`s or unassayed sweeps. |
| `TrayCountSession` | Created by `customer-experience/route.ts` (`SAVE_TRAY_COUNT`) | **Count-only** (`expectedCount`, `observedCount`); cannot detect **equal-count swaps** (`A1,B2` vs `B1,A2`). |
| `ShowroomVisit` | Created by `customer-experience/public/route.ts` & updated by `customer-experience/route.ts` | Stores `productIds[]` snapshot for booking, **no** try-on checkout/return/handover obligations per piece. |
| `StockTransfer` | `enterprise/transfers/route.ts` (`POST`/`PATCH`) | Single-line `productCode`/`qty`; **no** sealed container manifest, **no** partial receipt, **no** independent `Product` stock posting, and allows direct `CANCELLED` even after `DISPATCHED` (violates return-path rule). |
| `ApprovalMemo` | `showroom/memos/route.ts` (`POST`) | **Description-only** (`itemDescription`, optional `itemCode`); no serialised piece lock, no partial sale/return lines, no overdue obligation engine. |
| `VaultRegisterEntry` | `vault-register/route.ts` (`POST`) | Day-level totals (`openingGoldG`, `closingGoldG`, `varianceGoldG`); creates `AlertRecord` on mismatch, **no** vault seal, **no** item manifest, **no** provisional close carry-forward. |
| `WeightMeasurement` | `smartweigh/measurements/route.ts` (`POST`) | Captures `grossWeightG`, `tareWeightG`, `netWeightG`, `isStable`, `isOverload`, `rawResponse`, `idempotencyKey`; missing explicit calibration-status snapshot and stone/non-metal separation. |
| `JewelleryTag` | Prisma schema | Unique `tagCode` + `barcodeValue` + `qrPayload`; tied to `measurementId`, not yet a permanent serialised `TrackedItem` independent of SKU. |
| `RfidTag` | `enterprise/rfid/route.ts` (`POST`/`PATCH`) | Mutable `status` & `lastScannedAt` on `AUDIT_SCAN`; **no** immutable observation log, **no** adjacent-zone debouncing, **no** custody confirmation barrier. |
| `JobCardStageLog` | `manufacturing/job-cards/route.ts` (`POST`) | Records `incomingWtG`, `outgoingWtG`, `scrapWtG`; no independent receiver acknowledgement, no `purityPct` basis, no separate stone/finding reconciliation. |
| `ApprovalRequest` | Prisma schema | Supports `DISCOUNT`, `RETURN`, `EARLY_SCHEME_REDEMPTION`; not yet linked to canonical movement overrides or seal breaks. |

---

## 2. Full Movement Coverage Matrix

| # | Workflow | Physical Action | Actor | Scanner / Evidence | Existing Write Path | Item / Lot | Source → Dest | Expected Ack | Ledger Impact | Failure Recovery | Permissions | Automated Test | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Opening & Shift | Unseal vault, blind physical count, move vault→tray | Owner / Manager / Sales | Vault seal, tray & piece scan, count sheet | `vault-register/route.ts` (totals only) | Totals only (legacy) | Vault → Tray | Opening manifest acceptance | None on stock | Alert only (`VAULT_MISMATCH`) | Authenticated (weak RBAC) | None | **Partial** |
| 2 | Supplier Intake | Receive PO/memo parcel, verify weights, tag & attach | Store Mgr / Owner | OCR invoice, scale, tag print | `purchases/route.ts` (no piece ID) | Product SKU qty | Supplier → Stock | PO match & tag attach | `PurchaseEntry`, `MetalLedgerEntry` | Duplicate OCR hash | Authenticated | None | **Partial** |
| 3 | Display & Try-On | Pull pieces from tray, show/wear, handover, return or POS | Salesperson | Barcode / QR / RFID | `customer-experience/route.ts` (booking only) | `productIds[]` snapshot | Tray → Customer View → Tray/POS | Return / transfer / delivery per ID | None | None | Showroom access | None | **Missing** |
| 4 | Equal-Count Swap Detection | Reconcile tray expected IDs vs observed IDs | Salesperson / Auditor | Barcode / QR / Photo / Weight | `customer-experience/route.ts` (`TrayCountSession`) | **Count-only** | Tray | Bidirectional set diff | None | Count mismatch alert | Showroom + AI Vision | None | **Missing** |
| 5 | Reservations & Orders | Quote, deposit, lock rate, reserve piece, expire | Salesperson / Manager | Quote version, deposit receipt | `orders/route.ts`, `rate-locks` | `CustomerOrder` | Stock → Reserved | Deposit & expiry | `FinancialLedgerEntry` | Status update | Authenticated | None | **Partial** |
| 6 | Billing & Pickup | Pick, rescan physical ID, match invoice, pack, handover | Cashier / Sales | Barcode + payment ref | `sales/route.ts` | `Product.stockQty` | Stock → Customer | Handover receipt | `SaleInvoice`, `InventoryMovement`, `MetalLedgerEntry`, `FinancialLedgerEntry` | Idempotency on ledger | Showroom access | Pricing only | **Partial** |
| 7 | External Movements (Jangad / Memo / Exhibition / Hallmarking) | Dispatch sealed manifest, partial sale/return, dispute | Manager / Courier | Seal, challan, carrier receipt | `showroom/memos/route.ts` | Description-only | Showroom → External | Partial line ack / return | **None** | Direct status flip | Authenticated (weak RBAC) | None | **Missing** |
| 8 | Branch Transfer | Sealed packet dispatch, transit, partial receipt, dispute | Branch Managers | Challan, seal, receiver scan | `enterprise/transfers/route.ts` | Single `productCode`/`qty` | Branch A → Transit → Branch B | Independent receiver ack | **None** | Direct `CANCELLED` allowed | Authenticated | None | **Partial** |
| 9 | Old Gold & Repair | Intake photo, condition map, packet, test sample, return | Sales / Workshop | Photos, scale, purity test | `old-gold`, `repairs` | `OldGoldExchange`, `RepairOrder` | Customer → Packet → Workshop → Customer | Customer ack for every output | `MetalLedgerEntry` (exchange) | Manual edits | Showroom access | None | **Partial** |
| 10 | Closing (Clean vs Provisional) | Clear visits, counters, memos, POS, transfers, offline devices | Manager / Owner | Blind count, diff report | `vault-register/route.ts` (totals) | Totals only | Active → Closed / Carry-forward | Block clean close on gap | Alert only | Manual note | Authenticated | None | **Partial** |
| 11 | Factory Vault Issue & Weigh-In | Batch issue, weigh-out, recipient weigh-in, segregated owner | Vault Mgr / Karigar | Scale + Job Card + Badge | `manufacturing/job-cards/route.ts` | `JobCard`, `MaterialMovement` | Vault → Karigar | Weigh-in confirmation | `MaterialMovement`, `MetalLedgerEntry` | Idempotency key | Mfg access | None | **Partial** |
| 12 | Casting Tree Split / Merge | Link wax, tree, melt inputs → multiple jobs, sprues, remelt | Casting Lead | Scale, tree ID, melt batch | `customer-experience/route.ts` (`GoldMeltBatch`) | `OldGoldExchange`→`Product` only | Melt → Jobs + Sprues | Exact fine balance conservation | `GoldLineageLink` | None | Mfg access | None | **Missing** |
| 13 | Stage Operations & Handover | Partial qty, pause, overnight, worker swap, scrap | Karigar / Supervisor | Job card scan + scale + badge | `manufacturing/job-cards/route.ts` (`JobCardStageLog`) | `JobCard` aggregate | Stage A → Stage B | Dual custody confirm | `JobCardStageLog` | None | Mfg access | None | **Partial** |
| 14 | Stone Issue / Set / Break / Return | Count & carat tracking, fragments, certificate link | Setter / Store | Stone ID + carat scale | `showroom/stones/route.ts` (`StoneMovement`) | Individual `Stone` | Store → Job → Product/Return | Independent count & carat ack | `StoneMovement` | Idempotency key | Authenticated | None | **Partial** |
| 15 | Scrap & Refinery Settlement | Recovery container, dispatch, assay, fine return | Workshop Mgr | Container seal, assay cert | `ScrapRecovery` (no container) | `JobCard` scrap row | Bench → Container → Refinery | Settlement without double credit | `MetalLedgerEntry` | None | Mfg access | None | **Partial** |
| 16 | Subcontractor / Lab / Hallmarking | Outward challan, partial receipt, changed IDs, rejects | Dispatch Mgr | Challan, seal, carrier | `VendorOutsourceJob` | Aggregate weight | Factory → Vendor | Partial receipt ack | None | Manual status | Mfg access | None | **Partial** |
| 17 | QC, Dispatch & Showroom Receipt | Pair/dimension check, final weight, pack, single receipt | QC / Dispatch / Store | Barcode + final scale | `DispatchRecord` | Aggregate qty/wt | Factory → Showroom | Same identity received once | None | None | Mfg access | None | **Missing** |
| 18 | RFID / Vision / OCR Observations | Debounce pulses, monitor reader disconnect, quarantine noisy reads | System / Staff | HID/UHF reader, camera, OCR | `enterprise/rfid/route.ts` | Mutable `RfidTag` | Zone sighting | Explicit confirmation for moves | Mutates `lastScannedAt` | None | Authenticated | None | **Unsupported Hardware (Live UHF Portal)** / **Partial (Manual/HID)** |
| 19 | Offline Device Sync & Sequence Gaps | Persist pending observations offline, detect missing seq | Local Device / Worker | Device seq + idempotency key | Not implemented | N/A | Device → Server | Conflict & gap review | None | None | N/A | None | **Missing** |
| 20 | Reversal, Retag, Write-off & Staff Exit | Append-only reversal preserving original & downstream history | Owner / Manager | Approval + reason + evidence | Direct updates in routes | Varied | Varied | Independent approval | Varied | Overwrites in some routes | Weak in memos/transfers | None | **Missing** |

---

## 3. Site-Specific Assumptions
- Local PostgreSQL (`localhost:5432/ornaos`) serves as the development instance; **disposable test database** or isolated company fixtures are used for automated acceptance tests (`T01`–`T15`).
- Physical UHF RFID portals, live RS-232/USB weighing scales, and ZPL/TSPL printers are **not physically attached** in this environment; hardware flows are tested via isolated simulation fixtures marked `simulated` (never writing live stock).
- Core movement journal runs **100% deterministically offline** with zero mandatory cloud AI dependency.
