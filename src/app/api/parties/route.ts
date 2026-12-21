import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { generateDocNo } from "@/lib/utils";
import { appendFinancialLedger, writeAuditLog } from "@/lib/ledger";
import { requireApiPermission } from "@/lib/access";
import { can } from "@/lib/permissions";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "showroom.parties.view", "sales.pos.view");
  if (permissionDenied) return permissionDenied;

  const companyId = session.user.companyId;
  const [customers, suppliers, payments] = await Promise.all([
    prisma.customer.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.supplier.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.paymentRecord.findMany({
      where: { companyId },
      include: { customer: { select: { name: true } }, supplier: { select: { name: true } } },
      orderBy: { paidAt: "desc" },
      take: 50,
    }),
  ]);

  // Field-level control: without view_contact, phone/email/address are hidden.
  const showContact = can(session.permissions, "showroom.parties.view_contact");
  const mask = <T extends { phone?: string | null; email?: string | null; address?: string | null }>(row: T): T =>
    showContact ? row : { ...row, phone: row.phone ? "xxxxxx" : row.phone, email: null, address: null };

  return NextResponse.json({ customers: customers.map(mask), suppliers: suppliers.map(mask), payments });
}

const partyActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_CUSTOMER"),
    name: z.string().min(2),
    phone: z.string().min(6),
    city: z.string().optional(),
    address: z.string().optional(),
    gstNumber: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_CUSTOMER"),
    id: z.string(),
    name: z.string().min(2),
    phone: z.string().min(6),
    city: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    gstNumber: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_CUSTOMER"),
    id: z.string(),
  }),
  z.object({
    action: z.literal("CREATE_SUPPLIER"),
    name: z.string().min(2),
    phone: z.string().min(6),
    city: z.string().optional(),
    address: z.string().optional(),
    gstNumber: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_SUPPLIER"),
    id: z.string(),
    name: z.string().min(2),
    phone: z.string().min(6),
    city: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    gstNumber: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_SUPPLIER"),
    id: z.string(),
  }),
  z.object({
    action: z.literal("RECORD_PAYMENT"),
    direction: z.enum(["IN", "OUT"]),
    partyType: z.enum(["CUSTOMER", "SUPPLIER", "KARIGAR", "EXPENSE"]),
    customerId: z.string().optional().nullable(),
    supplierId: z.string().optional().nullable(),
    amount: z.number().positive(),
    paymentMode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]),
    referenceNote: z.string().optional(),
  }),
]);

// Deny by default: an action missing from this map cannot be executed.
const ACTION_PERMISSIONS: Record<string, string[]> = {
  CREATE_CUSTOMER: ["showroom.parties.create", "sales.pos.create"],
  UPDATE_CUSTOMER: ["showroom.parties.edit"],
  DELETE_CUSTOMER: ["showroom.parties.delete"],
  CREATE_SUPPLIER: ["showroom.parties.create"],
  UPDATE_SUPPLIER: ["showroom.parties.edit"],
  DELETE_SUPPLIER: ["showroom.parties.delete"],
  RECORD_PAYMENT: ["showroom.parties.edit"],
};

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = partyActionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const permissionDenied = requireApiPermission(session, ...(ACTION_PERMISSIONS[d.action] ?? []));
  if (permissionDenied) return permissionDenied;

  if (d.action === "CREATE_CUSTOMER") {
    const customer = await prisma.customer.create({
      data: { companyId, name: d.name, phone: d.phone, city: d.city, address: d.address, gstNumber: d.gstNumber },
    });
    return NextResponse.json({ customer });
  }

  if (d.action === "UPDATE_CUSTOMER") {
    const existing = await prisma.customer.findFirst({ where: { id: d.id, companyId } });
    if (!existing) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    const customer = await prisma.customer.update({
      where: { id: d.id },
      data: { name: d.name, phone: d.phone, city: d.city ?? null, address: d.address ?? null, gstNumber: d.gstNumber ?? null },
    });
    return NextResponse.json({ customer });
  }

  if (d.action === "DELETE_CUSTOMER") {
    const existing = await prisma.customer.findFirst({
      where: { id: d.id, companyId },
      include: { sales: { take: 1 }, orders: { take: 1 }, repairs: { take: 1 } },
    });
    if (!existing) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    if (existing.sales.length || existing.orders.length || existing.repairs.length) {
      return NextResponse.json({ error: `Cannot delete ${existing.name}: linked to existing sales, orders, or repairs.` }, { status: 400 });
    }
    await prisma.customer.delete({ where: { id: d.id } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "CREATE_SUPPLIER") {
    const supplier = await prisma.supplier.create({
      data: { companyId, name: d.name, phone: d.phone, city: d.city, address: d.address, gstNumber: d.gstNumber },
    });
    return NextResponse.json({ supplier });
  }

  if (d.action === "UPDATE_SUPPLIER") {
    const existing = await prisma.supplier.findFirst({ where: { id: d.id, companyId } });
    if (!existing) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    const supplier = await prisma.supplier.update({
      where: { id: d.id },
      data: { name: d.name, phone: d.phone, city: d.city ?? null, address: d.address ?? null, gstNumber: d.gstNumber ?? null },
    });
    return NextResponse.json({ supplier });
  }

  if (d.action === "DELETE_SUPPLIER") {
    const existing = await prisma.supplier.findFirst({
      where: { id: d.id, companyId },
      include: { purchases: { take: 1 } },
    });
    if (!existing) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    if (existing.purchases.length) {
      return NextResponse.json({ error: `Cannot delete ${existing.name}: linked to existing purchases.` }, { status: 400 });
    }
    await prisma.supplier.delete({ where: { id: d.id } });
    return NextResponse.json({ ok: true });
  }

  if (d.customerId && !(await prisma.customer.findFirst({ where: { id: d.customerId, companyId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  }
  if (d.supplierId && !(await prisma.supplier.findFirst({ where: { id: d.supplierId, companyId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  }

  const payment = await prisma.$transaction(async (tx) => {
    const count = await tx.paymentRecord.count({ where: { companyId } });
    const receiptNo = generateDocNo("PAY", count + 1);
    const created = await tx.paymentRecord.create({
      data: {
        companyId,
        receiptNo,
        direction: d.direction,
        partyType: d.partyType,
        customerId: d.customerId || null,
        supplierId: d.supplierId || null,
        amount: D(d.amount).toFixed(2),
        paymentMode: d.paymentMode,
        referenceNote: d.referenceNote,
        createdBy: session.user.name || "Staff",
      },
    });

    if (d.customerId && d.direction === "IN") {
      await tx.customer.update({
        where: { id: d.customerId },
        data: { balanceDue: { decrement: d.amount } },
      });
    }
    if (d.supplierId && d.direction === "OUT") {
      await tx.supplier.update({
        where: { id: d.supplierId },
        data: { balancePayable: { decrement: d.amount } },
      });
    }

    await appendFinancialLedger(tx, {
      companyId,
      accountName: d.paymentMode,
      direction: d.direction,
      amount: d.amount,
      paymentMode: d.paymentMode,
      referenceType: "PAYMENT",
      referenceId: created.id,
      description: `${d.partyType} ${d.direction === "IN" ? "Receipt" : "Payout"} ${receiptNo}`,
      idempotencyKey: `pay-${created.id}`,
      createdBy: session.user.name || "Staff",
    });

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "RECORD_PAYMENT",
      entityType: "PaymentRecord",
      entityId: created.id,
      summary: `Recorded ${d.direction} payment ${receiptNo} for INR ${d.amount}`,
    });

    return created;
  });

  return NextResponse.json({ payment });
}
