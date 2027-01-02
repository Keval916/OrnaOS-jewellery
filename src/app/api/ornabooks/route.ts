import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { calculateLossPercent, calculateWeightedAverageCost } from "@/lib/stones/calculations";
import {
  computeAccountingStatements,
  buildVoucherPostings,
  encodeManualLinesNarration,
  extractManualLines,
} from "@/lib/ornabooks/tally-engine";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "OrnaBooks requires Superadmin, Owner, Manager, or Accountant role" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const allowedTabs = session.user.allowedTabs ?? [];
  const canSeeManufacturing =
    session.user.role === "SUPERADMIN" ||
    (hasModuleAccess(session.user, "MANUFACTURING") &&
      (allowedTabs.length === 0 || allowedTabs.some((t) => t.startsWith("/manufacturing"))));

  const [company, vouchers, karigars, jobCards, stones, sales, purchases] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { varianceTolerancePct: true } }),
    prisma.ornaVoucher.findMany({ where: { companyId }, orderBy: { voucherDate: "desc" }, take: 150 }),
    canSeeManufacturing ? prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    canSeeManufacturing ? prisma.jobCard.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
    prisma.stone.findMany({ where: { companyId }, include: { currentJobCard: { select: { karigarId: true } } } }),
    prisma.saleInvoice.findMany({ where: { companyId }, select: { id: true, invoiceNo: true, gstAmount: true, grandTotal: true } }),
    prisma.purchaseEntry.findMany({ where: { companyId }, select: { id: true, purchaseNo: true, totalAmount: true, gstAmount: true } }),
  ]);

  const tolPct = company?.varianceTolerancePct?.toString() ?? "1.5000";

  // Karigar Hisab in Grams + Loss % vs Tolerance
  const karigarHisab = karigars.map((k) => {
    const jobs = jobCards.filter((j) => j.karigarId === k.id);
    const issuedG = jobs.reduce((acc, j) => acc.plus(D(j.issuedGoldG)), D(0));
    const returnedG = jobs.reduce((acc, j) => acc.plus(D(j.returnedProductG)), D(0));
    const scrapG = jobs.reduce((acc, j) => acc.plus(D(j.recoveredScrapG)), D(0));
    const loss = calculateLossPercent({
      issuedG,
      returnedG,
      scrapG,
      tolerancePct: k.wastageAllowancePct?.toString() || tolPct,
    });
    const stoneIssued = stones.filter((s) => s.currentJobCard?.karigarId === k.id && s.currentStatus === "WITH_KARIGAR").length;
    const stoneLost = stones.filter((s) => s.currentJobCard?.karigarId === k.id && s.currentStatus === "LOST").length;

    return {
      karigarId: k.id,
      code: k.code,
      name: k.name,
      issuedG: issuedG.toFixed(4),
      returnedG: returnedG.toFixed(4),
      scrapG: scrapG.toFixed(4),
      goldBalanceFineG: D(k.goldBalanceFineG).toFixed(4),
      lossWeightG: loss.lossWeightG,
      lossPct: loss.lossPct,
      tolerancePct: loss.tolerancePct,
      needsOwnerAlert: loss.needsOwnerAlert,
      stoneWithKarigar: stoneIssued,
      stoneLost,
    };
  });

  // Stone Stock Valuation (Weighted Average Cost)
  const inStockStones = stones.filter((s) => s.currentStatus === "AVAILABLE" || s.currentStatus === "ON_MEMO" || s.currentStatus === "WITH_KARIGAR");
  const stoneTotalCarat = inStockStones.reduce((a, s) => a.plus(D(s.carat)), D(0));
  const stoneTotalCost = inStockStones.reduce((a, s) => a.plus(D(s.costInr)), D(0));

  // Full Double-Entry Tally Statements (Trial Balance, P&L, Balance Sheet, GST Summary, Day Book)
  const statements = computeAccountingStatements({
    vouchers: vouchers.map((v) => ({
      ...v,
      amountINR: v.amountINR.toString(),
      gstAmountINR: v.gstAmountINR.toString(),
      goldFineG: v.goldFineG.toString(),
      stoneCarat: v.stoneCarat.toString(),
    })),
    stoneStockValueINR: stoneTotalCost.toFixed(2),
  });

  // Month-End Checklist
  const pendingVoucherCount = vouchers.filter((v) => v.status === "PENDING_APPROVAL").length;
  const highLossKarigars = karigarHisab.filter((k) => k.needsOwnerAlert).length;
  const lostStonesCount = stones.filter((s) => s.currentStatus === "LOST").length;
  const totalSalesGst = sales.reduce((a, s) => a.plus(D(s.gstAmount)), D(0));
  const totalPurchaseGst = purchases.reduce((a, p) => a.plus(D(p.gstAmount)), D(0));

  const fmtINR = (v: string | number) =>
    Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const checklist = [
    {
      key: "pending_vouchers",
      label: "All auto-generated vouchers reviewed & approved",
      ok: pendingVoucherCount === 0,
      detail: `${pendingVoucherCount} voucher(s) waiting for accountant approval`,
    },
    {
      key: "trial_balance",
      label: "Trial Balance double-entry check (Dr = Cr)",
      ok: statements.trialBalance.isBalanced,
      detail: `Dr ₹${fmtINR(statements.trialBalance.totalDebit)} | Cr ₹${fmtINR(statements.trialBalance.totalCredit)} | Diff ₹${fmtINR(statements.trialBalance.difference)}`,
    },
    {
      key: "gst_reconciled",
      label: "GST output vs input summary verified",
      ok: true,
      detail: `Output GST ₹${fmtINR(statements.gstSummary.outputTotal)} (POS ₹${fmtINR(totalSalesGst.toFixed(2))}) | Input GST ₹${fmtINR(statements.gstSummary.inputTotal)} (Pur ₹${fmtINR(totalPurchaseGst.toFixed(2))})`,
    },
    ...(canSeeManufacturing
      ? [
          {
            key: "gold_variance",
            label: "Karigar gold loss within tolerance",
            ok: highLossKarigars === 0,
            detail: `${highLossKarigars} karigar(s) above wastage tolerance`,
          },
        ]
      : []),
    {
      key: "stone_variance",
      label: "Zero unresolved missing/lost stones",
      ok: lostStonesCount === 0,
      detail: `${lostStonesCount} stone(s) marked LOST`,
    },
  ];

  return NextResponse.json({
    vouchers: vouchers.map((v) => {
      const built = buildVoucherPostings({
        ...v,
        amountINR: v.amountINR.toString(),
        gstAmountINR: v.gstAmountINR.toString(),
      });
      return {
        ...v,
        narration: extractManualLines(v.narration || "").cleanNarration,
        amountINR: D(v.amountINR).toFixed(2),
        gstAmountINR: D(v.gstAmountINR).toFixed(2),
        postings: built.postings,
        totalDebit: built.totalDebit,
        totalCredit: built.totalCredit,
        isBalanced: built.isBalanced,
      };
    }),
    trialBalance: statements.trialBalance,
    profitAndLoss: statements.profitAndLoss,
    balanceSheet: statements.balanceSheet,
    gstSummary: statements.gstSummary,
    karigarHisab,
    stockValuation: {
      stoneCount: inStockStones.length,
      stoneTotalCarat: stoneTotalCarat.toFixed(4),
      stoneTotalCostINR: stoneTotalCost.toFixed(2),
      stoneWeightedAvgPerCarat: calculateWeightedAverageCost(stoneTotalCost, stoneTotalCarat),
    },
    checklist,
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("SYNC_AUTO_VOUCHERS") }),
  z.object({
    action: z.literal("REVIEW_VOUCHER"),
    voucherId: z.string().min(1),
    decision: z.enum(["APPROVED", "REJECTED"]),
  }),
  z.object({
    action: z.literal("CREATE_VOUCHER"),
    voucherType: z.enum(["SALES", "PURCHASE", "RECEIPT", "PAYMENT", "CONTRA", "JOURNAL", "DEBIT_NOTE", "CREDIT_NOTE"]),
    partyName: z.string().min(2).max(120),
    taxableAmount: z.number().min(0).default(0),
    gstPct: z.number().min(0).max(28).default(0),
    goldFineG: z.number().min(0).default(0),
    stoneCarat: z.number().min(0).default(0),
    narration: z.string().min(2).max(400),
    voucherDate: z.string().optional(),
    manualLines: z
      .array(
        z.object({
          ledgerName: z.string().min(1).max(120),
          side: z.enum(["Dr", "Cr"]),
          amount: z.number().positive(),
        }),
      )
      .min(2)
      .optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized role" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed" }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const actor = session.user.name || "Accountant";
  const d = parsed.data;

  if (d.action === "SYNC_AUTO_VOUCHERS") {
    const [sales, purchases, existing] = await Promise.all([
      prisma.saleInvoice.findMany({ where: { companyId }, include: { customer: true }, take: 50, orderBy: { soldAt: "desc" } }),
      prisma.purchaseEntry.findMany({ where: { companyId }, include: { supplier: true }, take: 50, orderBy: { createdAt: "desc" } }),
      prisma.ornaVoucher.findMany({ where: { companyId }, select: { sourceType: true, sourceId: true } }),
    ]);

    const seen = new Set(existing.map((e) => `${e.sourceType}:${e.sourceId}`));
    let created = 0;

    for (const s of sales) {
      const key = `SALE_INVOICE:${s.id}`;
      if (seen.has(key)) continue;
      await prisma.ornaVoucher.create({
        data: {
          companyId,
          voucherNo: `OB-SL-${s.invoiceNo}`,
          voucherType: "SALES",
          sourceType: "SALE_INVOICE",
          sourceId: s.id,
          partyName: s.customer?.name ?? "Walk-in Customer",
          amountINR: D(s.grandTotal).toFixed(2),
          gstAmountINR: D(s.gstAmount).toFixed(2),
          narration: `Auto voucher from POS Sale ${s.invoiceNo}`,
          voucherDate: s.soldAt,
        },
      });
      created++;
    }

    for (const p of purchases) {
      const key = `PURCHASE_ENTRY:${p.id}`;
      if (seen.has(key)) continue;
      await prisma.ornaVoucher.create({
        data: {
          companyId,
          voucherNo: `OB-PR-${p.purchaseNo}`,
          voucherType: "PURCHASE",
          sourceType: "PURCHASE_ENTRY",
          sourceId: p.id,
          partyName: p.supplier?.name ?? "Supplier",
          amountINR: D(p.totalAmount).toFixed(2),
          gstAmountINR: D(p.gstAmount).toFixed(2),
          narration: `Auto voucher from Purchase ${p.purchaseNo}`,
          voucherDate: p.createdAt,
        },
      });
      created++;
    }

    return NextResponse.json({ ok: true, createdCount: created });
  }

  if (d.action === "REVIEW_VOUCHER") {
    const v = await prisma.ornaVoucher.findFirst({ where: { id: d.voucherId, companyId } });
    if (!v) return NextResponse.json({ error: "Voucher not found" }, { status: 404 });
    const updated = await prisma.ornaVoucher.update({
      where: { id: v.id },
      data: { status: d.decision, approvedBy: actor, approvedAt: new Date() },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: `ORNABOOKS_VOUCHER_${d.decision}`,
      entityType: "OrnaVoucher",
      entityId: v.id,
      summary: `${d.decision} voucher ${v.voucherNo} (₹${v.amountINR})`,
    });
    return NextResponse.json({ ok: true, voucher: updated });
  }

  if (d.action === "CREATE_VOUCHER") {
    const vNo = `OB-${d.voucherType.slice(0, 2)}-${Date.now().toString().slice(-6)}`;

    // Manual multi-line Tally Dr/Cr mode
    if (d.manualLines && d.manualLines.length >= 2) {
      let sumDr = D(0);
      let sumCr = D(0);
      for (const line of d.manualLines) {
        if (line.side === "Dr") sumDr = sumDr.plus(D(line.amount));
        else sumCr = sumCr.plus(D(line.amount));
      }
      if (sumDr.lte(0) || sumDr.minus(sumCr).abs().gt(D("0.01"))) {
        return NextResponse.json(
          { error: `Manual voucher is not balanced! Total Dr (₹${sumDr.toFixed(2)}) ≠ Total Cr (₹${sumCr.toFixed(2)}).` },
          { status: 400 },
        );
      }

      const encodedNarration = encodeManualLinesNarration(d.narration, d.manualLines);
      const created = await prisma.ornaVoucher.create({
        data: {
          companyId,
          voucherNo: vNo,
          voucherType: d.voucherType,
          sourceType: "MANUAL_TALLY_DRCR",
          sourceId: vNo,
          partyName: d.partyName,
          amountINR: sumDr.toFixed(2),
          gstAmountINR: "0.00",
          goldFineG: D(d.goldFineG).toFixed(4),
          stoneCarat: D(d.stoneCarat).toFixed(4),
          narration: encodedNarration,
          status: "APPROVED",
          approvedBy: actor,
          approvedAt: new Date(),
          voucherDate: d.voucherDate ? new Date(d.voucherDate) : new Date(),
        },
      });

      const built = buildVoucherPostings({
        ...created,
        amountINR: created.amountINR.toString(),
        gstAmountINR: created.gstAmountINR.toString(),
      });

      await writeAuditLog(prisma, {
        companyId,
        userId: session.user.id,
        action: "ORNABOOKS_CREATE_MANUAL_DRCR",
        entityType: "OrnaVoucher",
        entityId: created.id,
        summary: `Manual ${d.voucherType} voucher ${vNo} (${d.manualLines.length} lines, Dr=Cr ₹${sumDr.toFixed(2)})`,
      });

      return NextResponse.json({ ok: true, voucher: created, postings: built.postings }, { status: 201 });
    }

    // Quick GST Auto-Split mode
    if (d.taxableAmount <= 0) {
      return NextResponse.json({ error: "Taxable amount must be greater than 0." }, { status: 400 });
    }
    const taxable = D(d.taxableAmount).toDecimalPlaces(2);
    const gstAmount = taxable.mul(D(d.gstPct)).div(100).toDecimalPlaces(2);
    const totalAmount = taxable.plus(gstAmount).toDecimalPlaces(2);

    const built = buildVoucherPostings({
      id: "preview",
      voucherNo: vNo,
      voucherType: d.voucherType,
      sourceType: "MANUAL_TALLY",
      partyName: d.partyName,
      amountINR: totalAmount.toFixed(2),
      gstAmountINR: gstAmount.toFixed(2),
      narration: d.narration,
      status: "PENDING_APPROVAL",
      voucherDate: d.voucherDate || new Date(),
    });
    if (!built.isBalanced) {
      return NextResponse.json({ error: "Voucher Debit/Credit imbalance detected." }, { status: 400 });
    }

    const created = await prisma.ornaVoucher.create({
      data: {
        companyId,
        voucherNo: vNo,
        voucherType: d.voucherType,
        sourceType: "MANUAL_TALLY",
        sourceId: vNo,
        partyName: d.partyName,
        amountINR: totalAmount.toFixed(2),
        gstAmountINR: gstAmount.toFixed(2),
        goldFineG: D(d.goldFineG).toFixed(4),
        stoneCarat: D(d.stoneCarat).toFixed(4),
        narration: d.narration,
        status: "APPROVED",
        approvedBy: actor,
        approvedAt: new Date(),
        voucherDate: d.voucherDate ? new Date(d.voucherDate) : new Date(),
      },
    });

    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "ORNABOOKS_CREATE_VOUCHER",
      entityType: "OrnaVoucher",
      entityId: created.id,
      summary: `Created ${d.voucherType} voucher ${vNo} for ${d.partyName} (₹${totalAmount.toFixed(2)}, GST ₹${gstAmount.toFixed(2)})`,
    });

    return NextResponse.json({ ok: true, voucher: created, postings: built.postings }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
