CREATE TYPE "StoneStatus" AS ENUM (
  'AVAILABLE',
  'ON_MEMO',
  'WITH_KARIGAR',
  'SET',
  'RETURNED',
  'SOLD',
  'LOST',
  'RETURNED_TO_SUPPLIER'
);

CREATE TYPE "StoneMovementType" AS ENUM (
  'PURCHASE_RECEIPT',
  'MEMO_RECEIPT',
  'CUSTOMER_RECEIPT',
  'OPENING_BALANCE',
  'JOB_ISSUE',
  'JOB_RETURN',
  'STONE_SET',
  'MEMO_OUT',
  'MEMO_RETURN',
  'SALE',
  'LOSS',
  'SUPPLIER_RETURN',
  'BRANCH_TRANSFER'
);

CREATE TABLE "Stone" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "stoneNo" TEXT NOT NULL,
  "stoneType" TEXT NOT NULL DEFAULT 'DIAMOND',
  "certificateNo" TEXT,
  "carat" DECIMAL(12,4) NOT NULL,
  "shape" TEXT,
  "colorGrade" TEXT,
  "clarityGrade" TEXT,
  "cutGrade" TEXT,
  "labName" TEXT,
  "lotNo" TEXT,
  "sourceType" TEXT NOT NULL DEFAULT 'PURCHASE',
  "ownershipType" TEXT NOT NULL DEFAULT 'BUSINESS',
  "customerId" TEXT,
  "supplierId" TEXT,
  "branchId" TEXT,
  "currentJobCardId" TEXT,
  "costInr" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currentStatus" "StoneStatus" NOT NULL DEFAULT 'AVAILABLE',
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Stone_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoneMovement" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "stoneId" TEXT NOT NULL,
  "movementType" "StoneMovementType" NOT NULL,
  "fromStatus" "StoneStatus",
  "toStatus" "StoneStatus" NOT NULL,
  "fromBranchId" TEXT,
  "toBranchId" TEXT,
  "supplierId" TEXT,
  "customerId" TEXT,
  "jobCardId" TEXT,
  "costInr" DECIMAL(14,2),
  "reference" TEXT,
  "notes" TEXT,
  "recordedById" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoneMovement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Stone_companyId_stoneNo_key" ON "Stone"("companyId", "stoneNo");
CREATE INDEX "Stone_companyId_currentStatus_stoneNo_idx" ON "Stone"("companyId", "currentStatus", "stoneNo");
CREATE INDEX "Stone_companyId_certificateNo_idx" ON "Stone"("companyId", "certificateNo");
CREATE INDEX "Stone_companyId_shape_carat_idx" ON "Stone"("companyId", "shape", "carat");
CREATE INDEX "Stone_companyId_currentJobCardId_idx" ON "Stone"("companyId", "currentJobCardId");

CREATE UNIQUE INDEX "StoneMovement_idempotencyKey_key" ON "StoneMovement"("idempotencyKey");
CREATE INDEX "StoneMovement_companyId_createdAt_idx" ON "StoneMovement"("companyId", "createdAt");
CREATE INDEX "StoneMovement_companyId_stoneId_createdAt_idx" ON "StoneMovement"("companyId", "stoneId", "createdAt");
CREATE INDEX "StoneMovement_companyId_movementType_createdAt_idx" ON "StoneMovement"("companyId", "movementType", "createdAt");
CREATE INDEX "StoneMovement_companyId_jobCardId_createdAt_idx" ON "StoneMovement"("companyId", "jobCardId", "createdAt");

ALTER TABLE "Stone" ADD CONSTRAINT "Stone_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Stone" ADD CONSTRAINT "Stone_supplierId_fkey"
  FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Stone" ADD CONSTRAINT "Stone_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Stone" ADD CONSTRAINT "Stone_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Stone" ADD CONSTRAINT "Stone_currentJobCardId_fkey"
  FOREIGN KEY ("currentJobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_stoneId_fkey"
  FOREIGN KEY ("stoneId") REFERENCES "Stone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_fromBranchId_fkey"
  FOREIGN KEY ("fromBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_toBranchId_fkey"
  FOREIGN KEY ("toBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_supplierId_fkey"
  FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_jobCardId_fkey"
  FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoneMovement" ADD CONSTRAINT "StoneMovement_recordedById_fkey"
  FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;