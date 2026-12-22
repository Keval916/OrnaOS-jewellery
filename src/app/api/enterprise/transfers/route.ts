import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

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
  const body = await req.json();

  if (body?.action === "CREATE_BRANCH") {
    const parsed = branchSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    const code = parsed.data.code.toUpperCase();
    try {
      const branch = await prisma.branch.create({
        data: {
          companyId: session.user.companyId,
          code,
          name: parsed.data.name,
          city: parsed.data.city || null,
          phone: parsed.data.phone || null,
          isMain: Boolean(parsed.data.isMain),
        },
      });
      return NextResponse.json({ branch });
    } catch (err) {
      // Unique (companyId, code) violation: report it as a conflict instead of a server error.
      if ((err as { code?: string })?.code === "P2002") {
        return NextResponse.json({ error: `Branch code ${code} already exists` }, { status: 409 });
      }
      throw err;
    }
  }

  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.fromBranchId === parsed.data.toBranchId) {
    return NextResponse.json({ error: "Source and destination branch must differ" }, { status: 400 });
  }

  const count = await prisma.stockTransfer.count({ where: { companyId: session.user.companyId } });
  const challanNo = `TRF-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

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
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const updated = await prisma.stockTransfer.update({
    where: { id: parsed.data.id, companyId: session.user.companyId },
    data: {
      status: parsed.data.status,
      ...(parsed.data.status === "RECEIVED"
        ? { receivedBy: session.user.name || session.user.email || "Staff", receivedAt: new Date() }
        : {}),
    },
    include: {
      fromBranch: { select: { code: true, name: true } },
      toBranch: { select: { code: true, name: true } },
    },
  });
  return NextResponse.json({ transfer: updated });
}
