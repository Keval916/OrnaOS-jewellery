import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";
import { generateDocNo } from "@/lib/utils";
import { appendFinancialLedger, appendMetalLedger } from "@/lib/ledger";
import { requireApiPermission } from "@/lib/access";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "showroom.exchange_repairs.view");
  if (permissionDenied) return permissionDenied;

  const companyId = session.user.companyId;
  const [exchanges, orders, repairs] = await Promise.all([
    prisma.oldGoldExchange.findMany({
      where: { companyId },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.customerOrder.findMany({
      where: { companyId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { dueDate: "asc" },
      take: 50,
    }),
    prisma.repairOrder.findMany({
      where: { companyId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { dueDate: "asc" },
      take: 50,
    }),
  ]);

  return NextResponse.json({ exchanges, orders, repairs });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_OLD_GOLD"),
    customerId: z.string().optional().nullable(),
    itemDescription: z.string().min(2),
    grossWeightG: z.number().positive(),
    meltedPurityPct: z.number().positive().max(100),
    deductionPct: z.number().min(0).max(20).default(2),
    ratePerGram24k: z.number().positive(),
  }),
  z.object({
    action: z.literal("CREATE_CUSTOMER_ORDER"),
    customerId: z.string(),
    orderType: z.enum(["RETAIL", "WHOLESALE"]).default("RETAIL"),
    title: z.string().min(2),
    category: z.string().min(2),
    purityLabel: z.string().min(2),
    targetWeightG: z.number().positive(),
    quantity: z.number().int().min(1).default(1),
    estimatedPrice: z.number().positive(),
    advancePaid: z.number().min(0).default(0),
    dueDate: z.string(),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_ORDER_STATUS"),
    orderId: z.string(),
    status: z.enum(["CONFIRMED", "IN_PRODUCTION", "READY", "DELIVERED", "CANCELLED"]),
  }),
  z.object({
    action: z.literal("UPDATE_CUSTOMER_ORDER"),
    orderId: z.string(),
    title: z.string().min(2),
    purityLabel: z.string().min(2),
    targetWeightG: z.number().positive(),
    estimatedPrice: z.number().positive(),
    dueDate: z.string(),
  }),
  z.object({
    action: z.literal("DELETE_CUSTOMER_ORDER"),
    orderId: z.string(),
  }),
  z.object({
    action: z.literal("CREATE_REPAIR"),
    customerId: z.string(),
    itemDescription: z.string().min(2),
    issueNotes: z.string().min(2),
    receivedWeightG: z.number().positive(),
    estimatedCharge: z.number().min(0).default(0),
    dueDate: z.string(),
  }),
  z.object({
    action: z.literal("UPDATE_REPAIR_STATUS"),
    repairId: z.string(),
    status: z.enum(["RECEIVED", "IN_WORKSHOP", "READY", "DELIVERED"]),
    returnedWeightG: z.number().optional(),
    finalCharge: z.number().optional(),
  }),
  z.object({
    action: z.literal("DELETE_REPAIR"),
    repairId: z.string(),
  }),
]);

// Deny by default: an action missing from this map cannot be executed.
const ACTION_PERMISSIONS: Record<string, string[]> = {
  CREATE_OLD_GOLD: ["showroom.exchange_repairs.create"],
  CREATE_CUSTOMER_ORDER: ["showroom.exchange_repairs.create"],
  CREATE_REPAIR: ["showroom.exchange_repairs.create"],
  UPDATE_ORDER_STATUS: ["showroom.exchange_repairs.edit"],
  UPDATE_CUSTOMER_ORDER: ["showroom.exchange_repairs.edit"],
  UPDATE_REPAIR_STATUS: ["showroom.exchange_repairs.edit"],
  DELETE_CUSTOMER_ORDER: ["showroom.exchange_repairs.edit"],
  DELETE_REPAIR: ["showroom.exchange_repairs.edit"],
};

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const permissionDenied = requireApiPermission(session, ...(ACTION_PERMISSIONS[d.action] ?? []));
  if (permissionDenied) return permissionDenied;

  if (d.action === "CREATE_OLD_GOLD") {
    if (d.customerId && !(await prisma.customer.findFirst({ where: { id: d.customerId, companyId } }))) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    const effectivePct = Math.max(0, d.meltedPurityPct - d.deductionPct);
    const fineWt = toFineWeight(d.grossWeightG, effectivePct);
    const creditVal = fineWt.mul(D(d.ratePerGram24k)).toDecimalPlaces(2);

    const exchange = await prisma.$transaction(async (tx) => {
      const count = await tx.oldGoldExchange.count({ where: { companyId } });
      const exchangeNo = generateDocNo("OGX", count + 1);
      const ex = await tx.oldGoldExchange.create({
        data: {
          companyId,
          exchangeNo,
          customerId: d.customerId || null,
          itemDescription: d.itemDescription,
          grossWeightG: D(d.grossWeightG).toFixed(4),
          meltedPurityPct: D(d.meltedPurityPct).toFixed(4),
          deductionPct: D(d.deductionPct).toFixed(4),
          fineWeightG: fineWt.toFixed(4),
          ratePerGram24k: D(d.ratePerGram24k).toFixed(2),
          creditValue: creditVal.toFixed(2),
          receivedBy: session.user.name || "Staff",
        },
      });
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "OLD_GOLD",
        direction: "IN",
        purityLabel: `${effectivePct.toFixed(1)}% Melted`,
        purityPct: effectivePct,
        grossWeightG: d.grossWeightG,
        referenceType: "OLD_GOLD",
        referenceId: ex.id,
        description: `Old gold intake ${exchangeNo}: ${d.itemDescription}`,
        idempotencyKey: `ogx-standalone-${ex.id}`,
        createdBy: session.user.name || "Staff",
      });
      return ex;
    });
    return NextResponse.json({ exchange });
  }

  if (d.action === "CREATE_CUSTOMER_ORDER") {
    const customer = await prisma.customer.findFirst({ where: { id: d.customerId, companyId }, select: { id: true } });
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const order = await prisma.$transaction(async (tx) => {
      const count = await tx.customerOrder.count({ where: { companyId } });
      const orderNo = generateDocNo("ORD", count + 1);
      const created = await tx.customerOrder.create({
        data: {
          companyId,
          orderNo,
          orderType: d.orderType,
          customerId: d.customerId,
          title: d.title,
          category: d.category,
          purityLabel: d.purityLabel,
          targetWeightG: D(d.targetWeightG).toFixed(4),
          quantity: d.quantity,
          estimatedPrice: D(d.estimatedPrice).toFixed(2),
          advancePaid: D(d.advancePaid).toFixed(2),
          dueDate: new Date(d.dueDate),
          notes: d.notes,
          createdBy: session.user.name || "Staff",
        },
      });
      if (d.advancePaid > 0) {
        await appendFinancialLedger(tx, {
          companyId,
          accountName: "CASH",
          direction: "IN",
          amount: d.advancePaid,
          paymentMode: "CASH",
          referenceType: "ORDER_ADVANCE",
          referenceId: created.id,
          description: `Advance on Customer Order ${orderNo}`,
          idempotencyKey: `ord-adv-${created.id}`,
          createdBy: session.user.name || "Staff",
        });
      }
      return created;
    });
    return NextResponse.json({ order });
  }

  if (d.action === "UPDATE_ORDER_STATUS") {
    const existing = await prisma.customerOrder.findFirst({ where: { id: d.orderId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    const order = await prisma.customerOrder.update({
      where: { id: d.orderId },
      data: { status: d.status },
    });
    return NextResponse.json({ order });
  }

  if (d.action === "UPDATE_CUSTOMER_ORDER") {
    const existing = await prisma.customerOrder.findFirst({ where: { id: d.orderId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    const order = await prisma.customerOrder.update({
      where: { id: d.orderId },
      data: {
        title: d.title,
        purityLabel: d.purityLabel,
        targetWeightG: D(d.targetWeightG).toFixed(4),
        estimatedPrice: D(d.estimatedPrice).toFixed(2),
        dueDate: new Date(d.dueDate),
      },
    });
    return NextResponse.json({ order });
  }

  if (d.action === "DELETE_CUSTOMER_ORDER") {
    const existing = await prisma.customerOrder.findFirst({ where: { id: d.orderId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    await prisma.customerOrder.delete({ where: { id: d.orderId } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "DELETE_REPAIR") {
    const existing = await prisma.repairOrder.findFirst({ where: { id: d.repairId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Repair not found" }, { status: 404 });
    await prisma.repairOrder.delete({ where: { id: d.repairId } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "CREATE_REPAIR") {
    const customer = await prisma.customer.findFirst({ where: { id: d.customerId, companyId }, select: { id: true } });
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    const count = await prisma.repairOrder.count({ where: { companyId } });
    const repairNo = generateDocNo("REP", count + 1);
    const repair = await prisma.repairOrder.create({
      data: {
        companyId,
        repairNo,
        customerId: d.customerId,
        itemDescription: d.itemDescription,
        issueNotes: d.issueNotes,
        receivedWeightG: D(d.receivedWeightG).toFixed(4),
        estimatedCharge: D(d.estimatedCharge).toFixed(2),
        dueDate: new Date(d.dueDate),
        createdBy: session.user.name || "Staff",
      },
    });
    return NextResponse.json({ repair });
  }

  if (d.action === "UPDATE_REPAIR_STATUS") {
    const existing = await prisma.repairOrder.findFirst({ where: { id: d.repairId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Repair not found" }, { status: 404 });
    const repair = await prisma.repairOrder.update({
      where: { id: d.repairId },
      data: {
        status: d.status,
        ...(d.returnedWeightG !== undefined ? { returnedWeightG: D(d.returnedWeightG).toFixed(4) } : {}),
        ...(d.finalCharge !== undefined ? { finalCharge: D(d.finalCharge).toFixed(2) } : {}),
      },
    });
    return NextResponse.json({ repair });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
