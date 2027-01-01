import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { canManageSharedMovement } from "@/lib/mission-safety";
import { prisma } from "@/lib/prisma";
import {
  MovementError,
  computeClosingReadiness,
  createOrGetContainer,
  getEntityTimeline,
  postMovementEvent,
  reconcileTraysAndSave,
  registerTrackedEntity,
  reverseMovementEvent,
} from "@/lib/movement/command-service";

const ADMIN_REVERSAL_ROLES = ["SUPERADMIN", "OWNER", "MANAGER"];

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageSharedMovement(session.user.role, session.user.enableShowroom, session.user.enableManufacturing,
    hasModuleAccess(session.user, "SHOWROOM"), hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Owner or manager with all enabled module permissions required for shared movement control" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const scanCode = searchParams.get("scan")?.trim();
  const mode = searchParams.get("mode") === "KNOWN_THEN" ? "KNOWN_THEN" : "CORRECTED_NOW";
  const customerSafe = searchParams.get("customerSafe") === "true";
  const companyId = session.user.companyId;

  // One-scan answer for Section 2 questions
  if (scanCode) {
    const entity = await prisma.trackedEntity.findFirst({
      where: {
        companyId,
        OR: [
          { permanentCode: { equals: scanCode, mode: "insensitive" } },
          { barcodeValue: { equals: scanCode, mode: "insensitive" } },
          { rfidEpc: { equals: scanCode, mode: "insensitive" } },
          { skuCode: { equals: scanCode, mode: "insensitive" } },
        ],
      },
      include: {
        location: true,
        obligations: {
          where: { status: { in: ["OPEN", "PARTIALLY_RESOLVED", "DISPUTED"] } },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!entity) {
      return NextResponse.json({ found: false, scanCode, message: "No tracked piece, lot, or packet matched this scan." }, { status: 404 });
    }
    const timeline = await getEntityTimeline(prisma, companyId, entity.id, mode, customerSafe);
    return NextResponse.json({
      found: true,
      mode,
      customerSafe,
      entity: {
        id: entity.id,
        permanentCode: entity.permanentCode,
        displayName: entity.displayName,
        entityKind: entity.entityKind,
        granularity: entity.granularity,
        ownershipType: entity.ownershipType,
        custodianName: entity.custodianName,
        location: entity.location ? { code: entity.location.code, name: entity.location.name, kind: entity.location.containerKind, isSealed: entity.location.isSealed } : null,
        reservationState: entity.reservationState,
        qualityHoldState: entity.qualityHoldState,
        stageKey: entity.stageKey,
        commercialStatus: entity.commercialStatus,
        paymentState: entity.paymentState,
        qtyOnHand: entity.qtyOnHand.toString(),
        unit: entity.unit,
        grossWeightG: entity.grossWeightG.toString(),
        netMetalWeightG: entity.netMetalWeightG.toString(),
        stoneWeightG: entity.stoneWeightG.toString(),
        otherWeightG: entity.otherWeightG.toString(),
        purityBasis: entity.purityBasis,
        purityPpt: entity.purityPpt?.toString() ?? null,
        purityVerified: entity.purityVerified,
        fineWeightG: entity.fineWeightG?.toString() ?? null,
        version: entity.version,
        lastVerifiedAt: entity.lastVerifiedAt,
        lastVerificationMethod: entity.lastVerificationMethod,
        uncertaintyNote: entity.uncertaintyNote,
      },
      openObligations: entity.obligations,
      timeline,
    });
  }

  let readiness, containers, entities, stations, recentEvents, unknownPurityCount;
  try {
    [readiness, containers, entities, stations, recentEvents, unknownPurityCount] = await Promise.all([
      computeClosingReadiness(prisma, companyId),
      prisma.movementContainer.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" }, take: 100 }),
      prisma.trackedEntity.findMany({
        where: { companyId },
        include: { location: { select: { code: true, name: true } } },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
      prisma.stationHealthHeartbeat.findMany({ where: { companyId }, orderBy: { updatedAt: "desc" }, take: 50 }),
      prisma.movementEvent.findMany({ where: { companyId }, include: { lines: true }, orderBy: { sequenceNo: "desc" }, take: 25 }),
      prisma.trackedEntity.count({
        where: { companyId, purityVerified: false, entityKind: { in: ["PIECE", "METAL_LOT", "RECOVERY_LOT"] } },
      }),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const staleClient = /Cannot read properties of undefined/i.test(msg);
    return NextResponse.json(
      {
        error: staleClient ? "Movement database requires maintenance." : "Unable to load movement control.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    readiness,
    coverage: {
      totalEntities: entities.length,
      totalContainers: containers.length,
      unknownPurityCount,
      offlineStations: stations.filter((s) => s.status === "OFFLINE" || s.status === "DEGRADED").length,
      unsyncedObservations: stations.reduce((sum, s) => sum + s.unsyncedCount, 0),
      missingSequenceCount: stations.reduce((sum, s) => sum + s.missingSeqCount, 0),
      denominatorNote: "Coverage ratios require verified physical denominators; empty denominators are never shown as 100%.",
    },
    containers,
    entities,
    stations,
    recentEvents,
  });
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("REGISTER_CONTAINER"),
    containerKind: z.enum(["VAULT", "COUNTER", "TRAY", "BOX", "PACKET", "BAG", "CASTING_TREE", "RECOVERY_BIN", "RACK", "WORKBENCH", "VEHICLE", "COURIER", "EXTERNAL_PARTY"]),
    code: z.string().min(1).max(32),
    name: z.string().min(1).max(100),
    parentContainerId: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("REGISTER_ENTITY"),
    permanentCode: z.string().min(2).max(48),
    displayName: z.string().min(2).max(120),
    entityKind: z.enum(["PIECE", "COMPONENT", "STONE", "METAL_LOT", "FINDING", "TOOL", "CUSTOMER_PART", "RECOVERY_LOT"]).default("PIECE"),
    ownershipType: z.enum(["COMPANY", "CUSTOMER", "SUPPLIER_MEMO", "CONSIGNMENT"]).default("COMPANY"),
    locationId: z.string().optional().nullable(),
    grossWeightG: z.number().min(0).default(0),
    netMetalWeightG: z.number().min(0).default(0),
    stoneWeightG: z.number().min(0).default(0),
    purityPpt: z.number().min(1).max(1000).optional().nullable(),
    purityBasis: z.string().optional().nullable(),
    purityVerified: z.boolean().default(false),
    qtyOnHand: z.number().min(0).default(1),
    unit: z.string().default("PCS"),
  }),
  z.object({
    action: z.literal("POST_EVENT"),
    idempotencyKey: z.string().min(4).max(120),
    eventKind: z.string().min(2).max(40),
    reason: z.string().max(300).optional(),
    isObservationOnly: z.boolean().default(false),
    deviceId: z.string().optional(),
    lines: z.array(z.object({
      entityId: z.string().min(1),
      expectedVersion: z.number().int().optional(),
      qtyDelta: z.number().default(0),
      toLocationId: z.string().optional().nullable(),
      toCustodianRef: z.string().optional().nullable(),
      toCustodianName: z.string().optional().nullable(),
      nextCommercialStatus: z.enum(["AVAILABLE", "TRY_ON", "ON_APPROVAL", "IN_TRANSIT", "IN_PRODUCTION", "IN_REPAIR", "DELIVERED", "CONSUMED", "MISSING_REVIEW"]).optional(),
      createObligation: z.object({
        obligationKind: z.string().min(2),
        accountableRef: z.string().min(1),
        destinationRef: z.string().optional(),
      }).optional(),
      resolveObligationIds: z.array(z.string()).optional(),
    })).min(1),
  }),
  z.object({
    action: z.literal("RECONCILE_TRAYS"),
    phase: z.enum(["OPEN", "MIDDAY", "CLOSE", "INCIDENT_RECHECK"]).default("CLOSE"),
    incidentNote: z.string().max(400).optional(),
    trays: z.array(z.object({
      trayCode: z.string().min(1),
      expectedIds: z.array(z.string()),
      observedIds: z.array(z.string()),
      expectedWeightG: z.number().min(0).default(0),
      observedWeightG: z.number().min(0).default(0),
    })).min(1),
  }),
  z.object({
    action: z.literal("REVERSE_EVENT"),
    originalEventId: z.string().min(1),
    approvalId: z.string().min(1),
    reason: z.string().min(3).max(400),
    idempotencyKey: z.string().min(4).max(120),
  }),
  z.object({
    action: z.literal("HEARTBEAT"),
    stationCode: z.string().min(1),
    deviceId: z.string().min(1),
    deviceKind: z.enum(["SCALE", "BARCODE", "RFID", "CAMERA", "TERMINAL"]).default("TERMINAL"),
    status: z.enum(["HEALTHY", "DEGRADED", "OFFLINE", "SIMULATED"]).default("HEALTHY"),
    failedReadings: z.number().int().min(0).default(0),
    unsyncedCount: z.number().int().min(0).default(0),
    missingSeqCount: z.number().int().min(0).default(0),
    notes: z.string().max(300).optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageSharedMovement(session.user.role, session.user.enableShowroom, session.user.enableManufacturing,
    hasModuleAccess(session.user, "SHOWROOM"), hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Owner or manager with all enabled module permissions required for shared movement control" }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const actorName = session.user.name || session.user.email || "Staff";
  const d = parsed.data;

  try {
    if (d.action === "REGISTER_CONTAINER") {
      const container = await createOrGetContainer(prisma, {
        companyId,
        containerKind: d.containerKind,
        code: d.code,
        name: d.name,
        parentContainerId: d.parentContainerId,
      });
      return NextResponse.json({ container }, { status: 201 });
    }

    if (d.action === "REGISTER_ENTITY") {
      const entity = await registerTrackedEntity(prisma, {
        companyId,
        permanentCode: d.permanentCode,
        displayName: d.displayName,
        entityKind: d.entityKind,
        ownershipType: d.ownershipType,
        locationId: d.locationId,
        grossWeightG: d.grossWeightG,
        netMetalWeightG: d.netMetalWeightG,
        stoneWeightG: d.stoneWeightG,
        purityPpt: d.purityPpt,
        purityBasis: d.purityBasis,
        purityVerified: d.purityVerified,
        qtyOnHand: d.qtyOnHand,
        unit: d.unit,
      });
      return NextResponse.json({ entity }, { status: 201 });
    }

    if (d.action === "POST_EVENT") {
      // Reversals must use the dedicated approval-checked action.
      if (d.eventKind.trim().toUpperCase() === "REVERSAL") {
        return NextResponse.json({ error: "Use the approved reversal workflow." }, { status: 400 });
      }
      const res = await postMovementEvent(prisma, {
        companyId,
        actorUserId: session.user.id,
        actorName,
        idempotencyKey: d.idempotencyKey,
        eventKind: d.eventKind,
        reason: d.reason,
        isObservationOnly: d.isObservationOnly,
        deviceId: d.deviceId,
        lines: d.lines,
      });
      return NextResponse.json(res, { status: res.deduplicated ? 200 : 201 });
    }

    if (d.action === "RECONCILE_TRAYS") {
      const runs = await reconcileTraysAndSave(prisma, {
        companyId,
        phase: d.phase,
        createdBy: actorName,
        incidentNote: d.incidentNote,
        trays: d.trays,
      });
      return NextResponse.json({ runs }, { status: 201 });
    }

    if (d.action === "REVERSE_EVENT") {
      if (!ADMIN_REVERSAL_ROLES.includes(session.user.role)) {
        return NextResponse.json({ error: "Owner or Manager role required for journal reversal." }, { status: 403 });
      }
      const approval = await prisma.approvalRequest.findFirst({
        where: { id: d.approvalId, companyId, requestType: "MOVEMENT_REVERSAL", entityId: d.originalEventId,
          status: "APPROVED", decidedById: { not: null } },
      });
      if (
        !approval ||
        approval.decidedById === approval.requestedById ||
        (approval.requestedById !== session.user.id && approval.decidedById !== session.user.id)
      ) {
        return NextResponse.json({ error: "Independent, matching movement reversal approval required." }, { status: 403 });
      }
      const res = await reverseMovementEvent(prisma, {
        companyId,
        originalEventId: d.originalEventId,
        actorUserId: session.user.id,
        actorName,
        approvalId: d.approvalId,
        reason: d.reason,
        idempotencyKey: d.idempotencyKey,
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (d.action === "HEARTBEAT") {
      const hb = await prisma.stationHealthHeartbeat.upsert({
        where: { companyId_stationCode_deviceId: { companyId, stationCode: d.stationCode, deviceId: d.deviceId } },
        create: {
          companyId,
          stationCode: d.stationCode,
          deviceId: d.deviceId,
          deviceKind: d.deviceKind,
          status: d.status,
          failedReadings: d.failedReadings,
          unsyncedCount: d.unsyncedCount,
          missingSeqCount: d.missingSeqCount,
          notes: d.notes ?? null,
        },
        update: {
          status: d.status,
          failedReadings: d.failedReadings,
          unsyncedCount: d.unsyncedCount,
          missingSeqCount: d.missingSeqCount,
          lastGoodAt: d.status === "HEALTHY" ? new Date() : undefined,
          notes: d.notes ?? null,
        },
      });
      return NextResponse.json({ heartbeat: hb });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    if (err instanceof MovementError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    throw err;
  }
}
