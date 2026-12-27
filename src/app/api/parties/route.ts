import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { generateDocNo } from "@/lib/utils";
import { appendFinancialLedger, writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const [customers, suppliers, payments, company] = await Promise.all([
    prisma.customer.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.supplier.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.paymentRecord.findMany({
      where: { companyId },
      include: { customer: { select: { name: true } }, supplier: { select: { name: true } } },
      orderBy: { paidAt: "desc" },
      take: 50,
    }),
    prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } }),
  ]);

  return NextResponse.json({ customers, suppliers, payments, defaultGstPct: Number(company?.defaultGstPct ?? 3) });
}

const customerPriceRulesSchema = z.object({
  priceList: z.enum(["SHOWROOM", "WORKSHOP"]).nullable().optional(),
  makingDiscountPct: z.number().min(0).max(100).nullable().optional(),
  makingOverrideType: z.enum(["PER_GRAM", "FIXED", "PERCENTAGE"]).nullable().optional(),
  makingOverrideVal: z.number().min(0).nullable().optional(),
  wastageOverridePct: z.number().min(0).max(100).nullable().optional(),
  rateAdjustmentPerGram: z.number().min(-100000).max(100000).nullable().optional(),
  gstOverridePct: z.number().min(0).max(28).nullable().optional(),
}).superRefine((rules, ctx) => {
  if (rules.makingOverrideType && (rules.makingOverrideVal === null || rules.makingOverrideVal === undefined)) {
    ctx.addIssue({ code: "custom", message: "Making override needs a value", path: ["makingOverrideVal"] });
  }
  if (rules.makingOverrideType === "PERCENTAGE" && (rules.makingOverrideVal ?? 0) > 100) {
    ctx.addIssue({ code: "custom", message: "Percentage making override cannot exceed 100", path: ["makingOverrideVal"] });
  }
}).optional();

/** Maps validated price rules to Customer columns. undefined = leave unchanged, null = clear. */
function priceRuleData(rules: z.infer<typeof customerPriceRulesSchema>) {
  const data: Record<string, string | null> = {};
  if (!rules) return data;
  if (rules.priceList !== undefined) data.priceList = rules.priceList;
  if (rules.makingDiscountPct !== undefined) data.makingDiscountPct = rules.makingDiscountPct === null ? null : String(rules.makingDiscountPct);
  if (rules.makingOverrideType !== undefined) data.makingOverrideType = rules.makingOverrideType;
  if (rules.makingOverrideVal !== undefined) data.makingOverrideVal = rules.makingOverrideVal === null ? null : String(rules.makingOverrideVal);
  if (rules.wastageOverridePct !== undefined) data.wastageOverridePct = rules.wastageOverridePct === null ? null : String(rules.wastageOverridePct);
  if (rules.rateAdjustmentPerGram !== undefined) data.rateAdjustmentPerGram = rules.rateAdjustmentPerGram === null ? null : String(rules.rateAdjustmentPerGram);
  if (rules.gstOverridePct !== undefined) data.gstOverridePct = rules.gstOverridePct === null ? null : String(rules.gstOverridePct);
  return data;
}

const validPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-+()]/g, ""))
  .refine(
    (digits) => {
      const clean = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
      return /^[1-9]\d{9}$/.test(clean) && !/^0+$/.test(clean) && !/^(\d)\1{9}$/.test(clean);
    },
    { message: "Enter a valid 10-digit mobile number (cannot start with 0 or repeat digits)." },
  );

const partyActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_CUSTOMER"),
    name: z.string().min(2),
    phone: validPhoneSchema,
    city: z.string().optional(),
    address: z.string().optional(),
    gstNumber: z.string().optional(),
    priceRules: customerPriceRulesSchema,
  }),
  z.object({
    action: z.literal("UPDATE_CUSTOMER"),
    id: z.string(),
    name: z.string().min(2),
    phone: validPhoneSchema,
    city: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    gstNumber: z.string().optional().nullable(),
    /** Omit to leave price rules unchanged; send null for a field to clear it. */
    priceRules: customerPriceRulesSchema,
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

  if (d.action === "CREATE_CUSTOMER") {
    const customer = await prisma.customer.create({
      data: { companyId, name: d.name, phone: d.phone, city: d.city, address: d.address, gstNumber: d.gstNumber, ...priceRuleData(d.priceRules) },
    });
    return NextResponse.json({ customer });
  }

  if (d.action === "UPDATE_CUSTOMER") {
    const existing = await prisma.customer.findFirst({ where: { id: d.id, companyId } });
    if (!existing) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    const customer = await prisma.customer.update({
      where: { id: d.id },
      data: { name: d.name, phone: d.phone, city: d.city ?? null, address: d.address ?? null, gstNumber: d.gstNumber ?? null, ...priceRuleData(d.priceRules) },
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
