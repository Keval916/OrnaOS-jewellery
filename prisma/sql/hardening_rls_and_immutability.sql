-- =============================================================================
-- OrnaOS PostgreSQL High-Security Hardening Script (Non-Destructive / Additive)
-- =============================================================================
-- IMPORTANT:
--   1. Take a verified pg_dump backup BEFORE running on any database.
--   2. Rehearse on a disposable staging DB FIRST.
--   3. Do NOT run automatically during Vercel build.
--   4. Use a dedicated non-superuser app role (`ornaos_app`) for runtime traffic,
--      and keep the migration owner role strictly for CI/manual migrations.
-- =============================================================================

-- 1. APPEND-ONLY IMMUTABILITY TRIGGERS (Financial, Gold, Audit & Movement Logs)
-- Prevents secret UPDATE or DELETE on posted ledger & audit rows even if app creds leak.
CREATE OR REPLACE FUNCTION ornaos_prevent_ledger_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'OrnaOS Security: % is append-only. Use a compensating reversal entry instead of %.',
    TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  tbl text;
  immutable_tables text[] := ARRAY[
    'MetalLedgerEntry',
    'FinancialLedgerEntry',
    'AuditLog',
    'JobCardStageLog',
    'StoneMovement',
    'MovementEvent'
  ];
BEGIN
  FOREACH tbl IN ARRAY immutable_tables LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_immutable_%s ON public.%I;', lower(tbl), tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_immutable_%s BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION ornaos_prevent_ledger_mutation();',
        lower(tbl), tbl
      );
    END IF;
  END LOOP;
END $$;

-- 2. LEAST-PRIVILEGE RUNTIME ROLE TEMPLATE (Replace password via secret manager!)
-- Run only as DBA when provisioning a dedicated runtime DB user:
--
--   CREATE ROLE ornaos_app LOGIN PASSWORD '<STRONG-RANDOM-SECRET>'
--     NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
--   GRANT CONNECT ON DATABASE ornaos TO ornaos_app;
--   GRANT USAGE ON SCHEMA public TO ornaos_app;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ornaos_app;
--   -- Revoke UPDATE/DELETE explicitly on immutable ledger & audit tables:
--   REVOKE UPDATE, DELETE, TRUNCATE ON "MetalLedgerEntry", "FinancialLedgerEntry",
--     "AuditLog", "JobCardStageLog", "StoneMovement", "MovementEvent" FROM ornaos_app;
--   REVOKE CREATE ON SCHEMA public FROM ornaos_app;
--   ALTER ROLE ornaos_app SET statement_timeout = '15s';
--   ALTER ROLE ornaos_app SET idle_in_transaction_session_timeout = '10s';
--   ALTER ROLE ornaos_app SET lock_timeout = '5s';

-- 3. OPTIONAL TENANT ROW-LEVEL SECURITY (RLS) — ENABLE ONLY AFTER SETTING
--    `SET LOCAL app.current_company_id = '<companyId>';` PER PRISMA TRANSACTION!
--
--   ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "Karigar" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "SaleInvoice" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "PurchaseEntry" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "JobCard" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "MetalLedgerEntry" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "FinancialLedgerEntry" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "Stone" ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
--
--   CREATE POLICY tenant_isolation_product ON "Product"
--     USING ("companyId" = current_setting('app.current_company_id', true))
--     WITH CHECK ("companyId" = current_setting('app.current_company_id', true));
--   (Repeat identically for each tenant-scoped table above.)
