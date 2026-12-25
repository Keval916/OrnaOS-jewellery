-- CreateTable
CREATE TABLE IF NOT EXISTS "GoldScheme" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "schemeCode" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "monthlyAmount" DECIMAL(14,2) NOT NULL,
    "durationMonths" INTEGER NOT NULL DEFAULT 11,
    "bonusMonths" INTEGER NOT NULL DEFAULT 1,
    "totalPaidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paidInstallments" INTEGER NOT NULL DEFAULT 0,
    "bonusAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "maturityValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maturityDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoldScheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "SchemeInstallment" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "installmentNo" INTEGER NOT NULL,
    "amountPaid" DECIMAL(14,2) NOT NULL,
    "paymentMode" TEXT NOT NULL DEFAULT 'UPI',
    "receivedBy" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SchemeInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "RateLockBooking" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "bookingNo" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
    "lockedRatePerG" DECIMAL(14,2) NOT NULL,
    "bookedWeightG" DECIMAL(14,4) NOT NULL,
    "totalBookedValue" DECIMAL(14,2) NOT NULL,
    "advancePaid" DECIMAL(14,2) NOT NULL,
    "balanceDue" DECIMAL(14,2) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RateLockBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ApprovalMemo" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "memoNo" TEXT NOT NULL,
    "partyName" TEXT NOT NULL,
    "partyPhone" TEXT NOT NULL,
    "partyType" TEXT NOT NULL DEFAULT 'CUSTOMER',
    "itemDescription" TEXT NOT NULL,
    "itemCode" TEXT,
    "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "estimatedValue" DECIMAL(14,2) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returnDueAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ON_APPROVAL',
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApprovalMemo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "VaultRegisterEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entryDate" TIMESTAMP(3) NOT NULL,
    "openingGoldG" DECIMAL(14,4) NOT NULL,
    "closingGoldG" DECIMAL(14,4) NOT NULL,
    "varianceGoldG" DECIMAL(14,4) NOT NULL,
    "openingCashINR" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closingCashINR" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "openedBy" TEXT NOT NULL,
    "closedBy" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VaultRegisterEntry_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "GoldScheme_companyId_schemeCode_key" ON "GoldScheme"("companyId", "schemeCode");
CREATE INDEX IF NOT EXISTS "GoldScheme_companyId_status_idx" ON "GoldScheme"("companyId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "SchemeInstallment_schemeId_installmentNo_key" ON "SchemeInstallment"("schemeId", "installmentNo");
CREATE UNIQUE INDEX IF NOT EXISTS "RateLockBooking_companyId_bookingNo_key" ON "RateLockBooking"("companyId", "bookingNo");
CREATE INDEX IF NOT EXISTS "RateLockBooking_companyId_status_expiresAt_idx" ON "RateLockBooking"("companyId", "status", "expiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ApprovalMemo_companyId_memoNo_key" ON "ApprovalMemo"("companyId", "memoNo");
CREATE INDEX IF NOT EXISTS "ApprovalMemo_companyId_status_returnDueAt_idx" ON "ApprovalMemo"("companyId", "status", "returnDueAt");
CREATE INDEX IF NOT EXISTS "VaultRegisterEntry_companyId_entryDate_idx" ON "VaultRegisterEntry"("companyId", "entryDate");
