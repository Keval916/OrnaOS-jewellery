-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'MANAGER', 'SUPERVISOR', 'SALESPERSON', 'KARIGAR', 'ACCOUNTANT');

-- CreateEnum
CREATE TYPE "LanguageCode" AS ENUM ('en', 'gu', 'hi');

-- CreateEnum
CREATE TYPE "MetalType" AS ENUM ('GOLD', 'SILVER', 'PLATINUM');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('IN_STOCK', 'RESERVED', 'SOLD', 'IN_REPAIR', 'DISPATCHED');

-- CreateEnum
CREATE TYPE "MakingChargeType" AS ENUM ('PER_GRAM', 'FIXED', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "HardwareConnectionType" AS ENUM ('RS232_SERIAL', 'USB_SERIAL', 'USB_HID', 'BLUETOOTH', 'TCP_IP', 'SIMULATED_DEV');

-- CreateEnum
CREATE TYPE "MeasurementSource" AS ENUM ('HARDWARE_SCALE', 'MANUAL_ENTRY', 'SIMULATED_DEMO');

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT DEFAULT 'Fine Jewellery & Craftsmanship',
    "gstNumber" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "logoPath" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#4F46E5',
    "accentColor" TEXT NOT NULL DEFAULT '#C9A35C',
    "enableShowroom" BOOLEAN NOT NULL DEFAULT true,
    "enableManufacturing" BOOLEAN NOT NULL DEFAULT true,
    "aiEnabled" BOOLEAN NOT NULL DEFAULT true,
    "varianceTolerancePct" DECIMAL(8,4) NOT NULL DEFAULT 1.5000,
    "defaultGstPct" DECIMAL(8,4) NOT NULL DEFAULT 3.0000,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'SALESPERSON',
    "preferredLanguage" "LanguageCode" NOT NULL DEFAULT 'en',
    "canUseShowroom" BOOLEAN NOT NULL DEFAULT true,
    "canUseManufacturing" BOOLEAN NOT NULL DEFAULT true,
    "canUseCadDesign" BOOLEAN NOT NULL DEFAULT false,
    "canApproveSensitive" BOOLEAN NOT NULL DEFAULT false,
    "allowedTabs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalRate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "metalType" "MetalType" NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "ratePerGram" DECIMAL(14,2) NOT NULL,
    "recordedBy" TEXT NOT NULL,
    "notes" TEXT,
    "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalLedgerEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "accountScope" TEXT NOT NULL,
    "karigarId" TEXT,
    "metalType" "MetalType" NOT NULL DEFAULT 'GOLD',
    "direction" "LedgerDirection" NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "fineWeightG" DECIMAL(14,4) NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reversalOfId" TEXT,
    "idempotencyKey" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialLedgerEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paymentMode" TEXT,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reversalOfId" TEXT,
    "idempotencyKey" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "barcodeValue" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "metalType" "MetalType" NOT NULL DEFAULT 'GOLD',
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "stoneWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "netWeightG" DECIMAL(14,4) NOT NULL,
    "makingChargeType" "MakingChargeType" NOT NULL DEFAULT 'PER_GRAM',
    "makingChargeVal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "stoneCharges" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "wastagePct" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "huidCode" TEXT,
    "locationTray" TEXT,
    "stockQty" INTEGER NOT NULL DEFAULT 1,
    "reorderLevel" INTEGER NOT NULL DEFAULT 1,
    "status" "ProductStatus" NOT NULL DEFAULT 'IN_STOCK',
    "description" TEXT,
    "aiTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "aiDesignStyle" TEXT,
    "sourceJobCardId" TEXT,
    "lastSoldAt" TIMESTAMP(3),
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "aiCaption" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "movementType" TEXT NOT NULL,
    "qtyDelta" INTEGER NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "notes" TEXT,
    "idempotencyKey" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "gstNumber" TEXT,
    "panNumber" TEXT,
    "notes" TEXT,
    "balanceDue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "gstNumber" TEXT,
    "address" TEXT,
    "city" TEXT,
    "balancePayable" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "metalPayableG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleInvoice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "customerId" TEXT,
    "createdById" TEXT NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "oldGoldCredit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(14,2) NOT NULL,
    "paidAmount" DECIMAL(14,2) NOT NULL,
    "balanceDue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentMode" TEXT NOT NULL,
    "paymentSplit" JSONB,
    "notes" TEXT,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "soldAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleItem" (
    "id" TEXT NOT NULL,
    "saleInvoiceId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productCode" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "netWeightG" DECIMAL(14,4) NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "ratePerGram" DECIMAL(14,2) NOT NULL,
    "metalValue" DECIMAL(14,2) NOT NULL,
    "makingCharge" DECIMAL(14,2) NOT NULL,
    "stoneCharge" DECIMAL(14,2) NOT NULL,
    "lineTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesReturn" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "returnNo" TEXT NOT NULL,
    "saleInvoiceId" TEXT NOT NULL,
    "productId" TEXT,
    "reason" TEXT NOT NULL,
    "refundAmount" DECIMAL(14,2) NOT NULL,
    "refundMode" TEXT NOT NULL,
    "restocked" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "returnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OldGoldExchange" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "exchangeNo" TEXT NOT NULL,
    "customerId" TEXT,
    "saleInvoiceId" TEXT,
    "itemDescription" TEXT NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "meltedPurityPct" DECIMAL(7,4) NOT NULL,
    "deductionPct" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "fineWeightG" DECIMAL(14,4) NOT NULL,
    "ratePerGram24k" DECIMAL(14,2) NOT NULL,
    "creditValue" DECIMAL(14,2) NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OldGoldExchange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "purchaseNo" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierBillNo" TEXT,
    "billDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "gstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sourceDocId" TEXT,
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseItem" (
    "id" TEXT NOT NULL,
    "purchaseEntryId" TEXT NOT NULL,
    "productId" TEXT,
    "itemName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "netWeightG" DECIMAL(14,4) NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "ratePerGram" DECIMAL(14,2) NOT NULL,
    "makingCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "PurchaseItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerOrder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'RETAIL',
    "customerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "targetWeightG" DECIMAL(14,4) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "estimatedPrice" DECIMAL(14,2) NOT NULL,
    "advancePaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "notes" TEXT,
    "linkedProdOrderId" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairOrder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "repairNo" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "itemDescription" TEXT NOT NULL,
    "issueNotes" TEXT NOT NULL,
    "receivedWeightG" DECIMAL(14,4) NOT NULL,
    "returnedWeightG" DECIMAL(14,4),
    "estimatedCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "finalCharge" DECIMAL(14,2),
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "partyType" TEXT NOT NULL,
    "customerId" TEXT,
    "supplierId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "referenceNote" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "PaymentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawMaterial" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "materialType" TEXT NOT NULL,
    "metalType" "MetalType",
    "purityLabel" TEXT,
    "purityPct" DECIMAL(7,4),
    "unit" TEXT NOT NULL DEFAULT 'GRAM',
    "stockQty" DECIMAL(14,4) NOT NULL,
    "reorderLevel" DECIMAL(14,4) NOT NULL DEFAULT 10,
    "avgCostPerUnit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignItem" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "designCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "style" TEXT,
    "targetWeightG" DECIMAL(14,4) NOT NULL,
    "purityLabel" TEXT NOT NULL DEFAULT '22K (916)',
    "estimatedHours" DECIMAL(8,2) NOT NULL DEFAULT 8,
    "imagePath" TEXT,
    "isAiConcept" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesignItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Karigar" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "karigarType" TEXT NOT NULL DEFAULT 'Making',
    "specialty" TEXT NOT NULL,
    "aadhaarNumber" TEXT,
    "panNumber" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "emergencyContact" TEXT,
    "bankAccount" TEXT,
    "notes" TEXT,
    "wastageAllowancePct" DECIMAL(7,4) NOT NULL DEFAULT 1.5000,
    "maxConcurrentJobs" INTEGER NOT NULL DEFAULT 5,
    "goldBalanceFineG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Karigar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionStageConfig" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "stageKey" TEXT NOT NULL,
    "stageName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProductionStageConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionOrder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "orderSource" TEXT NOT NULL DEFAULT 'STOCK',
    "customerOrderId" TEXT,
    "designId" TEXT,
    "category" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "targetPieceWtG" DECIMAL(14,4) NOT NULL,
    "totalGoldReqG" DECIMAL(14,4) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "planningNotes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobCard" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobCardNo" TEXT NOT NULL,
    "barcodeValue" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "karigarId" TEXT,
    "assignedById" TEXT NOT NULL,
    "batchQty" INTEGER NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "currentStage" TEXT NOT NULL DEFAULT 'CASTING',
    "issuedGoldG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "issuedFineGoldG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "returnedProductG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "recoveredScrapG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "remainingGoldG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "varianceFineG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "makingCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "stoneCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "finishedProductId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobCardStageLog" (
    "id" TEXT NOT NULL,
    "jobCardId" TEXT NOT NULL,
    "fromStage" TEXT,
    "toStage" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "incomingWtG" DECIMAL(14,4) NOT NULL,
    "outgoingWtG" DECIMAL(14,4) NOT NULL,
    "scrapWtG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobCardStageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialMovement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobCardId" TEXT NOT NULL,
    "karigarId" TEXT,
    "movementType" TEXT NOT NULL,
    "materialName" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "fineWeightG" DECIMAL(14,4) NOT NULL,
    "idempotencyKey" TEXT,
    "recordedBy" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapRecovery" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jobCardId" TEXT NOT NULL,
    "karigarId" TEXT,
    "scrapType" TEXT NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "fineWeightG" DECIMAL(14,4) NOT NULL,
    "recordedBy" TEXT NOT NULL,
    "recoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScrapRecovery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DispatchRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "dispatchNo" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "dispatchType" TEXT NOT NULL,
    "referenceOrderNo" TEXT,
    "totalPieces" INTEGER NOT NULL,
    "totalNetWeightG" DECIMAL(14,4) NOT NULL,
    "courierOrHandover" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISPATCHED',
    "dispatchedBy" TEXT NOT NULL,
    "dispatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "DispatchRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiRecommendation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "actionUrl" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "alertType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'WARNING',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "actionUrl" TEXT,
    "dedupeKey" TEXT,
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "AlertRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingConfirmation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "confidence" DECIMAL(5,2),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedBy" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "PendingConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationSetting" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "cronHint" TEXT NOT NULL DEFAULT 'Every 15 min',
    "lastRunAt" TIMESTAMP(3),

    CONSTRAINT "AutomationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "ruleKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "itemsCount" INTEGER NOT NULL DEFAULT 0,
    "dedupeKey" TEXT,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScannedDocument" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "ocrText" TEXT,
    "extractedJson" JSONB,
    "confidence" DECIMAL(5,2),
    "status" TEXT NOT NULL DEFAULT 'EXTRACTED',
    "uploadedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScannedDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackupRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackupRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginThrottle" (
    "emailKey" TEXT NOT NULL,
    "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("emailKey")
);

-- CreateTable
CREATE TABLE "LicenseRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "signature" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LicenseRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceProtocolProfile" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "modelFamily" TEXT NOT NULL,
    "baudRate" INTEGER NOT NULL DEFAULT 9600,
    "dataBits" INTEGER NOT NULL DEFAULT 8,
    "stopBits" INTEGER NOT NULL DEFAULT 1,
    "parity" TEXT NOT NULL DEFAULT 'none',
    "flowControl" TEXT NOT NULL DEFAULT 'none',
    "lineTerminator" TEXT NOT NULL DEFAULT '\r\n',
    "regexPattern" TEXT NOT NULL,
    "stableToken" TEXT DEFAULT 'ST',
    "unstableToken" TEXT DEFAULT 'US',
    "overloadToken" TEXT DEFAULT 'OL',
    "defaultUnit" TEXT NOT NULL DEFAULT 'g',
    "resolutionG" DECIMAL(8,4) NOT NULL DEFAULT 0.0010,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceProtocolProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeighingStation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "moduleScope" TEXT NOT NULL DEFAULT 'COMBINED',
    "branchName" TEXT NOT NULL DEFAULT 'Main Branch',
    "department" TEXT NOT NULL DEFAULT 'Counter 1',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeighingStation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HardwareDevice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "stationId" TEXT,
    "protocolProfileId" TEXT,
    "name" TEXT NOT NULL,
    "deviceKind" TEXT NOT NULL DEFAULT 'WEIGHING_SCALE',
    "manufacturer" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "connectionType" "HardwareConnectionType" NOT NULL DEFAULT 'SIMULATED_DEV',
    "portPath" TEXT,
    "baudRate" INTEGER NOT NULL DEFAULT 9600,
    "dataBits" INTEGER NOT NULL DEFAULT 8,
    "stopBits" INTEGER NOT NULL DEFAULT 1,
    "parity" TEXT NOT NULL DEFAULT 'none',
    "flowControl" TEXT NOT NULL DEFAULT 'none',
    "supportedUnits" TEXT NOT NULL DEFAULT 'g,mg,ct,tola',
    "defaultUnit" TEXT NOT NULL DEFAULT 'g',
    "resolutionG" DECIMAL(8,4) NOT NULL DEFAULT 0.0010,
    "toleranceG" DECIMAL(8,4) NOT NULL DEFAULT 0.0100,
    "maxCapacityG" DECIMAL(12,4) NOT NULL DEFAULT 600.0000,
    "stabilitySampleCount" INTEGER NOT NULL DEFAULT 3,
    "autoReconnect" BOOLEAN NOT NULL DEFAULT true,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "lastStatus" TEXT NOT NULL DEFAULT 'DISCONNECTED',
    "lastRawResponse" TEXT,
    "lastConnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HardwareDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeightMeasurement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT,
    "stationId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "source" "MeasurementSource" NOT NULL DEFAULT 'MANUAL_ENTRY',
    "moduleScope" TEXT NOT NULL,
    "workflowType" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "tareWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "netWeightG" DECIMAL(14,4) NOT NULL,
    "originalUnit" TEXT NOT NULL DEFAULT 'g',
    "originalValue" DECIMAL(14,4) NOT NULL,
    "isStable" BOOLEAN NOT NULL DEFAULT true,
    "isOverload" BOOLEAN NOT NULL DEFAULT false,
    "rawResponse" TEXT,
    "operatorId" TEXT NOT NULL,
    "operatorName" TEXT NOT NULL,
    "notes" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeightMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalibrationRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "referenceWeightG" DECIMAL(12,4) NOT NULL,
    "measuredWeightG" DECIMAL(12,4) NOT NULL,
    "deviationG" DECIMAL(12,4) NOT NULL,
    "result" TEXT NOT NULL,
    "certificateNo" TEXT,
    "verifiedBy" TEXT NOT NULL,
    "nextDueAt" TIMESTAMP(3),
    "notes" TEXT,
    "calibratedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CalibrationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeightOverride" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "measurementId" TEXT NOT NULL,
    "originalWeightG" DECIMAL(14,4) NOT NULL,
    "overrideWeightG" DECIMAL(14,4) NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeightOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JewelleryTag" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "measurementId" TEXT,
    "productId" TEXT,
    "tagCode" TEXT NOT NULL,
    "barcodeValue" TEXT NOT NULL,
    "qrPayload" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "purityLabel" TEXT NOT NULL,
    "purityPct" DECIMAL(7,4) NOT NULL,
    "grossWeightG" DECIMAL(14,4) NOT NULL,
    "stoneWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "netMetalWeightG" DECIMAL(14,4) NOT NULL,
    "fineGoldEqG" DECIMAL(14,4) NOT NULL,
    "huid" TEXT,
    "makingChargeText" TEXT,
    "estimatedValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "source" "MeasurementSource" NOT NULL DEFAULT 'MANUAL_ENTRY',
    "reprintCount" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JewelleryTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintJob" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "printerName" TEXT NOT NULL DEFAULT 'Browser / PDF Preview',
    "templateFormat" TEXT NOT NULL DEFAULT 'ZPL',
    "payloadText" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "isReprint" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "requestedBy" TEXT NOT NULL,
    "printedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurityTestResult" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "testMethod" TEXT NOT NULL DEFAULT 'XRF_SURFACE',
    "instrumentId" TEXT NOT NULL,
    "measuredPurityPct" DECIMAL(7,4) NOT NULL,
    "reportedKarat" TEXT,
    "surfaceLimitation" TEXT NOT NULL DEFAULT 'Surface composition reading only ΓÇö does not prove whole-item core purity without authorized verification.',
    "rawReading" TEXT,
    "operatorName" TEXT NOT NULL,
    "verifiedBy" TEXT,
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "testedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurityTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "deviceId" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeviceAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Company_installationId_key" ON "Company"("installationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_companyId_idx" ON "User"("companyId");

-- CreateIndex
CREATE INDEX "AuditLog_companyId_createdAt_idx" ON "AuditLog"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "MetalRate_companyId_metalType_purityLabel_effectiveAt_idx" ON "MetalRate"("companyId", "metalType", "purityLabel", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "MetalLedgerEntry_idempotencyKey_key" ON "MetalLedgerEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MetalLedgerEntry_companyId_accountScope_createdAt_idx" ON "MetalLedgerEntry"("companyId", "accountScope", "createdAt");

-- CreateIndex
CREATE INDEX "MetalLedgerEntry_karigarId_createdAt_idx" ON "MetalLedgerEntry"("karigarId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialLedgerEntry_idempotencyKey_key" ON "FinancialLedgerEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "FinancialLedgerEntry_companyId_accountName_createdAt_idx" ON "FinancialLedgerEntry"("companyId", "accountName", "createdAt");

-- CreateIndex
CREATE INDEX "Product_companyId_category_status_idx" ON "Product"("companyId", "category", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Product_companyId_code_key" ON "Product"("companyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Product_companyId_barcodeValue_key" ON "Product"("companyId", "barcodeValue");

-- CreateIndex
CREATE INDEX "ProductImage_productId_idx" ON "ProductImage"("productId");

-- CreateIndex
CREATE INDEX "ProductImage_fileHash_idx" ON "ProductImage"("fileHash");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryMovement_idempotencyKey_key" ON "InventoryMovement"("idempotencyKey");

-- CreateIndex
CREATE INDEX "InventoryMovement_productId_createdAt_idx" ON "InventoryMovement"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_companyId_phone_idx" ON "Customer"("companyId", "phone");

-- CreateIndex
CREATE INDEX "Supplier_companyId_name_idx" ON "Supplier"("companyId", "name");

-- CreateIndex
CREATE INDEX "SaleInvoice_companyId_soldAt_idx" ON "SaleInvoice"("companyId", "soldAt");

-- CreateIndex
CREATE UNIQUE INDEX "SaleInvoice_companyId_invoiceNo_key" ON "SaleInvoice"("companyId", "invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "SalesReturn_companyId_returnNo_key" ON "SalesReturn"("companyId", "returnNo");

-- CreateIndex
CREATE UNIQUE INDEX "OldGoldExchange_companyId_exchangeNo_key" ON "OldGoldExchange"("companyId", "exchangeNo");

-- CreateIndex
CREATE INDEX "PurchaseEntry_companyId_billDate_idx" ON "PurchaseEntry"("companyId", "billDate");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseEntry_companyId_purchaseNo_key" ON "PurchaseEntry"("companyId", "purchaseNo");

-- CreateIndex
CREATE INDEX "CustomerOrder_companyId_status_dueDate_idx" ON "CustomerOrder"("companyId", "status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerOrder_companyId_orderNo_key" ON "CustomerOrder"("companyId", "orderNo");

-- CreateIndex
CREATE UNIQUE INDEX "RepairOrder_companyId_repairNo_key" ON "RepairOrder"("companyId", "repairNo");

-- CreateIndex
CREATE INDEX "PaymentRecord_companyId_paidAt_idx" ON "PaymentRecord"("companyId", "paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentRecord_companyId_receiptNo_key" ON "PaymentRecord"("companyId", "receiptNo");

-- CreateIndex
CREATE INDEX "RawMaterial_companyId_materialType_idx" ON "RawMaterial"("companyId", "materialType");

-- CreateIndex
CREATE UNIQUE INDEX "RawMaterial_companyId_code_key" ON "RawMaterial"("companyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "DesignItem_companyId_designCode_key" ON "DesignItem"("companyId", "designCode");

-- CreateIndex
CREATE INDEX "Karigar_companyId_isActive_idx" ON "Karigar"("companyId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Karigar_companyId_code_key" ON "Karigar"("companyId", "code");

-- CreateIndex
CREATE INDEX "ProductionStageConfig_companyId_sortOrder_idx" ON "ProductionStageConfig"("companyId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionStageConfig_companyId_stageKey_key" ON "ProductionStageConfig"("companyId", "stageKey");

-- CreateIndex
CREATE INDEX "ProductionOrder_companyId_status_dueDate_idx" ON "ProductionOrder"("companyId", "status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionOrder_companyId_orderNo_key" ON "ProductionOrder"("companyId", "orderNo");

-- CreateIndex
CREATE INDEX "JobCard_companyId_currentStage_dueDate_idx" ON "JobCard"("companyId", "currentStage", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "JobCard_companyId_jobCardNo_key" ON "JobCard"("companyId", "jobCardNo");

-- CreateIndex
CREATE UNIQUE INDEX "JobCard_companyId_barcodeValue_key" ON "JobCard"("companyId", "barcodeValue");

-- CreateIndex
CREATE INDEX "JobCardStageLog_jobCardId_completedAt_idx" ON "JobCardStageLog"("jobCardId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialMovement_idempotencyKey_key" ON "MaterialMovement"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MaterialMovement_companyId_jobCardId_createdAt_idx" ON "MaterialMovement"("companyId", "jobCardId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DispatchRecord_companyId_dispatchNo_key" ON "DispatchRecord"("companyId", "dispatchNo");

-- CreateIndex
CREATE INDEX "AiRecommendation_companyId_status_createdAt_idx" ON "AiRecommendation"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AlertRecord_companyId_isResolved_createdAt_idx" ON "AlertRecord"("companyId", "isResolved", "createdAt");

-- CreateIndex
CREATE INDEX "AlertRecord_dedupeKey_idx" ON "AlertRecord"("dedupeKey");

-- CreateIndex
CREATE INDEX "PendingConfirmation_companyId_status_createdAt_idx" ON "PendingConfirmation"("companyId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationSetting_companyId_ruleKey_key" ON "AutomationSetting"("companyId", "ruleKey");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationLog_dedupeKey_key" ON "AutomationLog"("dedupeKey");

-- CreateIndex
CREATE INDEX "AutomationLog_companyId_executedAt_idx" ON "AutomationLog"("companyId", "executedAt");

-- CreateIndex
CREATE INDEX "ScannedDocument_companyId_fileHash_idx" ON "ScannedDocument"("companyId", "fileHash");

-- CreateIndex
CREATE INDEX "BackupRecord_companyId_createdAt_idx" ON "BackupRecord"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "LoginThrottle_lockedUntil_idx" ON "LoginThrottle"("lockedUntil");

-- CreateIndex
CREATE INDEX "LoginThrottle_lastAttemptAt_idx" ON "LoginThrottle"("lastAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "LicenseRecord_companyId_key" ON "LicenseRecord"("companyId");

-- CreateIndex
CREATE INDEX "LicenseRecord_keyId_importedAt_idx" ON "LicenseRecord"("keyId", "importedAt");

-- CreateIndex
CREATE INDEX "DeviceProtocolProfile_companyId_idx" ON "DeviceProtocolProfile"("companyId");

-- CreateIndex
CREATE INDEX "WeighingStation_companyId_idx" ON "WeighingStation"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "WeighingStation_companyId_code_key" ON "WeighingStation"("companyId", "code");

-- CreateIndex
CREATE INDEX "HardwareDevice_companyId_deviceKind_idx" ON "HardwareDevice"("companyId", "deviceKind");

-- CreateIndex
CREATE INDEX "WeightMeasurement_companyId_measuredAt_idx" ON "WeightMeasurement"("companyId", "measuredAt");

-- CreateIndex
CREATE INDEX "WeightMeasurement_referenceType_referenceId_idx" ON "WeightMeasurement"("referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "WeightMeasurement_companyId_idempotencyKey_key" ON "WeightMeasurement"("companyId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "CalibrationRecord_companyId_deviceId_calibratedAt_idx" ON "CalibrationRecord"("companyId", "deviceId", "calibratedAt");

-- CreateIndex
CREATE INDEX "WeightOverride_companyId_measurementId_idx" ON "WeightOverride"("companyId", "measurementId");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryTag_measurementId_key" ON "JewelleryTag"("measurementId");

-- CreateIndex
CREATE INDEX "JewelleryTag_companyId_createdAt_idx" ON "JewelleryTag"("companyId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryTag_companyId_tagCode_key" ON "JewelleryTag"("companyId", "tagCode");

-- CreateIndex
CREATE INDEX "PrintJob_companyId_status_createdAt_idx" ON "PrintJob"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "PurityTestResult_companyId_testedAt_idx" ON "PurityTestResult"("companyId", "testedAt");

-- CreateIndex
CREATE INDEX "DeviceAuditLog_companyId_createdAt_idx" ON "DeviceAuditLog"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalRate" ADD CONSTRAINT "MetalRate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalLedgerEntry" ADD CONSTRAINT "MetalLedgerEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalLedgerEntry" ADD CONSTRAINT "MetalLedgerEntry_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialLedgerEntry" ADD CONSTRAINT "FinancialLedgerEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoice" ADD CONSTRAINT "SaleInvoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoice" ADD CONSTRAINT "SaleInvoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleInvoice" ADD CONSTRAINT "SaleInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleInvoiceId_fkey" FOREIGN KEY ("saleInvoiceId") REFERENCES "SaleInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesReturn" ADD CONSTRAINT "SalesReturn_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesReturn" ADD CONSTRAINT "SalesReturn_saleInvoiceId_fkey" FOREIGN KEY ("saleInvoiceId") REFERENCES "SaleInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OldGoldExchange" ADD CONSTRAINT "OldGoldExchange_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OldGoldExchange" ADD CONSTRAINT "OldGoldExchange_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OldGoldExchange" ADD CONSTRAINT "OldGoldExchange_saleInvoiceId_fkey" FOREIGN KEY ("saleInvoiceId") REFERENCES "SaleInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseEntry" ADD CONSTRAINT "PurchaseEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseEntry" ADD CONSTRAINT "PurchaseEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseEntryId_fkey" FOREIGN KEY ("purchaseEntryId") REFERENCES "PurchaseEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerOrder" ADD CONSTRAINT "CustomerOrder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerOrder" ADD CONSTRAINT "CustomerOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairOrder" ADD CONSTRAINT "RepairOrder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairOrder" ADD CONSTRAINT "RepairOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RawMaterial" ADD CONSTRAINT "RawMaterial_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignItem" ADD CONSTRAINT "DesignItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Karigar" ADD CONSTRAINT "Karigar_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionStageConfig" ADD CONSTRAINT "ProductionStageConfig_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionOrder" ADD CONSTRAINT "ProductionOrder_designId_fkey" FOREIGN KEY ("designId") REFERENCES "DesignItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "ProductionOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCardStageLog" ADD CONSTRAINT "JobCardStageLog_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCardStageLog" ADD CONSTRAINT "JobCardStageLog_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialMovement" ADD CONSTRAINT "MaterialMovement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialMovement" ADD CONSTRAINT "MaterialMovement_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialMovement" ADD CONSTRAINT "MaterialMovement_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapRecovery" ADD CONSTRAINT "ScrapRecovery_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapRecovery" ADD CONSTRAINT "ScrapRecovery_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapRecovery" ADD CONSTRAINT "ScrapRecovery_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispatchRecord" ADD CONSTRAINT "DispatchRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiRecommendation" ADD CONSTRAINT "AiRecommendation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertRecord" ADD CONSTRAINT "AlertRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingConfirmation" ADD CONSTRAINT "PendingConfirmation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationSetting" ADD CONSTRAINT "AutomationSetting_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationLog" ADD CONSTRAINT "AutomationLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScannedDocument" ADD CONSTRAINT "ScannedDocument_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupRecord" ADD CONSTRAINT "BackupRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicenseRecord" ADD CONSTRAINT "LicenseRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceProtocolProfile" ADD CONSTRAINT "DeviceProtocolProfile_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeighingStation" ADD CONSTRAINT "WeighingStation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HardwareDevice" ADD CONSTRAINT "HardwareDevice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HardwareDevice" ADD CONSTRAINT "HardwareDevice_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "WeighingStation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HardwareDevice" ADD CONSTRAINT "HardwareDevice_protocolProfileId_fkey" FOREIGN KEY ("protocolProfileId") REFERENCES "DeviceProtocolProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightMeasurement" ADD CONSTRAINT "WeightMeasurement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightMeasurement" ADD CONSTRAINT "WeightMeasurement_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "HardwareDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightMeasurement" ADD CONSTRAINT "WeightMeasurement_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "WeighingStation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalibrationRecord" ADD CONSTRAINT "CalibrationRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalibrationRecord" ADD CONSTRAINT "CalibrationRecord_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "HardwareDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightOverride" ADD CONSTRAINT "WeightOverride_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeightOverride" ADD CONSTRAINT "WeightOverride_measurementId_fkey" FOREIGN KEY ("measurementId") REFERENCES "WeightMeasurement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryTag" ADD CONSTRAINT "JewelleryTag_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryTag" ADD CONSTRAINT "JewelleryTag_measurementId_fkey" FOREIGN KEY ("measurementId") REFERENCES "WeightMeasurement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "JewelleryTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurityTestResult" ADD CONSTRAINT "PurityTestResult_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurityTestResult" ADD CONSTRAINT "PurityTestResult_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "HardwareDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceAuditLog" ADD CONSTRAINT "DeviceAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeviceAuditLog" ADD CONSTRAINT "DeviceAuditLog_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "HardwareDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

