import { NextResponse } from "next/server";
import { StoneMovementType, StoneStatus } from "@prisma/client";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const receiptSchema = z.object({
  action: z.literal("RECEIVE_STONE"),
  stoneNo: z.string().trim().min(1).max(40),
  stoneType: z.enum(["DIAMOND", "GEMSTONE", "OTHER"]).default("DIAMOND"),
  sourceType: z.enum(["PURCHASE", "MEMO", "CUSTOMER", "OPENING_BALANCE"]),
  carat: z.number().positive().max(1000),
  certificateNo: z.string().trim().max(80).optional(),
  shape: z.string().trim().max(40).optional(),
  colorGrade: z.string().trim().max(30).optional(),
  clarityGrade: z.string().trim().max(30).optional(),
  cutGrade: z.string().trim().max(40).optional(),
  labName: z.string().trim().max(80).optional(),
  lotNo: z.string().trim().max(80).optional(),
  customerId: z.string().trim().min(1).optional(),
  supplierId: z.string().trim().min(1).optional(),
  branchId: z.string().trim().min(1).optional(),
  costInr: z.number().min(0).max(999999999999),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
});

const moveSchema = z.object({
  action: z.literal("MOVE_STONE"),
  stoneId: z.string().min(1),
  movementType: z.enum([
    "JOB_ISSUE",
    "JOB_RETURN",
    "STONE_SET",
    "MEMO_OUT",
    "MEMO_RETURN",
    "SALE",
    "LOSS",
    "SUPPLIER_RETURN",
    "BRANCH_TRANSFER",
  ]),
  jobCardId: z.string().trim().min(1).optional(),
  branchId: z.string().trim().min(1).optional(),
  supplierId: z.string().trim().min(1).optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
});

type MoveType = z.infer<typeof moveSchema>["movementType"];

const movementRules: Record<MoveType, { from: StoneStatus[]; to: StoneStatus; requiresJob?: boolean }> = {
  JOB_ISSUE: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED], to: StoneStatus.WITH_KARIGAR, requiresJob: true },
  JOB_RETURN: { from: [StoneStatus.WITH_KARIGAR], to: StoneStatus.RETURNED, requiresJob: true },
  STONE_SET: { from: [StoneStatus.WITH_KARIGAR], to: StoneStatus.SET, requiresJob: true },
  MEMO_OUT: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED], to: StoneStatus.ON_MEMO },
  MEMO_RETURN: { from: [StoneStatus.ON_MEMO], to: StoneStatus.RETURNED },
  SALE: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED, StoneStatus.SET], to: StoneStatus.SOLD },
  LOSS: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED, StoneStatus.WITH_KARIGAR], to: StoneStatus.LOST },
  SUPPLIER_RETURN: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED, StoneStatus.ON_MEMO], to: StoneStatus.RETURNED_TO_SUPPLIER },
  BRANCH_TRANSFER: { from: [StoneStatus.AVAILABLE, StoneStatus.RETURNED, StoneStatus.ON_MEMO], to: StoneStatus.AVAILABLE },
};

function canManageStones(role: string) {
  return ["SUPERADMIN", "OWNER", "MANAGER"].includes(role);
}

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  if (!canManageStones(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager access is required" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status");
  const validStatus = status && Object.values(StoneStatus).includes(status as StoneStatus)
    ? (status as StoneStatus)
    : undefined;
  const companyId = session.user.companyId;

  const [stones, suppliers, customers, branches, jobCards] = await Promise.all([
    prisma.stone.findMany({
      where: {
        companyId,
        ...(validStatus ? { currentStatus: validStatus } : {}),
        ...(q ? {
          OR: [
            { stoneNo: { contains: q, mode: "insensitive" } },
            { certificateNo: { contains: q, mode: "insensitive" } },
            { labName: { contains: q, mode: "insensitive" } },
            { lotNo: { contains: q, mode: "insensitive" } },
            { shape: { contains: q, mode: "insensitive" } },
          ],
        } : {}),
      },
      include: {
        supplier: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true } },
        currentJobCard: { select: { id: true, jobCardNo: true } },
        movements: {
          orderBy: { createdAt: "desc" },
          take: 10,
          include: {
            jobCard: { select: { id: true, jobCardNo: true } },
            recordedBy: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.supplier.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.customer.findMany({ where: { companyId }, select: { id: true, name: true, phone: true }, orderBy: { name: "asc" }, take: 500 }),
    prisma.branch.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
    prisma.jobCard.findMany({
      where: { companyId, currentStage: { not: "COMPLETED" } },
      select: { id: true, jobCardNo: true },
      orderBy: { dueDate: "asc" },
      take: 200,
    }),
  ]);

  return NextResponse.json({ stones, suppliers, customers, branches, jobCards });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  if (!canManageStones(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager access is required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = z.discriminatedUnion("action", [receiptSchema, moveSchema]).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const recordedById = session.user.id;

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (parsed.data.action === "RECEIVE_STONE") {
        const data = parsed.data;
        const movementType = {
          PURCHASE: StoneMovementType.PURCHASE_RECEIPT,
          MEMO: StoneMovementType.MEMO_RECEIPT,
          CUSTOMER: StoneMovementType.CUSTOMER_RECEIPT,
          OPENING_BALANCE: StoneMovementType.OPENING_BALANCE,
        }[data.sourceType];
        if (data.idempotencyKey) {
          const previous = await tx.stoneMovement.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
          if (previous) {
            if (previous.companyId !== companyId || previous.movementType !== movementType) throw new Error("IDEMPOTENCY_CONFLICT");
            return { stoneId: previous.stoneId, replayed: true };
          }
        }

        if (data.sourceType === "MEMO" && !data.supplierId) throw new Error("SUPPLIER_REQUIRED");
        if (data.supplierId && !await tx.supplier.findFirst({ where: { id: data.supplierId, companyId }, select: { id: true } })) {
          throw new Error("SUPPLIER_NOT_FOUND");
        }
        if (data.sourceType === "CUSTOMER" && !data.customerId) throw new Error("CUSTOMER_REQUIRED");
        if (data.sourceType !== "CUSTOMER" && data.customerId) throw new Error("CUSTOMER_SOURCE_MISMATCH");
        if (data.customerId && !await tx.customer.findFirst({ where: { id: data.customerId, companyId }, select: { id: true } })) {
          throw new Error("CUSTOMER_NOT_FOUND");
        }
        if (data.branchId && !await tx.branch.findFirst({ where: { id: data.branchId, companyId }, select: { id: true } })) {
          throw new Error("BRANCH_NOT_FOUND");
        }

        const initialStatus = data.sourceType === "MEMO" ? StoneStatus.ON_MEMO : StoneStatus.AVAILABLE;

        const stone = await tx.stone.create({
          data: {
            companyId,
            stoneNo: data.stoneNo,
            stoneType: data.stoneType,
            sourceType: data.sourceType,
            ownershipType: data.sourceType === "CUSTOMER" ? "CUSTOMER" : "BUSINESS",
            customerId: data.customerId || null,
            carat: data.carat.toFixed(4),
            certificateNo: data.certificateNo || null,
            shape: data.shape || null,
            colorGrade: data.colorGrade || null,
            clarityGrade: data.clarityGrade || null,
            cutGrade: data.cutGrade || null,
            labName: data.labName || null,
            lotNo: data.lotNo || null,
            supplierId: data.supplierId || null,
            branchId: data.branchId || null,
            costInr: data.costInr.toFixed(2),
            currentStatus: initialStatus,
            notes: data.notes || null,
            createdBy: recordedById,
          },
        });

        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType,
            toStatus: initialStatus,
            toBranchId: data.branchId || null,
            supplierId: data.supplierId || null,
            customerId: data.customerId || null,
            costInr: data.costInr.toFixed(2),
            reference: data.reference || null,
            notes: data.notes || null,
            recordedById,
            idempotencyKey: data.idempotencyKey,
          },
        });
        await writeAuditLog(tx, {
          companyId,
          userId: recordedById,
          action: "STONE_RECEIVED",
          entityType: "Stone",
          entityId: stone.id,
          summary: `Received stone ${stone.stoneNo} (${stone.carat.toString()} ct)`,
          metadata: { sourceType: data.sourceType, initialStatus },
        });
        return { stoneId: stone.id, replayed: false };
      }

      const data = parsed.data;
      if (data.idempotencyKey) {
        const previous = await tx.stoneMovement.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
        if (previous) {
          if (previous.companyId !== companyId || previous.stoneId !== data.stoneId || previous.movementType !== data.movementType) {
            throw new Error("IDEMPOTENCY_CONFLICT");
          }
          return { stoneId: previous.stoneId, replayed: true };
        }
      }

      const stone = await tx.stone.findFirst({ where: { id: data.stoneId, companyId } });
      if (!stone) throw new Error("STONE_NOT_FOUND");

      const rule = movementRules[data.movementType];
      if (!rule.from.includes(stone.currentStatus)) throw new Error("INVALID_STONE_TRANSITION");
      if (rule.requiresJob && !data.jobCardId) throw new Error("JOB_CARD_REQUIRED");
      if (["JOB_RETURN", "STONE_SET"].includes(data.movementType) && data.jobCardId !== stone.currentJobCardId) {
        throw new Error("JOB_CARD_MISMATCH");
      }
      if (data.movementType === "LOSS" && stone.currentStatus === StoneStatus.WITH_KARIGAR && data.jobCardId !== stone.currentJobCardId) {
        throw new Error("JOB_CARD_MISMATCH");
      }
      if (data.movementType === "LOSS" && !data.notes) throw new Error("LOSS_REASON_REQUIRED");
      if (data.movementType === "SALE" && stone.ownershipType !== "BUSINESS") throw new Error("CUSTOMER_STONE_CANNOT_SELL");
      if (data.movementType === "MEMO_OUT" && !data.supplierId) throw new Error("SUPPLIER_REQUIRED");

      if (data.jobCardId && !await tx.jobCard.findFirst({
        where: { id: data.jobCardId, companyId, currentStage: { not: "COMPLETED" } },
        select: { id: true },
      })) throw new Error("JOB_CARD_NOT_FOUND");

      const nextBranchId = data.movementType === "BRANCH_TRANSFER" ? data.branchId : stone.branchId;
      if (data.movementType === "BRANCH_TRANSFER") {
        if (!data.branchId) throw new Error("BRANCH_REQUIRED");
        if (data.branchId === stone.branchId) throw new Error("SAME_BRANCH");
      }
      if (nextBranchId && !await tx.branch.findFirst({ where: { id: nextBranchId, companyId, isActive: true }, select: { id: true } })) {
        throw new Error("BRANCH_NOT_FOUND");
      }

      let supplierId = ["MEMO_RETURN", "SUPPLIER_RETURN"].includes(data.movementType)
        ? data.supplierId || stone.supplierId
        : data.supplierId || null;
      if (data.movementType === "MEMO_RETURN" && !supplierId) throw new Error("SUPPLIER_REQUIRED");
      if (data.movementType === "SUPPLIER_RETURN") {
        if (stone.ownershipType !== "BUSINESS") throw new Error("CUSTOMER_STONE_CANNOT_RETURN_TO_SUPPLIER");
        supplierId = supplierId || stone.supplierId;
        if (!supplierId) throw new Error("SUPPLIER_REQUIRED");
      }
      if (supplierId && !await tx.supplier.findFirst({ where: { id: supplierId, companyId }, select: { id: true } })) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }

      const nextJobCardId = data.movementType === "JOB_ISSUE"
        ? data.jobCardId!
        : ["JOB_RETURN", "SALE", "LOSS", "SUPPLIER_RETURN"].includes(data.movementType)
          ? null
          : stone.currentJobCardId;
      const nextStatus = data.movementType === "BRANCH_TRANSFER" ? stone.currentStatus : rule.to;
      const updated = await tx.stone.updateMany({
        where: {
          id: stone.id,
          companyId,
          currentStatus: stone.currentStatus,
          currentJobCardId: stone.currentJobCardId,
          branchId: stone.branchId,
        },
        data: {
          currentStatus: nextStatus,
          currentJobCardId: nextJobCardId,
          branchId: nextBranchId,
        },
      });
      if (updated.count !== 1) throw new Error("STONE_CHANGED_RETRY");

      const jobCardId = data.movementType === "JOB_ISSUE"
        ? data.jobCardId
        : ["JOB_RETURN", "STONE_SET"].includes(data.movementType)
          ? data.jobCardId
          : stone.currentJobCardId;
      await tx.stoneMovement.create({
        data: {
          companyId,
          stoneId: stone.id,
          movementType: data.movementType,
          fromStatus: stone.currentStatus,
          toStatus: nextStatus,
          fromBranchId: stone.branchId,
          toBranchId: nextBranchId,
          supplierId,
          jobCardId,
          reference: data.reference || null,
          notes: data.notes || null,
          recordedById,
          idempotencyKey: data.idempotencyKey,
        },
      });
      await writeAuditLog(tx, {
        companyId,
        userId: recordedById,
        action: "STONE_MOVED",
        entityType: "Stone",
        entityId: stone.id,
        summary: `${stone.stoneNo}: ${stone.currentStatus} → ${nextStatus}`,
        metadata: { movementType: data.movementType, jobCardId, fromBranchId: stone.branchId, toBranchId: nextBranchId },
      });
      return { stoneId: stone.id, replayed: false };
    });

    return NextResponse.json(result, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      IDEMPOTENCY_CONFLICT: "This request key was already used for a different company.",
      SUPPLIER_NOT_FOUND: "Supplier not found in this company.",
        CUSTOMER_NOT_FOUND: "Customer not found in this company.",
        CUSTOMER_REQUIRED: "Select the customer who owns this stone.",
        CUSTOMER_SOURCE_MISMATCH: "Customer ownership is valid only for a customer-stone receipt.",
      BRANCH_NOT_FOUND: "Branch not found or inactive in this company.",
      STONE_NOT_FOUND: "Stone not found in this company.",
      INVALID_STONE_TRANSITION: "This movement is not valid for the stone's current status.",
      JOB_CARD_REQUIRED: "Select a job card for this movement.",
      JOB_CARD_MISMATCH: "The selected job card does not match the stone's active job.",
      JOB_CARD_NOT_FOUND: "Open job card not found in this company.",
      LOSS_REASON_REQUIRED: "Add a reason before recording a missing or lost stone.",
      BRANCH_REQUIRED: "Select a destination branch.",
      SAME_BRANCH: "Choose a different destination branch.",
      SUPPLIER_REQUIRED: "Select the supplier receiving this return.",
      CUSTOMER_STONE_CANNOT_SELL: "A customer-owned stone cannot be recorded as a business sale.",
      CUSTOMER_STONE_CANNOT_RETURN_TO_SUPPLIER: "A customer-owned stone cannot be returned to a business supplier.",
      STONE_CHANGED_RETRY: "The stone changed in another request. Reload and try again.",
    };
    if (message in messages) return NextResponse.json({ error: messages[message] }, { status: message === "STONE_NOT_FOUND" || message === "JOB_CARD_NOT_FOUND" || message === "SUPPLIER_NOT_FOUND" || message === "BRANCH_NOT_FOUND" ? 404 : 409 });
      if (message in messages) return NextResponse.json({ error: messages[message] }, { status: ["STONE_NOT_FOUND", "JOB_CARD_NOT_FOUND", "SUPPLIER_NOT_FOUND", "CUSTOMER_NOT_FOUND", "BRANCH_NOT_FOUND"].includes(message) ? 404 : 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Stone number or request key already exists." }, { status: 409 });
    }
    console.error("Stone inventory operation failed:", error);
    return NextResponse.json({ error: "Unable to save the stone movement." }, { status: 500 });
  }
}