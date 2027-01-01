# OrnaOS Database High-Security Guide

## 1. Already Enforced in Application Code
- **Tenant Isolation (`companyId`):** Enforced across API routes and `getActiveSession()` re-checks `isActive`, `tokenVersion`, `role`, and company license on every request.
- **Public Health Endpoint Hardening (`/api/health`):** No raw Prisma/DB errors, hostnames, or credentials are returned to callers; tracks `dbLatencyMs`.
- **Append-Only Ledger Pattern:** Financial, metal, stone, and movement corrections use compensating reversals rather than destructive edits.
- **No Blind Production Migrations:** `vercel-build` no longer executes `prisma migrate resolve --rolled-back ... || true` or auto `migrate deploy`.
- **Demo Data Lock:** `populate-sample` / `populate-extra` require `NODE_ENV === "development"` AND `ORNAOS_ISOLATED_DEMO === "1"`.

## 2. Database-Layer Hardening Script (`prisma/sql/hardening_rls_and_immutability.sql`)
1. Take a verified encrypted backup first:
   `pg_dump --format=custom --no-owner "$DATABASE_URL" | gpg --symmetric --cipher-algo AES256 -o ornaos-backup.dump.gpg`
2. Rehearse `prisma/sql/hardening_rls_and_immutability.sql` on a disposable staging DB.
3. Verify that `UPDATE` or `DELETE` on `MetalLedgerEntry`, `FinancialLedgerEntry`, `AuditLog`, `JobCardStageLog`, `StoneMovement`, and `MovementEvent` raises an exception.
4. Provision the non-superuser runtime role (`ornaos_app`) with `NOBYPASSRLS`, `statement_timeout = '15s'`, `idle_in_transaction_session_timeout = '10s'`, and `lock_timeout = '5s'`.
5. Require TLS on all cloud DB connections (`?sslmode=require`).

## 3. Environment Separation Checklist
- Separate PostgreSQL databases for **Development**, **Preview/Staging**, and **Production**.
- Never commit `.env`, `.env.local`, or dump files to Git.
- Rotate database credentials immediately if exposed on any developer laptop.
- Rehearse a full restore into a blank isolated database monthly and verify row counts + ledger sums.
