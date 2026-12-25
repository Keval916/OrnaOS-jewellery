-- Platform superadmin role (ensure the enum has it; no-op if already present)
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPERADMIN';

-- Per-company Tally switch, controlled only by the platform superadmin
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "enableTally" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "LedgerAccount" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "group" VARCHAR(16) NOT NULL,
  "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "customerId" TEXT,
  "supplierId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LedgerAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "LedgerAccount_companyId_code_key" ON "LedgerAccount"("companyId", "code");
CREATE INDEX IF NOT EXISTS "LedgerAccount_companyId_group_idx" ON "LedgerAccount"("companyId", "group");

CREATE TABLE IF NOT EXISTS "Voucher" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "voucherType" VARCHAR(16) NOT NULL,
  "voucherNo" TEXT NOT NULL,
  "voucherDate" TIMESTAMP(3) NOT NULL,
  "narration" TEXT,
  "totalAmount" DECIMAL(14,2) NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Voucher_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Voucher_companyId_voucherNo_key" ON "Voucher"("companyId", "voucherNo");
CREATE INDEX IF NOT EXISTS "Voucher_companyId_voucherDate_idx" ON "Voucher"("companyId", "voucherDate");

CREATE TABLE IF NOT EXISTS "VoucherLine" (
  "id" TEXT NOT NULL,
  "voucherId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT "VoucherLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VoucherLine_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VoucherLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "VoucherLine_accountId_idx" ON "VoucherLine"("accountId");
CREATE INDEX IF NOT EXISTS "VoucherLine_voucherId_idx" ON "VoucherLine"("voucherId");
