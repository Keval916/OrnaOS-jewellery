ALTER TABLE "Company" ADD COLUMN "publicBookingToken" TEXT;
ALTER TABLE "Product" ADD COLUMN "inventoryCostInr" DECIMAL(14,2);
ALTER TABLE "SaleInvoice" ADD COLUMN "walletGramsUsed" DECIMAL(14,4) NOT NULL DEFAULT 0,
  ADD COLUMN "walletRatePerGram" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "walletMakingWaived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "JobCardStageLog" ADD COLUMN "karigarId" TEXT;

CREATE TABLE "GoldWalletEntry" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "branchId" TEXT,
  "sourceExchangeId" TEXT,
  "saleInvoiceId" TEXT,
  "entryType" TEXT NOT NULL,
  "fineGrams" DECIMAL(14,4) NOT NULL,
  "ratePerGram24k" DECIMAL(14,2) NOT NULL,
  "valueInr" DECIMAL(14,2) NOT NULL,
  "makingChargeWaived" BOOLEAN NOT NULL DEFAULT false,
  "note" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoldWalletEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GoldMeltBatch" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "batchCode" TEXT NOT NULL,
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoldMeltBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GoldLineageLink" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "sourceExchangeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "fineGrams" DECIMAL(14,4) NOT NULL,
  "certificateToken" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoldLineageLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TrayCountSession" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "trayCode" TEXT NOT NULL,
  "phase" TEXT NOT NULL,
  "expectedCount" INTEGER NOT NULL,
  "observedCount" INTEGER NOT NULL,
  "imageData" BYTEA,
  "modelVersion" TEXT,
  "confidence" DECIMAL(5,2),
  "mismatch" BOOLEAN NOT NULL,
  "reviewedAt" TIMESTAMP(3),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrayCountSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShowroomVisit" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "customerId" TEXT,
  "customerName" TEXT NOT NULL,
  "customerPhone" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "productIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "productSnapshot" JSONB NOT NULL,
  "lockedTotalInr" DECIMAL(14,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'BOOKED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShowroomVisit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FamilyGiftPlan" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "customerId" TEXT,
  "personName" TEXT NOT NULL,
  "relationship" TEXT NOT NULL,
  "occasion" TEXT NOT NULL,
  "occasionAt" TIMESTAMP(3) NOT NULL,
  "budgetInr" DECIMAL(14,2) NOT NULL,
  "preferences" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FamilyGiftPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "KarigarRouteAssignment" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "jobCardId" TEXT NOT NULL,
  "karigarId" TEXT NOT NULL,
  "stageKey" TEXT NOT NULL,
  "score" DECIMAL(7,3) NOT NULL,
  "reason" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KarigarRouteAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoneCertificate" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "labName" TEXT,
  "certificateNo" TEXT,
  "carat" DECIMAL(9,3),
  "colorGrade" TEXT,
  "clarityGrade" TEXT,
  "cutGrade" TEXT,
  "shape" TEXT,
  "rawOcrText" TEXT NOT NULL,
  "imageData" BYTEA,
  "ocrConfidence" DECIMAL(5,2),
  "verifiedBy" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoneCertificate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Company_publicBookingToken_key" ON "Company"("publicBookingToken");
CREATE UNIQUE INDEX "GoldWalletEntry_sourceExchangeId_key" ON "GoldWalletEntry"("sourceExchangeId");
CREATE INDEX "GoldWalletEntry_companyId_customerId_createdAt_idx" ON "GoldWalletEntry"("companyId", "customerId", "createdAt");
CREATE UNIQUE INDEX "GoldMeltBatch_companyId_batchCode_key" ON "GoldMeltBatch"("companyId", "batchCode");
CREATE INDEX "GoldMeltBatch_companyId_createdAt_idx" ON "GoldMeltBatch"("companyId", "createdAt");
CREATE UNIQUE INDEX "GoldLineageLink_certificateToken_key" ON "GoldLineageLink"("certificateToken");
CREATE INDEX "GoldLineageLink_companyId_sourceExchangeId_idx" ON "GoldLineageLink"("companyId", "sourceExchangeId");
CREATE INDEX "GoldLineageLink_companyId_productId_idx" ON "GoldLineageLink"("companyId", "productId");
CREATE INDEX "TrayCountSession_companyId_trayCode_createdAt_idx" ON "TrayCountSession"("companyId", "trayCode", "createdAt");
CREATE UNIQUE INDEX "ShowroomVisit_companyId_startsAt_key" ON "ShowroomVisit"("companyId", "startsAt");
CREATE INDEX "ShowroomVisit_companyId_startsAt_status_idx" ON "ShowroomVisit"("companyId", "startsAt", "status");
CREATE INDEX "ShowroomVisit_companyId_customerPhone_idx" ON "ShowroomVisit"("companyId", "customerPhone");
CREATE INDEX "FamilyGiftPlan_companyId_occasionAt_idx" ON "FamilyGiftPlan"("companyId", "occasionAt");
CREATE INDEX "KarigarRouteAssignment_companyId_stageKey_createdAt_idx" ON "KarigarRouteAssignment"("companyId", "stageKey", "createdAt");
CREATE INDEX "StoneCertificate_companyId_certificateNo_idx" ON "StoneCertificate"("companyId", "certificateNo");
CREATE INDEX "StoneCertificate_companyId_colorGrade_clarityGrade_cutGrade_idx" ON "StoneCertificate"("companyId", "colorGrade", "clarityGrade", "cutGrade");

ALTER TABLE "GoldWalletEntry" ADD CONSTRAINT "GoldWalletEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoldWalletEntry" ADD CONSTRAINT "GoldWalletEntry_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoldWalletEntry" ADD CONSTRAINT "GoldWalletEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GoldWalletEntry" ADD CONSTRAINT "GoldWalletEntry_sourceExchangeId_fkey" FOREIGN KEY ("sourceExchangeId") REFERENCES "OldGoldExchange"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoldWalletEntry" ADD CONSTRAINT "GoldWalletEntry_saleInvoiceId_fkey" FOREIGN KEY ("saleInvoiceId") REFERENCES "SaleInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoldMeltBatch" ADD CONSTRAINT "GoldMeltBatch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoldLineageLink" ADD CONSTRAINT "GoldLineageLink_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoldLineageLink" ADD CONSTRAINT "GoldLineageLink_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "GoldMeltBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoldLineageLink" ADD CONSTRAINT "GoldLineageLink_sourceExchangeId_fkey" FOREIGN KEY ("sourceExchangeId") REFERENCES "OldGoldExchange"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoldLineageLink" ADD CONSTRAINT "GoldLineageLink_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrayCountSession" ADD CONSTRAINT "TrayCountSession_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShowroomVisit" ADD CONSTRAINT "ShowroomVisit_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShowroomVisit" ADD CONSTRAINT "ShowroomVisit_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FamilyGiftPlan" ADD CONSTRAINT "FamilyGiftPlan_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FamilyGiftPlan" ADD CONSTRAINT "FamilyGiftPlan_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KarigarRouteAssignment" ADD CONSTRAINT "KarigarRouteAssignment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KarigarRouteAssignment" ADD CONSTRAINT "KarigarRouteAssignment_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KarigarRouteAssignment" ADD CONSTRAINT "KarigarRouteAssignment_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoneCertificate" ADD CONSTRAINT "StoneCertificate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoneCertificate" ADD CONSTRAINT "StoneCertificate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobCardStageLog" ADD CONSTRAINT "JobCardStageLog_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;
