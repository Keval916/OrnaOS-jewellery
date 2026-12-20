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
