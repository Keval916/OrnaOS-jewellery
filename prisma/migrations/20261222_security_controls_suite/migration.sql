-- Security Controls Suite: Sign Out All Devices (tokenVersion),
-- Approval Thresholds, Rate Lock Expiry Alert Days, and ApprovalRequest table

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Company"
  ADD COLUMN IF NOT EXISTS "maxDiscountWithoutApproval" DECIMAL(14,2) NOT NULL DEFAULT 5000.00,
  ADD COLUMN IF NOT EXISTS "maxReturnWithoutApproval" DECIMAL(14,2) NOT NULL DEFAULT 10000.00,
  ADD COLUMN IF NOT EXISTS "rateLockAlertDaysBefore" INTEGER NOT NULL DEFAULT 3;

CREATE TABLE IF NOT EXISTS "ApprovalRequest" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "requestType" TEXT NOT NULL,
  "entityId" TEXT,
  "referenceLabel" TEXT NOT NULL,
  "requestedAmount" DECIMAL(14,2) NOT NULL,
  "bonusForfeited" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "reason" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "requestedByName" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "decidedById" TEXT,
  "decidedByName" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApprovalRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApprovalRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_status_createdAt_idx" ON "ApprovalRequest"("companyId", "status", "createdAt");
