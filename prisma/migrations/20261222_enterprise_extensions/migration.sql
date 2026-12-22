-- OrnaOS Enterprise Extensions (Idempotent Migration)
-- Features: E-Invoice & E-Way Bill, Salesperson Targets & Commission,
--           Loyalty Points & Birthdays, Vendor Outsourcing,
--           Multi-Branch Stock Transfers, RFID Tagging Registry

ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "birthDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "anniversaryDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "loyaltyPoints" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "EInvoiceRecord" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "saleInvoiceId" TEXT,
  "invoiceNo" TEXT NOT NULL,
  "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "buyerName" TEXT NOT NULL,
  "buyerGstin" TEXT,
  "hsnCode" TEXT NOT NULL DEFAULT '7113',
  "taxableValue" DECIMAL(14,2) NOT NULL,
  "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "totalValue" DECIMAL(14,2) NOT NULL,
  "irnNumber" TEXT,
  "ackNumber" TEXT,
  "ewayBillNo" TEXT,
  "transporterName" TEXT,
  "vehicleNo" TEXT,
  "distanceKm" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "payloadJson" JSONB,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EInvoiceRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EInvoiceRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "EInvoiceRecord_companyId_invoiceNo_key" ON "EInvoiceRecord"("companyId", "invoiceNo");
CREATE INDEX IF NOT EXISTS "EInvoiceRecord_companyId_status_invoiceDate_idx" ON "EInvoiceRecord"("companyId", "status", "invoiceDate");

CREATE TABLE IF NOT EXISTS "SalesTarget" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "userId" TEXT,
  "salespersonName" TEXT NOT NULL,
  "periodLabel" TEXT NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "targetAmountINR" DECIMAL(14,2) NOT NULL,
  "commissionPct" DECIMAL(6,3) NOT NULL DEFAULT 1.0,
  "flatPerInvoiceINR" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "bonusAmountINR" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "bonusMinAchievePct" DECIMAL(6,2) NOT NULL DEFAULT 100,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesTarget_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesTarget_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "SalesTarget_companyId_periodStart_periodEnd_idx" ON "SalesTarget"("companyId", "periodStart", "periodEnd");

CREATE TABLE IF NOT EXISTS "LoyaltyTransaction" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "direction" TEXT NOT NULL,
  "points" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "reference" TEXT,
  "reason" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LoyaltyTransaction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LoyaltyTransaction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE,
  CONSTRAINT "LoyaltyTransaction_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "LoyaltyTransaction_companyId_customerId_createdAt_idx" ON "LoyaltyTransaction"("companyId", "customerId", "createdAt");

CREATE TABLE IF NOT EXISTS "VendorOutsourceJob" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "challanNo" TEXT NOT NULL,
  "vendorName" TEXT NOT NULL,
  "vendorPhone" TEXT,
  "processType" TEXT NOT NULL,
  "itemDescription" TEXT NOT NULL,
  "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
  "weightSentG" DECIMAL(14,4) NOT NULL,
  "weightReceivedG" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "processLossG" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "ratePerG" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "flatChargeINR" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalChargeINR" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'SENT',
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorOutsourceJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorOutsourceJob_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VendorOutsourceJob_companyId_challanNo_key" ON "VendorOutsourceJob"("companyId", "challanNo");
CREATE INDEX IF NOT EXISTS "VendorOutsourceJob_companyId_status_dueAt_idx" ON "VendorOutsourceJob"("companyId", "status", "dueAt");

CREATE TABLE IF NOT EXISTS "Branch" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "city" TEXT,
  "phone" TEXT,
  "isMain" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Branch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Branch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Branch_companyId_code_key" ON "Branch"("companyId", "code");
CREATE INDEX IF NOT EXISTS "Branch_companyId_idx" ON "Branch"("companyId");

CREATE TABLE IF NOT EXISTS "StockTransfer" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "challanNo" TEXT NOT NULL,
  "fromBranchId" TEXT NOT NULL,
  "toBranchId" TEXT NOT NULL,
  "productCode" TEXT NOT NULL,
  "itemName" TEXT NOT NULL,
  "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
  "qty" INTEGER NOT NULL DEFAULT 1,
  "grossWeightG" DECIMAL(14,4) NOT NULL,
  "netWeightG" DECIMAL(14,4) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DISPATCHED',
  "dispatchedBy" TEXT NOT NULL,
  "receivedBy" TEXT,
  "dispatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receivedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockTransfer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE,
  CONSTRAINT "StockTransfer_fromBranchId_fkey" FOREIGN KEY ("fromBranchId") REFERENCES "Branch"("id"),
  CONSTRAINT "StockTransfer_toBranchId_fkey" FOREIGN KEY ("toBranchId") REFERENCES "Branch"("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "StockTransfer_companyId_challanNo_key" ON "StockTransfer"("companyId", "challanNo");
CREATE INDEX IF NOT EXISTS "StockTransfer_companyId_status_dispatchedAt_idx" ON "StockTransfer"("companyId", "status", "dispatchedAt");

CREATE TABLE IF NOT EXISTS "RfidTag" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "epcCode" TEXT NOT NULL,
  "productId" TEXT,
  "productCode" TEXT NOT NULL,
  "itemName" TEXT NOT NULL,
  "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
  "grossWeightG" DECIMAL(14,4) NOT NULL,
  "counterZone" TEXT NOT NULL DEFAULT 'Counter 1',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "lastScannedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RfidTag_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RfidTag_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "RfidTag_companyId_epcCode_key" ON "RfidTag"("companyId", "epcCode");
CREATE INDEX IF NOT EXISTS "RfidTag_companyId_status_counterZone_idx" ON "RfidTag"("companyId", "status", "counterZone");
