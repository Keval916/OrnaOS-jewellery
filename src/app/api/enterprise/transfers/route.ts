import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { canManageTransfers, allowedTransferTransition } from "@/lib/mission-safety";
import { randomUUID } from "node:crypto";

const branchSchema = z.object({
  action: z.literal("CREATE_BRANCH"),
  code: z.string().min(2).max(16),
  name: z.string().min(2),
  city: z.string().optional(),
  phone: z.string().optional(),
  isMain: z.boolean().optional(),
});

const transferSchema = z.object({
  action: z.literal("CREATE_TRANSFER"),
  fromBranchId: z.string().min(1),
  toBranchId: z.string().min(1),
  productCode: z.string().min(1),
  itemName: z.string().min(1),
  purityLabel: z.string().default("22K (916)"),
  qty: z.number().int().positive().default(1),
  grossWeightG: z.number().nonnegative(),
  netWeightG: z.number().nonnegative(),
  notes: z.string().optional(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["DISPATCHED", "RECEIVED", "CANCELLED"]),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [branches, transfers] = await Promise.all([
    prisma.branch.findMany({ where: { companyId, isActive: true }, orderBy: [{ isMain: "desc" }, { code: "asc" }] }),
    prisma.stockTransfer.findMany({
      where: { companyId },
      include: {
        fromBranch: { select: { code: true, name: true } },
        toBranch: { select: { code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return NextResponse.json({ branches, transfers });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageTransfers(session.user.role, hasModuleAccess(session.user, "SHOWROOM") || hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Manager access required" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);

  if (body?.action === "CREATE_BRANCH") {
    const parsed = branchSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const branch = await prisma.branch.create({
      data: {
        companyId: session.user.companyId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        city: parsed.data.city || null,
        phone: parsed.data.phone || null,
        isMain: Boolean(parsed.data.isMain),
      },
    });
    return NextResponse.json({ branch });
  }

  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.fromBranchId === parsed.data.toBranchId) {
    return NextResponse.json({ error: "Source and destination branch must differ" }, { status: 400 });
  }

  const branchCount = await prisma.branch.count({ where: {
    companyId: session.user.companyId, isActive: true,
    id: { in: [parsed.data.fromBranchId, parsed.data.toBranchId] },
  } });
  if (branchCount !== 2) return NextResponse.json({ error: "Both branches must be active and belong to this company" }, { status: 404 });
  if (D(parsed.data.netWeightG).gt(D(parsed.data.grossWeightG))) {
    return NextResponse.json({ error: "Net weight cannot exceed gross weight" }, { status: 400 });
  }
  const challanNo = `TRF-${new Date().getFullYear()}-${randomUUID()}`;

  const transfer = await prisma.stockTransfer.create({
    data: {
      companyId: session.user.companyId,
      challanNo,
      fromBranchId: parsed.data.fromBranchId,
      toBranchId: parsed.data.toBranchId,
      productCode: parsed.data.productCode.toUpperCase(),
      itemName: parsed.data.itemName,
      purityLabel: parsed.data.purityLabel,
      qty: parsed.data.qty,
      grossWeightG: D(parsed.data.grossWeightG).toFixed(4),
      netWeightG: D(parsed.data.netWeightG).toFixed(4),
      status: "DISPATCHED",
      dispatchedBy: session.user.name || session.user.email || "Staff",
      notes: parsed.data.notes || null,
    },
    include: {
      fromBranch: { select: { code: true, name: true } },
      toBranch: { select: { code: true, name: true } },
    },
  });
  return NextResponse.json({ transfer });
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageTransfers(session.user.role, hasModuleAccess(session.user, "SHOWROOM") || hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Manager access required" }, { status: 403 });
  }
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const current = await prisma.stockTransfer.findFirst({
    where: { id: parsed.data.id, companyId: session.user.companyId },
  });
  if (!current) return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
  if (current.status === "RECEIVED" && parsed.data.status === "RECEIVED") {
    return NextResponse.json({ transfer: current, duplicatePrevented: true });
  }
  if (!allowedTransferTransition(current.status, parsed.data.status)) {
    return NextResponse.json({ error: "Invalid transition. Dispatched stock requires a recorded return/reversal, not cancellation." }, { status: 409 });
  }
  const changed = await prisma.stockTransfer.updateMany({
    where: { id: current.id, companyId: session.user.companyId, status: "DISPATCHED" },
    data: { status: "RECEIVED", receivedBy: session.user.name || session.user.email || "Staff", receivedAt: new Date() },
  });
  if (changed.count !== 1) return NextResponse.json({ error: "Transfer status changed; refresh and retry" }, { status: 409 });
  const updated = await prisma.stockTransfer.findFirst({ where: { id: current.id, companyId: session.user.companyId },
    include: { fromBranch: { select: { code: true, name: true } }, toBranch: { select: { code: true, name: true } } } });
  return NextResponse.json({ transfer: updated });
}
