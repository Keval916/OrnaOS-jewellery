# OrnaOS — PostgreSQL & Prisma Database Schema Specification

## Core Design Rules
1. **Company Data Isolation:** Every business table includes `companyId` referencing `Company.id`. All queries enforce `companyId` from the authenticated session.
2. **Exact Decimal Precision:** Weights use `Decimal(14, 4)` (grams to 0.0001g) and currency amounts use `Decimal(14, 2)` (INR ₹). Fine-metal normalization uses `fineWeight = grossOrNetWeight * (purityPercent / 100)`.
3. **Append-Only Ledgers:** `MetalLedgerEntry`, `FinancialLedgerEntry`, `MaterialMovement`, and `AuditLog` are append-only. No destructive updates or deletes; corrections post signed reversal/adjustment records referencing `reversalOfId`.
4. **Idempotency & Duplicate Prevention:** `idempotencyKey` on stock movements, ledger postings, and automation runs; `fileHash` (SHA-256) on uploaded invoices/documents and product images.

## Entity Groups
- **Tenancy & Auth:** `Company`, `User`, `AuditLog`
- **Rates & Accounts:** `MetalRate`, `MetalLedgerEntry`, `FinancialLedgerEntry`, `PaymentRecord`
- **Showroom Core:** `Product`, `ProductImage`, `InventoryMovement`, `Customer`, `Supplier`
- **Showroom Transactions:** `SaleInvoice`, `SaleItem`, `SalesReturn`, `OldGoldExchange`, `PurchaseEntry`, `PurchaseItem`, `CustomerOrder`, `RepairOrder`
- **Manufacturing Core:** `RawMaterial`, `DesignItem`, `Karigar`, `ProductionStageConfig`
- **Manufacturing Execution:** `ProductionOrder`, `JobCard`, `JobCardStageLog`, `MaterialMovement`, `ScrapRecovery`, `DispatchRecord`
- **AI & Automation:** `AiRecommendation`, `AlertRecord`, `PendingConfirmation`, `AutomationSetting`, `AutomationLog`, `ScannedDocument`, `BackupRecord`

## Current Schema Audit (2026-12-20)

This document includes design rules, but those rules are not all enforced by the current Prisma schema or every API route.

- `Company` is the current tenant root. `User` belongs to one company and has a role plus `canUseShowroom`, `canUseManufacturing`, and `canApproveSensitive` booleans.
- `LicenseRecord` now stores the signed payload, key ID and Ed25519 signature per company. `Company.installationId` binds licenses to one installation. `LoginThrottle` stores HMAC-derived email keys, counters and lock windows without storing attempted email addresses.
- No `Branch`, custom-role, granular permission-grant, per-user AI-usage or detailed login-event model was found.
- Company scoping is implemented in application queries; PostgreSQL row-level security is not configured.
- The current schema does not make all business foreign keys composite with `companyId`. API-level ownership checks are therefore essential and need automated cross-company tests.
- Ledger and audit models exist, but append-only behavior is primarily an application convention; database permissions/triggers do not make those tables tamper-proof.
- `BackupRecord` tracks backup metadata; it does not represent an attachment/configuration archive or verified restore state.
- The current installed schema should be treated as the source of truth for migrations; this specification is not a substitute for inspecting generated SQL or proving a restore.
