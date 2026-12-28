-- Additive & idempotent migration for OrnaVoucher (OrnaBooks / Tally double-entry engine)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VoucherStatus') THEN
        CREATE TYPE "VoucherStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "OrnaVoucher" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "voucherNo" TEXT NOT NULL,
    "voucherType" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "partyName" TEXT NOT NULL,
    "amountINR" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gstAmountINR" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "goldFineG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "stoneCarat" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "narration" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "voucherDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrnaVoucher_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrnaVoucher_companyId_voucherNo_key" ON "OrnaVoucher"("companyId", "voucherNo");
CREATE INDEX IF NOT EXISTS "OrnaVoucher_companyId_status_voucherDate_idx" ON "OrnaVoucher"("companyId", "status", "voucherDate");
CREATE INDEX IF NOT EXISTS "OrnaVoucher_companyId_sourceType_sourceId_idx" ON "OrnaVoucher"("companyId", "sourceType", "sourceId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'OrnaVoucher_companyId_fkey' AND table_name = 'OrnaVoucher'
    ) THEN
        ALTER TABLE "OrnaVoucher" ADD CONSTRAINT "OrnaVoucher_companyId_fkey"
            FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
