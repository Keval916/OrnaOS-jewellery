import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { appendFinancialLedger, writeAuditLog } from "@/lib/ledger";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Financial and audit records require an authorized role" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed for this installation" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month"); // YYYY-MM
  const fromParam = searchParams.get("from"); // YYYY-MM-DD
  const toParam = searchParams.get("to"); // YYYY-MM-DD

  let dateClause: { gte?: Date; lte?: Date } | undefined;
  let periodLabel = "All Time";
  if (fromParam || toParam) {
    const gte = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const lte = toParam ? new Date(`${toParam}T23:59:59.999Z`) : undefined;
    dateClause = {
      ...(gte && !Number.isNaN(gte.getTime()) ? { gte } : {}),
      ...(lte && !Number.isNaN(lte.getTime()) ? { lte } : {}),
    };
    periodLabel = `${fromParam || "Start"} to ${toParam || "Today"}`;
  } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
    dateClause = { gte: start, lte: end };
    periodLabel = start.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  }

  const companyId = session.user.companyId;
  const [metalLedger, financialLedger, allFinancial, allMetal, salesTotals, returnTotals, purchaseTotals, auditLogs] = await Promise.all([
    prisma.metalLedgerEntry.findMany({
      where: { companyId },
      include: { karigar: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.financialLedgerEntry.findMany({
      where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.financialLedgerEntry.findMany({
      where: { companyId },
      select: { accountName: true, direction: true, amount: true, referenceType: true },
    }),
    prisma.metalLedgerEntry.findMany({
      where: { companyId },
      select: { accountScope: true, direction: true, grossWeightG: true, fineWeightG: true },
    }),
    prisma.saleInvoice.findMany({
      where: { companyId },
      select: { grandTotal: true, gstAmount: true, paidAmount: true, balanceDue: true },
    }),
    prisma.salesReturn.findMany({
      where: { companyId },
      select: { refundAmount: true },
    }),
    prisma.purchaseEntry.findMany({
      where: { companyId },
      select: { totalAmount: true, paidAmount: true },
    }),
    prisma.auditLog.findMany({
      where: { companyId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  // Exact Decimal.js Account Balances (Trial Balance Summary)
  const accountBalancesMap = new Map<string, ReturnType<typeof D>>();
  let totalExpenses = D(0);
  let totalReceiptsIn = D(0);
  for (const row of allFinancial) {
    const cur = accountBalancesMap.get(row.accountName) ?? D(0);
    const amt = D(row.amount);
    accountBalancesMap.set(row.accountName, row.direction === "IN" ? cur.plus(amt) : cur.minus(amt));
    if (row.referenceType === "EXPENSE" && row.direction === "OUT") totalExpenses = totalExpenses.plus(amt);
    if (row.referenceType === "RECEIPT" && row.direction === "IN") totalReceiptsIn = totalReceiptsIn.plus(amt);
  }

  const totalSalesRevenue = salesTotals.reduce((acc, s) => acc.plus(D(s.grandTotal)), D(0));
  const totalSalesReturns = returnTotals.reduce((acc, r) => acc.plus(D(r.refundAmount)), D(0));
  const totalGstCollected = salesTotals.reduce((acc, s) => acc.plus(D(s.gstAmount)), D(0));
  const totalReceivables = salesTotals.reduce((acc, s) => acc.plus(D(s.balanceDue)), D(0));
  const totalPurchases = purchaseTotals.reduce((acc, p) => acc.plus(D(p.totalAmount)), D(0));
  const totalPayables = purchaseTotals.reduce((acc, p) => {
    const due = D(p.totalAmount).minus(D(p.paidAmount));
    return due.gt(0) ? acc.plus(due) : acc;
  }, D(0));

  const netRevenueExGst = totalSalesRevenue.minus(totalSalesReturns).minus(totalGstCollected);
  const netContribution = netRevenueExGst.plus(totalReceiptsIn).minus(totalPurchases).minus(totalExpenses);

  // Metal Position by Scope
  const metalMap = new Map<string, { gross: ReturnType<typeof D>; fine: ReturnType<typeof D> }>();
  for (const m of allMetal) {
    const cur = metalMap.get(m.accountScope) ?? { gross: D(0), fine: D(0) };
    const g = D(m.grossWeightG);
    const f = D(m.fineWeightG);
    metalMap.set(m.accountScope, {
      gross: m.direction === "IN" ? cur.gross.plus(g) : cur.gross.minus(g),
      fine: m.direction === "IN" ? cur.fine.plus(f) : cur.fine.minus(f),
    });
  }

  const summary = {
    totalSalesRevenue: totalSalesRevenue.toFixed(2),
    totalGstCollected: totalGstCollected.toFixed(2),
    cgstCollected: totalGstCollected.div(2).toDecimalPlaces(2).toFixed(2),
    sgstCollected: totalGstCollected.minus(totalGstCollected.div(2).toDecimalPlaces(2)).toFixed(2),
    totalPurchases: totalPurchases.toFixed(2),
    totalExpenses: totalExpenses.toFixed(2),
    totalReceivables: totalReceivables.toFixed(2),
    totalPayables: totalPayables.toFixed(2),
    netContribution: netContribution.toFixed(2),
    invoiceCount: salesTotals.length,
    accountBalances: Array.from(accountBalancesMap.entries()).map(([accountName, balance]) => ({
      accountName,
      balance: balance.toFixed(2),
    })),
    metalBalances: Array.from(metalMap.entries()).map(([accountScope, bal]) => ({
      accountScope,
      grossWeightG: bal.gross.toFixed(4),
      fineWeightG: bal.fine.toFixed(4),
    })),
  };

  let filteredIn = D(0);
  let filteredOut = D(0);
  for (const row of financialLedger) {
    if (row.direction === "IN") filteredIn = filteredIn.plus(D(row.amount));
    else filteredOut = filteredOut.plus(D(row.amount));
  }
  const filteredSummary = {
    periodLabel,
    entryCount: financialLedger.length,
    totalIn: filteredIn.toFixed(2),
    totalOut: filteredOut.toFixed(2),
    netCashflow: filteredIn.minus(filteredOut).toFixed(2),
  };

  // Calculator-exact Period Profit & Loss breakdown (Monthly / Yearly / Custom Date)
  const [pSales, pReturns, pPurchases, pExpenses] = await Promise.all([
    prisma.saleInvoice.findMany({
      where: { companyId, ...(dateClause ? { soldAt: dateClause } : {}) },
      select: { grandTotal: true, gstAmount: true },
    }),
    prisma.salesReturn.findMany({
      where: { companyId, ...(dateClause ? { returnedAt: dateClause } : {}) },
      select: { refundAmount: true },
    }),
    prisma.purchaseEntry.findMany({
      where: { companyId, ...(dateClause ? { billDate: dateClause } : {}) },
      select: { totalAmount: true, gstAmount: true },
    }),
    prisma.financialLedgerEntry.findMany({
      where: { companyId, referenceType: "EXPENSE", direction: "OUT", ...(dateClause ? { createdAt: dateClause } : {}) },
      select: { amount: true },
    }),
  ]);
  const pGrossSales = pSales.reduce((a, s) => a.plus(D(s.grandTotal)), D(0));
  const pGstOut = pSales.reduce((a, s) => a.plus(D(s.gstAmount)), D(0));
  const pRet = pReturns.reduce((a, r) => a.plus(D(r.refundAmount)), D(0));
  const pNetSalesExGst = pGrossSales.minus(pGstOut).minus(pRet);
  const pPurTotal = pPurchases.reduce((a, p) => a.plus(D(p.totalAmount)), D(0));
  const pPurGst = pPurchases.reduce((a, p) => a.plus(D(p.gstAmount)), D(0));
  const pPurExGst = pPurTotal.minus(pPurGst);
  const pExp = pExpenses.reduce((a, e) => a.plus(D(e.amount)), D(0));
  const pNetProfit = pNetSalesExGst.minus(pPurExGst).minus(pExp);
  const periodProfit = {
    periodLabel,
    invoiceCount: pSales.length,
    grossSalesInclGst: pGrossSales.toFixed(2),
    salesReturns: pRet.toFixed(2),
    outputGst: pGstOut.toFixed(2),
    netSalesExGst: pNetSalesExGst.toFixed(2),
    purchasesExGst: pPurExGst.toFixed(2),
    inputGst: pPurGst.toFixed(2),
    netGstPayable: pGstOut.minus(pPurGst).toFixed(2),
    operatingExpenses: pExp.toFixed(2),
    netProfit: pNetProfit.toFixed(2),
  };

  return NextResponse.json({
    summary,
    filteredSummary,
    periodProfit,
    canEditEntries: session.user.role === "OWNER" || session.user.role === "SUPERADMIN",
    metalLedger,
    financialLedger,
    auditLogs,
  });
}

const voucherSchema = z.object({
  voucherType: z.enum(["EXPENSE", "RECEIPT", "PAYMENT"]),
  accountName: z.enum(["CASH", "BANK", "UPI", "CARD", "EXPENSE", "RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "MISC"]),
  amount: z.number().positive(),
  paymentMode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]).default("CASH"),
  description: z.string().min(2).max(240),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Only Owner, Manager, or Accountant can post vouchers" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed for this installation" }, { status: 403 });
  }

  const parsed = voucherSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const d = parsed.data;
  const direction = d.voucherType === "RECEIPT" ? "IN" : "OUT";
  const refId = `VCH-${Date.now().toString().slice(-6)}`;

  const entry = await prisma.$transaction(async (tx) => {
    const created = await appendFinancialLedger(tx, {
      companyId,
      accountName: d.accountName,
      direction,
      amount: d.amount,
      paymentMode: d.paymentMode,
      referenceType: d.voucherType,
      referenceId: refId,
      description: `${d.voucherType}: ${d.description}`,
      idempotencyKey: `voucher-${companyId}-${refId}`,
      createdBy: session.user.name || "Accountant",
    });

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: `ACCOUNT_VOUCHER_${d.voucherType}`,
      entityType: "FinancialLedgerEntry",
      entityId: created.id,
      summary: `Posted ${d.voucherType} voucher (${refId}) ₹${D(d.amount).toFixed(2)} on ${d.accountName}`,
    });
    return created;
  });

  return NextResponse.json({ ok: true, entry }, { status: 201 });
}

const editEntrySchema = z.object({
  id: z.string().min(1),
  accountName: z.enum(["CASH", "BANK", "UPI", "CARD", "EXPENSE", "RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "MISC"]),
  direction: z.enum(["IN", "OUT"]),
  amount: z.number().positive(),
  description: z.string().min(2).max(240),
});

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Only the Owner can edit cashbook entries" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed for this installation" }, { status: 403 });
  }

  const parsed = editEntrySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const { id, accountName, direction, amount, description } = parsed.data;

  const existing = await prisma.financialLedgerEntry.findFirst({
    where: { id, companyId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.financialLedgerEntry.update({
      where: { id },
      data: {
        accountName,
        direction,
        amount: D(amount).toFixed(2),
        description,
      },
    });
    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "ACCOUNT_ENTRY_EDITED",
      entityType: "FinancialLedgerEntry",
      entityId: id,
      summary: `Edited entry: ${existing.accountName} ${existing.direction} ₹${D(existing.amount).toFixed(2)} -> ${accountName} ${direction} ₹${D(amount).toFixed(2)} (${description})`,
    });
    return row;
  });

  return NextResponse.json({ ok: true, entry: updated });
}
