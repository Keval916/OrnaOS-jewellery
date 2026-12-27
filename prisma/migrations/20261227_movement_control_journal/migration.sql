-- CreateEnum
CREATE TYPE "TrackedEntityKind" AS ENUM ('PIECE', 'COMPONENT', 'STONE', 'METAL_LOT', 'FINDING', 'TOOL', 'CUSTOMER_PART', 'RECOVERY_LOT');

-- CreateEnum
CREATE TYPE "IdentityGranularity" AS ENUM ('SERIALISED', 'LOT', 'COUNT_ONLY_LEGACY');

-- CreateEnum
CREATE TYPE "OwnershipKind" AS ENUM ('COMPANY', 'CUSTOMER', 'SUPPLIER_MEMO', 'CONSIGNMENT');

-- CreateEnum
CREATE TYPE "ReservationState" AS ENUM ('FREE', 'RESERVED');

-- CreateEnum
CREATE TYPE "QualityHoldState" AS ENUM ('CLEAR', 'HOLD', 'QUARANTINE');

-- CreateEnum
CREATE TYPE "CommercialState" AS ENUM ('AVAILABLE', 'TRY_ON', 'ON_APPROVAL', 'IN_TRANSIT', 'IN_PRODUCTION', 'IN_REPAIR', 'DELIVERED', 'CONSUMED', 'MISSING_REVIEW');

-- CreateEnum
CREATE TYPE "PaymentState" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "ContainerKind" AS ENUM ('VAULT', 'COUNTER', 'TRAY', 'BOX', 'PACKET', 'BAG', 'CASTING_TREE', 'RECOVERY_BIN', 'RACK', 'WORKBENCH', 'VEHICLE', 'COURIER', 'EXTERNAL_PARTY');

-- CreateEnum
CREATE TYPE "MovementLineStatus" AS ENUM ('CONFIRMED', 'OPEN_TRANSIT', 'RECEIVED', 'REJECTED', 'DISPUTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "TransformationRole" AS ENUM ('NONE', 'INPUT', 'OUTPUT', 'RECOVERABLE_RETURN', 'SAMPLE', 'APPROVED_LOSS', 'WIP', 'UNRESOLVED');

-- CreateEnum
CREATE TYPE "ObligationStatus" AS ENUM ('OPEN', 'PARTIALLY_RESOLVED', 'RESOLVED', 'DISPUTED', 'CARRIED_FORWARD');

-- CreateTable
CREATE TABLE "MovementContainer" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "containerKind" "ContainerKind" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentContainerId" TEXT,
    "sealCode" TEXT,
    "isSealed" BOOLEAN NOT NULL DEFAULT false,
    "manifestVersion" INTEGER NOT NULL DEFAULT 1,
    "custodianRef" TEXT,
    "custodianName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MovementContainer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackedEntity" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "permanentCode" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "entityKind" "TrackedEntityKind" NOT NULL DEFAULT 'PIECE',
    "granularity" "IdentityGranularity" NOT NULL DEFAULT 'SERIALISED',
    "category" TEXT,
    "sizeSpec" TEXT,
    "designCode" TEXT,
    "finishSpec" TEXT,
    "ownershipType" "OwnershipKind" NOT NULL DEFAULT 'COMPANY',
    "ownerPartyRef" TEXT,
    "custodianType" TEXT,
    "custodianRef" TEXT,
    "custodianName" TEXT,
    "locationId" TEXT,
    "reservationState" "ReservationState" NOT NULL DEFAULT 'FREE',
    "reservedForRef" TEXT,
    "qualityHoldState" "QualityHoldState" NOT NULL DEFAULT 'CLEAR',
    "stageKey" TEXT,
    "commercialStatus" "CommercialState" NOT NULL DEFAULT 'AVAILABLE',
    "paymentState" "PaymentState" NOT NULL DEFAULT 'NOT_APPLICABLE',
    "grossWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "netMetalWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "stoneWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "otherWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "purityBasis" TEXT,
    "purityPpt" DECIMAL(8,4),
    "purityVerified" BOOLEAN NOT NULL DEFAULT false,
    "fineWeightG" DECIMAL(14,4),
    "qtyOnHand" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'PCS',
    "skuCode" TEXT,
    "barcodeValue" TEXT,
    "rfidEpc" TEXT,
    "hallmarkHuid" TEXT,
    "legacyProductId" TEXT,
    "legacyStoneId" TEXT,
    "legacyJobCardId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastVerifiedAt" TIMESTAMP(3),
    "lastVerificationMethod" TEXT,
    "uncertaintyNote" TEXT,
    "metadataJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackedEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContainerMembership" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "containerId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "manifestVer" INTEGER NOT NULL DEFAULT 1,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),
    "joinedByRef" TEXT,
    "leftByRef" TEXT,

    CONSTRAINT "ContainerMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovementEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "sequenceNo" INTEGER NOT NULL,
    "eventTime" TIMESTAMP(3) NOT NULL,
    "captureTime" TIMESTAMP(3) NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL,
    "senderRef" TEXT,
    "receiverRef" TEXT,
    "carrierRef" TEXT,
    "deviceId" TEXT,
    "deviceSeqNo" INTEGER,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "correlationId" TEXT,
    "precedingEventId" TEXT,
    "eventKind" TEXT NOT NULL,
    "reason" TEXT,
    "isObservationOnly" BOOLEAN NOT NULL DEFAULT false,
    "documentType" TEXT,
    "documentId" TEXT,
    "approvalId" TEXT,
    "evidenceRefs" JSONB,
    "scaleMeta" JSONB,
    "reversalOfEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovementEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovementEventLine" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "expectedVersion" INTEGER,
    "qtyDelta" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'PCS',
    "fromLocationId" TEXT,
    "toLocationId" TEXT,
    "fromCustodianRef" TEXT,
    "toCustodianRef" TEXT,
    "ownershipType" "OwnershipKind" NOT NULL DEFAULT 'COMPANY',
    "manifestVersion" INTEGER,
    "grossWeightG" DECIMAL(14,4),
    "netMetalWeightG" DECIMAL(14,4),
    "stoneWeightG" DECIMAL(14,4),
    "otherWeightG" DECIMAL(14,4),
    "purityPpt" DECIMAL(8,4),
    "purityBasis" TEXT,
    "purityVerified" BOOLEAN NOT NULL DEFAULT false,
    "fineWeightG" DECIMAL(14,4),
    "lineStatus" "MovementLineStatus" NOT NULL DEFAULT 'CONFIRMED',
    "transformationRole" "TransformationRole" NOT NULL DEFAULT 'NONE',
    "notes" TEXT,

    CONSTRAINT "MovementEventLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustodyObligation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "entityId" TEXT NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    "obligationKind" TEXT NOT NULL,
    "expectedQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
    "resolvedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "accountableRef" TEXT NOT NULL,
    "destinationRef" TEXT,
    "dueAt" TIMESTAMP(3),
    "status" "ObligationStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedByEventId" TEXT,
    "searchHint" TEXT,
    "gujaratiHint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustodyObligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrayReconciliationRun" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "trayCode" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "expectedIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "observedIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missingIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "extraIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "inconclusiveIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expectedWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "observedWeightG" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "swapDetected" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL,
    "incidentNote" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrayReconciliationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StationHealthHeartbeat" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "stationCode" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceKind" TEXT NOT NULL,
    "lastGoodAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failedReadings" INTEGER NOT NULL DEFAULT 0,
    "unsyncedCount" INTEGER NOT NULL DEFAULT 0,
    "lastSeqNo" INTEGER NOT NULL DEFAULT 0,
    "missingSeqCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'HEALTHY',
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StationHealthHeartbeat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovementOutbox" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "MovementOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Section7Record" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "capabilityKey" TEXT NOT NULL,
    "entityRef" TEXT,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "inputsJson" JSONB NOT NULL,
    "decisionJson" JSONB NOT NULL,
    "assumptionsJson" JSONB,
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reversedBy" TEXT,
    "reversedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Section7Record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MovementContainer_companyId_containerKind_idx" ON "MovementContainer"("companyId", "containerKind");

-- CreateIndex
CREATE INDEX "MovementContainer_companyId_parentContainerId_idx" ON "MovementContainer"("companyId", "parentContainerId");

-- CreateIndex
CREATE UNIQUE INDEX "MovementContainer_companyId_code_key" ON "MovementContainer"("companyId", "code");

-- CreateIndex
CREATE INDEX "TrackedEntity_companyId_entityKind_commercialStatus_idx" ON "TrackedEntity"("companyId", "entityKind", "commercialStatus");

-- CreateIndex
CREATE INDEX "TrackedEntity_companyId_locationId_idx" ON "TrackedEntity"("companyId", "locationId");

-- CreateIndex
CREATE INDEX "TrackedEntity_companyId_ownershipType_idx" ON "TrackedEntity"("companyId", "ownershipType");

-- CreateIndex
CREATE INDEX "TrackedEntity_companyId_barcodeValue_idx" ON "TrackedEntity"("companyId", "barcodeValue");

-- CreateIndex
CREATE INDEX "TrackedEntity_companyId_rfidEpc_idx" ON "TrackedEntity"("companyId", "rfidEpc");

-- CreateIndex
CREATE UNIQUE INDEX "TrackedEntity_companyId_permanentCode_key" ON "TrackedEntity"("companyId", "permanentCode");

-- CreateIndex
CREATE INDEX "ContainerMembership_companyId_containerId_leftAt_idx" ON "ContainerMembership"("companyId", "containerId", "leftAt");

-- CreateIndex
CREATE INDEX "ContainerMembership_companyId_entityId_leftAt_idx" ON "ContainerMembership"("companyId", "entityId", "leftAt");

-- CreateIndex
CREATE UNIQUE INDEX "MovementEvent_idempotencyKey_key" ON "MovementEvent"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MovementEvent_companyId_sequenceNo_idx" ON "MovementEvent"("companyId", "sequenceNo");

-- CreateIndex
CREATE INDEX "MovementEvent_companyId_eventKind_postedAt_idx" ON "MovementEvent"("companyId", "eventKind", "postedAt");

-- CreateIndex
CREATE INDEX "MovementEvent_companyId_documentType_documentId_idx" ON "MovementEvent"("companyId", "documentType", "documentId");

-- CreateIndex
CREATE INDEX "MovementEvent_reversalOfEventId_idx" ON "MovementEvent"("reversalOfEventId");

-- CreateIndex
CREATE INDEX "MovementEventLine_companyId_entityId_idx" ON "MovementEventLine"("companyId", "entityId");

-- CreateIndex
CREATE INDEX "MovementEventLine_companyId_eventId_idx" ON "MovementEventLine"("companyId", "eventId");

-- CreateIndex
CREATE INDEX "MovementEventLine_companyId_lineStatus_idx" ON "MovementEventLine"("companyId", "lineStatus");

-- CreateIndex
CREATE INDEX "CustodyObligation_companyId_status_accountableRef_idx" ON "CustodyObligation"("companyId", "status", "accountableRef");

-- CreateIndex
CREATE INDEX "CustodyObligation_companyId_entityId_status_idx" ON "CustodyObligation"("companyId", "entityId", "status");

-- CreateIndex
CREATE INDEX "TrayReconciliationRun_companyId_trayCode_createdAt_idx" ON "TrayReconciliationRun"("companyId", "trayCode", "createdAt");

-- CreateIndex
CREATE INDEX "TrayReconciliationRun_companyId_swapDetected_idx" ON "TrayReconciliationRun"("companyId", "swapDetected");

-- CreateIndex
CREATE INDEX "StationHealthHeartbeat_companyId_status_idx" ON "StationHealthHeartbeat"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StationHealthHeartbeat_companyId_stationCode_deviceId_key" ON "StationHealthHeartbeat"("companyId", "stationCode", "deviceId");

-- CreateIndex
CREATE INDEX "MovementOutbox_companyId_status_createdAt_idx" ON "MovementOutbox"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Section7Record_companyId_capabilityKey_createdAt_idx" ON "Section7Record"("companyId", "capabilityKey", "createdAt");

-- CreateIndex
CREATE INDEX "Section7Record_companyId_entityRef_idx" ON "Section7Record"("companyId", "entityRef");

-- AddForeignKey
ALTER TABLE "TrackedEntity" ADD CONSTRAINT "TrackedEntity_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "MovementContainer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContainerMembership" ADD CONSTRAINT "ContainerMembership_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "MovementContainer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContainerMembership" ADD CONSTRAINT "ContainerMembership_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "TrackedEntity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementEventLine" ADD CONSTRAINT "MovementEventLine_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "MovementEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementEventLine" ADD CONSTRAINT "MovementEventLine_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "TrackedEntity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustodyObligation" ADD CONSTRAINT "CustodyObligation_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "TrackedEntity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

