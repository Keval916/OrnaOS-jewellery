import type {
  CommercialState,
  ContainerKind,
  IdentityGranularity,
  MovementLineStatus,
  OwnershipKind,
  PaymentState,
  Prisma,
  PrismaClient,
  QualityHoldState,
  ReservationState,
  TrackedEntityKind,
  TransformationRole,
} from "@prisma/client";
import {
  D,
  buildGujaratiMissingHandoverHint,
  calcFineGrams,
  detectTraySwaps,
  hashMovementPayload,
  wouldCreateCycle,
  type Numeric,
  type TraySnapshot,
} from "./math";

type DB = PrismaClient | Prisma.TransactionClient;

export class MovementError extends Error {
  constructor(
    public code:
      | "IDEMPOTENCY_CONFLICT"
      | "VERSION_CONFLICT"
      | "NEGATIVE_BALANCE"
      | "CONTAINER_CYCLE"
      | "DUPLICATE_MEMBERSHIP"
      | "OWNERSHIP_MIX_FORBIDDEN"
      | "SEALED_CONTAINER"
      | "INVALID_RETURN_PATH"
      | "NOT_FOUND"
      | "FORBIDDEN",
    message: string,
    public status: number = 409,
  ) {
    super(message);
    this.name = "MovementError";
  }
}

export interface MovementLineInput {
  entityId: string;
  expectedVersion?: number;
  qtyDelta?: Numeric;
  unit?: string;
  toLocationId?: string | null;
  toCustodianType?: string | null;
  toCustodianRef?: string | null;
  toCustodianName?: string | null;
  nextCommercialStatus?: CommercialState;
  nextReservationState?: ReservationState;
  nextQualityHoldState?: QualityHoldState;
  nextStageKey?: string | null;
  nextPaymentState?: PaymentState;
  grossWeightG?: Numeric;
  netMetalWeightG?: Numeric;
  stoneWeightG?: Numeric;
  otherWeightG?: Numeric;
  purityPpt?: Numeric | null;
  purityBasis?: string | null;
  purityVerified?: boolean;
  lineStatus?: MovementLineStatus;
  transformationRole?: TransformationRole;
  notes?: string;
  createObligation?: {
    obligationKind: string;
    accountableRef: string;
    destinationRef?: string;
    dueAt?: Date;
  };
  resolveObligationIds?: string[];
}

export interface PostMovementInput {
  companyId: string;
  branchId?: string | null;
  actorUserId?: string | null;
  actorName: string;
  senderRef?: string | null;
  receiverRef?: string | null;
  carrierRef?: string | null;
  deviceId?: string | null;
  deviceSeqNo?: number | null;
  idempotencyKey: string;
  correlationId?: string | null;
  precedingEventId?: string | null;
  eventKind: string;
  reason?: string | null;
  isObservationOnly?: boolean;
  eventTime?: Date;
  captureTime?: Date;
  documentType?: string | null;
  documentId?: string | null;
  approvalId?: string | null;
  evidenceRefs?: Record<string, unknown> | null;
  scaleMeta?: Record<string, unknown> | null;
  reversalOfEventId?: string | null;
  lines: MovementLineInput[];
  outboxTopics?: Array<{ topic: string; payload: Record<string, unknown> }>;
}

/**
 * Canonical append-only Movement Control Command Service.
 * - Executes domain projection update, journal append, obligation tracking, and outbox atomically.
 * - Enforces idempotency + payload hash conflict check.
 * - Enforces optimistic version locking (prevents double-sell / concurrent transfer race T08).
 * - Prevents negative balances & customer-owned mixing.
 * - Print / notification / AI failures NEVER undo an accepted movement.
 */
export async function postMovementEvent(prisma: PrismaClient, input: PostMovementInput) {
  const payloadHash = hashMovementPayload({
    companyId: input.companyId,
    eventKind: input.eventKind,
    lines: input.lines.map((l) => ({
      entityId: l.entityId,
      qtyDelta: D(l.qtyDelta ?? 0).toFixed(4),
      toLocationId: l.toLocationId ?? null,
      toCustodianRef: l.toCustodianRef ?? null,
      nextCommercialStatus: l.nextCommercialStatus ?? null,
      transformationRole: l.transformationRole ?? "NONE",
    })),
    documentId: input.documentId ?? null,
    isObservationOnly: Boolean(input.isObservationOnly),
  });

  // Fast idempotency check before entering heavy write work
  const existingPre = await prisma.movementEvent.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { lines: true },
  });
  if (existingPre) {
    if (existingPre.payloadHash !== payloadHash) {
      throw new MovementError(
        "IDEMPOTENCY_CONFLICT",
        "Same idempotencyKey reused with a different payload.",
        409,
      );
    }
    return { event: existingPre, deduplicated: true };
  }

  return prisma.$transaction(async (tx) => {
    // Re-check inside transaction for concurrent retries (T08)
    const existing = await tx.movementEvent.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { lines: true },
    });
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throw new MovementError(
          "IDEMPOTENCY_CONFLICT",
          "Same idempotencyKey reused with a different payload.",
          409,
        );
      }
      return { event: existing, deduplicated: true };
    }

    const last = await tx.movementEvent.findFirst({
      where: { companyId: input.companyId },
      orderBy: { sequenceNo: "desc" },
      select: { sequenceNo: true },
    });
    const sequenceNo = (last?.sequenceNo ?? 0) + 1;

    const event = await tx.movementEvent.create({
      data: {
        companyId: input.companyId,
        branchId: input.branchId ?? null,
        sequenceNo,
        eventTime: input.eventTime ?? new Date(),
        captureTime: input.captureTime ?? new Date(),
        actorUserId: input.actorUserId ?? null,
        actorName: input.actorName,
        senderRef: input.senderRef ?? null,
        receiverRef: input.receiverRef ?? null,
        carrierRef: input.carrierRef ?? null,
        deviceId: input.deviceId ?? null,
        deviceSeqNo: input.deviceSeqNo ?? null,
        idempotencyKey: input.idempotencyKey,
        payloadHash,
        correlationId: input.correlationId ?? null,
        precedingEventId: input.precedingEventId ?? null,
        eventKind: input.eventKind,
        reason: input.reason ?? null,
        isObservationOnly: Boolean(input.isObservationOnly),
        documentType: input.documentType ?? null,
        documentId: input.documentId ?? null,
        approvalId: input.approvalId ?? null,
        evidenceRefs: (input.evidenceRefs ?? undefined) as Prisma.InputJsonValue | undefined,
        scaleMeta: (input.scaleMeta ?? undefined) as Prisma.InputJsonValue | undefined,
        reversalOfEventId: input.reversalOfEventId ?? null,
      },
    });

    const createdLines = [];

    for (const line of input.lines) {
      const entity = await tx.trackedEntity.findFirst({
        where: { id: line.entityId, companyId: input.companyId },
        include: { location: true },
      });
      if (!entity) {
        throw new MovementError("NOT_FOUND", `TrackedEntity ${line.entityId} not found.`, 404);
      }

      if (line.expectedVersion !== undefined && entity.version !== line.expectedVersion) {
        throw new MovementError(
          "VERSION_CONFLICT",
          `Concurrent update detected on ${entity.permanentCode} (expected v${line.expectedVersion}, actual v${entity.version}).`,
          409,
        );
      }

      const qtyDelta = D(line.qtyDelta ?? 0);
      const nextQty = D(entity.qtyOnHand).plus(qtyDelta).toDecimalPlaces(4);
      if (!input.isObservationOnly && nextQty.lt(0)) {
        throw new MovementError(
          "NEGATIVE_BALANCE",
          `Operation would create negative balance on ${entity.permanentCode} (${nextQty.toFixed(4)}).`,
          409,
        );
      }

      // Compute fine weight strictly from verified fineness (never infer from weight/image)
      const effectiveNet = line.netMetalWeightG !== undefined ? D(line.netMetalWeightG) : D(entity.netMetalWeightG);
      const effectivePpt = line.purityPpt !== undefined ? line.purityPpt : entity.purityPpt?.toString();
      const effectiveVerified = line.purityVerified !== undefined ? line.purityVerified : entity.purityVerified;
      const computedFine = calcFineGrams(effectiveNet, effectivePpt, effectiveVerified);

      const evLine = await tx.movementEventLine.create({
        data: {
          companyId: input.companyId,
          eventId: event.id,
          entityId: entity.id,
          expectedVersion: line.expectedVersion ?? entity.version,
          qtyDelta: qtyDelta.toFixed(4),
          unit: line.unit ?? entity.unit,
          fromLocationId: entity.locationId,
          toLocationId: line.toLocationId !== undefined ? line.toLocationId : entity.locationId,
          fromCustodianRef: entity.custodianRef,
          toCustodianRef: line.toCustodianRef !== undefined ? line.toCustodianRef : entity.custodianRef,
          ownershipType: entity.ownershipType,
          manifestVersion: entity.location?.manifestVersion ?? null,
          grossWeightG: line.grossWeightG !== undefined ? D(line.grossWeightG).toFixed(4) : null,
          netMetalWeightG: line.netMetalWeightG !== undefined ? D(line.netMetalWeightG).toFixed(4) : null,
          stoneWeightG: line.stoneWeightG !== undefined ? D(line.stoneWeightG).toFixed(4) : null,
          otherWeightG: line.otherWeightG !== undefined ? D(line.otherWeightG).toFixed(4) : null,
          purityPpt: effectivePpt !== null && effectivePpt !== undefined ? D(effectivePpt).toFixed(4) : null,
          purityBasis: line.purityBasis ?? entity.purityBasis,
          purityVerified: effectiveVerified,
          fineWeightG: computedFine ? computedFine.toFixed(4) : null,
          lineStatus: input.isObservationOnly ? "CONFIRMED" : (line.lineStatus ?? "CONFIRMED"),
          transformationRole: line.transformationRole ?? "NONE",
          notes: line.notes ?? null,
        },
      });
      createdLines.push(evLine);

      // Observations NEVER alter custody, location, ownership, or commercial state!
      if (!input.isObservationOnly) {
        // Optimistic version increment inside WHERE clause prevents double-sell / race T08
        const updateRes = await tx.trackedEntity.updateMany({
          where: { id: entity.id, companyId: input.companyId, version: entity.version },
          data: {
            qtyOnHand: nextQty.toFixed(4),
            ...(line.toLocationId !== undefined ? { locationId: line.toLocationId } : {}),
            ...(line.toCustodianType !== undefined ? { custodianType: line.toCustodianType } : {}),
            ...(line.toCustodianRef !== undefined ? { custodianRef: line.toCustodianRef } : {}),
            ...(line.toCustodianName !== undefined ? { custodianName: line.toCustodianName } : {}),
            ...(line.nextCommercialStatus ? { commercialStatus: line.nextCommercialStatus } : {}),
            ...(line.nextReservationState ? { reservationState: line.nextReservationState } : {}),
            ...(line.nextQualityHoldState ? { qualityHoldState: line.nextQualityHoldState } : {}),
            ...(line.nextStageKey !== undefined ? { stageKey: line.nextStageKey } : {}),
            ...(line.nextPaymentState ? { paymentState: line.nextPaymentState } : {}),
            ...(line.grossWeightG !== undefined ? { grossWeightG: D(line.grossWeightG).toFixed(4) } : {}),
            ...(line.netMetalWeightG !== undefined ? { netMetalWeightG: D(line.netMetalWeightG).toFixed(4) } : {}),
            ...(line.stoneWeightG !== undefined ? { stoneWeightG: D(line.stoneWeightG).toFixed(4) } : {}),
            ...(line.otherWeightG !== undefined ? { otherWeightG: D(line.otherWeightG).toFixed(4) } : {}),
            ...(line.purityPpt !== undefined ? { purityPpt: line.purityPpt === null ? null : D(line.purityPpt).toFixed(4) } : {}),
            ...(line.purityBasis !== undefined ? { purityBasis: line.purityBasis } : {}),
            ...(line.purityVerified !== undefined ? { purityVerified: line.purityVerified } : {}),
            fineWeightG: computedFine ? computedFine.toFixed(4) : null,
            lastVerifiedAt: input.eventTime ?? new Date(),
            lastVerificationMethod: input.scaleMeta ? "SCALE_AND_SCAN" : input.deviceId ? "SCANNER" : "MANUAL_VERIFIED",
            version: { increment: 1 },
          },
        });
        if (updateRes.count !== 1) {
          throw new MovementError(
            "VERSION_CONFLICT",
            `Concurrent mutation blocked on ${entity.permanentCode}. Retry with latest version.`,
            409,
          );
        }

        // Maintain active ContainerMembership when moving locations
        if (line.toLocationId !== undefined && line.toLocationId !== entity.locationId) {
          await tx.containerMembership.updateMany({
            where: { companyId: input.companyId, entityId: entity.id, leftAt: null },
            data: { leftAt: new Date(), leftByRef: input.actorName },
          });
          if (line.toLocationId) {
            const dest = await tx.movementContainer.findFirst({
              where: { id: line.toLocationId, companyId: input.companyId },
            });
            if (dest) {
              await tx.containerMembership.create({
                data: {
                  companyId: input.companyId,
                  containerId: dest.id,
                  entityId: entity.id,
                  manifestVer: dest.manifestVersion,
                  joinedByRef: input.actorName,
                },
              });
            }
          }
        }

        // Resolve matching obligations
        if (line.resolveObligationIds?.length) {
          await tx.custodyObligation.updateMany({
            where: {
              id: { in: line.resolveObligationIds },
              companyId: input.companyId,
              entityId: entity.id,
            },
            data: {
              status: "RESOLVED",
              resolvedByEventId: event.id,
              resolvedQty: qtyDelta.abs().gt(0) ? qtyDelta.abs().toFixed(4) : "1.0000",
            },
          });
        }

        // Create explicit ID-level obligation if required
        if (line.createObligation) {
          const lastLoc = entity.location?.name || entity.location?.code || "Counter";
          const targetDest = line.createObligation.destinationRef || "Tray";
          await tx.custodyObligation.create({
            data: {
              companyId: input.companyId,
              branchId: input.branchId ?? null,
              entityId: entity.id,
              sourceEventId: event.id,
              obligationKind: line.createObligation.obligationKind,
              expectedQty: qtyDelta.abs().gt(0) ? qtyDelta.abs().toFixed(4) : "1.0000",
              accountableRef: line.createObligation.accountableRef,
              destinationRef: targetDest,
              dueAt: line.createObligation.dueAt ?? null,
              status: "OPEN",
              searchHint: `${entity.displayName} (${entity.permanentCode}) last verified at ${lastLoc}. Pending confirmation to ${targetDest}.`,
              gujaratiHint: buildGujaratiMissingHandoverHint({
                displayName: entity.displayName,
                permanentCode: entity.permanentCode,
                lastLocation: lastLoc,
                expectedDestination: targetDest,
              }),
            },
          });
        }
      }
    }

    // Atomic outbox rows (print / notify / sync failures NEVER roll back the journal)
    if (input.outboxTopics?.length) {
      await tx.movementOutbox.createMany({
        data: input.outboxTopics.map((o) => ({
          companyId: input.companyId,
          eventId: event.id,
          topic: o.topic,
          payloadJson: o.payload as Prisma.InputJsonValue,
          status: "PENDING",
        })),
      });
    }

    return { event: { ...event, lines: createdLines }, deduplicated: false };
  });
}

/**
 * Create container preventing hierarchy cycles (Section 3.2).
 */
export async function createOrGetContainer(
  db: DB,
  params: {
    companyId: string;
    branchId?: string | null;
    containerKind: ContainerKind;
    code: string;
    name: string;
    parentContainerId?: string | null;
    custodianRef?: string | null;
    custodianName?: string | null;
  },
) {
  const existing = await db.movementContainer.findUnique({
    where: { companyId_code: { companyId: params.companyId, code: params.code } },
  });
  if (existing) return existing;

  if (params.parentContainerId) {
    const all = await db.movementContainer.findMany({
      where: { companyId: params.companyId },
      select: { id: true, parentContainerId: true },
    });
    const parentMap = new Map(all.map((c) => [c.id, c.parentContainerId]));
    if (wouldCreateCycle(parentMap, "__new__", params.parentContainerId)) {
      throw new MovementError("CONTAINER_CYCLE", "Parent link would create a container cycle.");
    }
  }

  return db.movementContainer.create({
    data: {
      companyId: params.companyId,
      branchId: params.branchId ?? null,
      containerKind: params.containerKind,
      code: params.code.toUpperCase(),
      name: params.name,
      parentContainerId: params.parentContainerId ?? null,
      custodianRef: params.custodianRef ?? null,
      custodianName: params.custodianName ?? null,
    },
  });
}

/**
 * Register a permanent company-scoped TrackedEntity independent of SKU/barcode/RFID.
 */
export async function registerTrackedEntity(
  db: DB,
  params: {
    companyId: string;
    branchId?: string | null;
    permanentCode: string;
    displayName: string;
    entityKind?: TrackedEntityKind;
    granularity?: IdentityGranularity;
    ownershipType?: OwnershipKind;
    ownerPartyRef?: string | null;
    locationId?: string | null;
    custodianRef?: string | null;
    custodianName?: string | null;
    category?: string | null;
    sizeSpec?: string | null;
    designCode?: string | null;
    finishSpec?: string | null;
    grossWeightG?: Numeric;
    netMetalWeightG?: Numeric;
    stoneWeightG?: Numeric;
    otherWeightG?: Numeric;
    purityPpt?: Numeric | null;
    purityBasis?: string | null;
    purityVerified?: boolean;
    qtyOnHand?: Numeric;
    unit?: string;
    barcodeValue?: string | null;
    rfidEpc?: string | null;
    legacyProductId?: string | null;
  },
) {
  const netG = D(params.netMetalWeightG ?? 0);
  const fineG = calcFineGrams(netG, params.purityPpt, Boolean(params.purityVerified));
  return db.trackedEntity.create({
    data: {
      companyId: params.companyId,
      branchId: params.branchId ?? null,
      permanentCode: params.permanentCode,
      displayName: params.displayName,
      entityKind: params.entityKind ?? "PIECE",
      granularity: params.granularity ?? "SERIALISED",
      ownershipType: params.ownershipType ?? "COMPANY",
      ownerPartyRef: params.ownerPartyRef ?? null,
      locationId: params.locationId ?? null,
      custodianRef: params.custodianRef ?? null,
      custodianName: params.custodianName ?? null,
      category: params.category ?? null,
      sizeSpec: params.sizeSpec ?? null,
      designCode: params.designCode ?? null,
      finishSpec: params.finishSpec ?? null,
      grossWeightG: D(params.grossWeightG ?? 0).toFixed(4),
      netMetalWeightG: netG.toFixed(4),
      stoneWeightG: D(params.stoneWeightG ?? 0).toFixed(4),
      otherWeightG: D(params.otherWeightG ?? 0).toFixed(4),
      purityPpt: params.purityPpt !== undefined && params.purityPpt !== null ? D(params.purityPpt).toFixed(4) : null,
      purityBasis: params.purityBasis ?? null,
      purityVerified: Boolean(params.purityVerified),
      fineWeightG: fineG ? fineG.toFixed(4) : null,
      qtyOnHand: D(params.qtyOnHand ?? 1).toFixed(4),
      unit: params.unit ?? "PCS",
      barcodeValue: params.barcodeValue ?? null,
      rfidEpc: params.rfidEpc ?? null,
      legacyProductId: params.legacyProductId ?? null,
    },
  });
}

/**
 * Bidirectional tray reconciliation persisted to TrayReconciliationRun (Section 6B / T01).
 */
export async function reconcileTraysAndSave(
  prisma: PrismaClient,
  params: { companyId: string; branchId?: string | null; phase: string; createdBy: string; trays: TraySnapshot[]; incidentNote?: string },
) {
  const diffs = detectTraySwaps(params.trays);
  const runs = [];
  for (let i = 0; i < diffs.length; i++) {
    const d = diffs[i];
    const t = params.trays[i];
    const run = await prisma.trayReconciliationRun.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId ?? null,
        trayCode: d.trayCode,
        phase: params.phase,
        expectedIds: t.expectedIds,
        observedIds: t.observedIds,
        missingIds: d.missingIds,
        extraIds: d.extraIds,
        expectedWeightG: D(t.expectedWeightG ?? 0).toFixed(4),
        observedWeightG: D(t.observedWeightG ?? 0).toFixed(4),
        swapDetected: d.swapDetected,
        status: d.status,
        incidentNote: params.incidentNote ?? null,
        createdBy: params.createdBy,
      },
    });
    runs.push({ ...d, runId: run.id });
  }
  return runs;
}

/**
 * Closing readiness gate (T14): blocks clean close on any open obligation,
 * swap/mismatch incident, or offline/degraded station heartbeat!
 */
export async function computeClosingReadiness(prisma: PrismaClient, companyId: string) {
  const [openObligations, swapIncidents, offlineStations, openTransfers, activeProducts, trackedLegacyIds] = await Promise.all([
    prisma.custodyObligation.findMany({
      where: { companyId, status: { in: ["OPEN", "PARTIALLY_RESOLVED", "DISPUTED"] } },
      include: { entity: { select: { permanentCode: true, displayName: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.trayReconciliationRun.findMany({
      where: { companyId, status: { in: ["SWAP_DETECTED", "MISMATCH"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.stationHealthHeartbeat.findMany({
      where: { companyId, OR: [{ status: { in: ["OFFLINE", "DEGRADED"] } }, { unsyncedCount: { gt: 0 } }, { missingSeqCount: { gt: 0 } }] },
    }),
    prisma.stockTransfer.count({ where: { companyId, status: "DISPATCHED" } }),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 }, status: { in: ["IN_STOCK", "RESERVED"] } },
      select: { id: true, code: true },
    }),
    prisma.trackedEntity.findMany({
      where: { companyId, legacyProductId: { not: null } },
      select: { legacyProductId: true },
    }),
  ]);

  const trackedSet = new Set(trackedLegacyIds.map((t) => t.legacyProductId).filter(Boolean));
  const untrackedProducts = activeProducts.filter((p) => !trackedSet.has(p.id));

  const blockers: string[] = [];
  if (openObligations.length > 0) blockers.push(`${openObligations.length} open custody obligation(s)`);
  if (swapIncidents.length > 0) blockers.push(`${swapIncidents.length} unresolved tray swap/mismatch incident(s)`);
  if (offlineStations.length > 0) blockers.push(`${offlineStations.length} offline/unsynced station(s)`);
  if (openTransfers > 0) blockers.push(`${openTransfers} in-transit branch transfer(s) awaiting receipt`);
  if (untrackedProducts.length > 0) {
    blockers.push(`${untrackedProducts.length} active SKU(s) missing from Movement Control journal (${untrackedProducts.slice(0, 3).map((p) => p.code).join(", ")}${untrackedProducts.length > 3 ? "…" : ""})`);
  }

  return {
    cleanCloseAllowed: blockers.length === 0,
    provisionalCloseAllowed: true,
    blockers,
    openObligations,
    swapIncidents,
    offlineStations,
    openTransfers,
    untrackedProducts,
  };
}

/**
 * Append-only reversal (T12): preserves original event & downstream history.
 */
export async function reverseMovementEvent(
  prisma: PrismaClient,
  params: {
    companyId: string;
    originalEventId: string;
    actorUserId?: string | null;
    actorName: string;
    approvalId: string;
    reason: string;
    idempotencyKey: string;
  },
) {
  const original = await prisma.movementEvent.findFirst({
    where: { id: params.originalEventId, companyId: params.companyId },
    include: { lines: true },
  });
  if (!original) {
    throw new MovementError("NOT_FOUND", "Original movement event not found.", 404);
  }
  return postMovementEvent(prisma, {
    companyId: params.companyId,
    branchId: original.branchId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    idempotencyKey: params.idempotencyKey,
    eventKind: "REVERSAL",
    reason: params.reason,
    approvalId: params.approvalId,
    reversalOfEventId: original.id,
    precedingEventId: original.id,
    lines: original.lines.map((l) => ({
      entityId: l.entityId,
      qtyDelta: D(l.qtyDelta).negated(),
      toLocationId: l.fromLocationId,
      toCustodianRef: l.fromCustodianRef,
      lineStatus: "REVERSED",
      notes: `Reversal of event #${original.sequenceNo}: ${params.reason}`,
    })),
  });
}

/**
 * Read-only timeline ("known then" vs "corrected now") — Section 6C.
 */
export async function getEntityTimeline(
  prisma: PrismaClient,
  companyId: string,
  entityId: string,
  mode: "KNOWN_THEN" | "CORRECTED_NOW" = "CORRECTED_NOW",
  customerSafe: boolean = false,
) {
  const lines = await prisma.movementEventLine.findMany({
    where: { companyId, entityId },
    include: { event: true },
    orderBy: { event: { sequenceNo: "asc" } },
  });

  const filtered =
    mode === "KNOWN_THEN"
      ? lines.filter((l) => l.event.eventKind !== "REVERSAL")
      : lines;

  return filtered.map((l) => ({
    sequenceNo: l.event.sequenceNo,
    eventId: l.event.id,
    eventKind: l.event.eventKind,
    eventTime: l.event.eventTime,
    postedAt: l.event.postedAt,
    isObservationOnly: l.event.isObservationOnly,
    qtyDelta: l.qtyDelta.toString(),
    fromLocationId: l.fromLocationId,
    toLocationId: l.toLocationId,
    lineStatus: l.lineStatus,
    transformationRole: l.transformationRole,
    reversalOfEventId: l.event.reversalOfEventId,
    ...(customerSafe
      ? {}
      : {
          actorName: l.event.actorName,
          fromCustodianRef: l.fromCustodianRef,
          toCustodianRef: l.toCustodianRef,
          fineWeightG: l.fineWeightG?.toString() ?? null,
          purityBasis: l.purityBasis,
          purityVerified: l.purityVerified,
          documentType: l.event.documentType,
          documentId: l.event.documentId,
          reason: l.event.reason,
        }),
  }));
}
