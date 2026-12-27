import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";
import { analyzeProfitLeakage, DEFAULT_PROFIT_POLICY } from "@/lib/bi/profit-leakage";

const ALLOWED_ROLES = ["SUPERADMIN", "OWNER", "ACCOUNTANT"];

function canAccessProfitLeakage(user: { role: string; allowedTabs?: string[] | null }) {
  return ALLOWED_ROLES.includes(user.role) || Boolean(user.allowedTabs?.includes("/bi/profit-leakage"));
}

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Strict RBAC: only SUPERADMIN, OWNER, ACCOUNTANT, or staff explicitly assigned this tab by Owner
  if (!canAccessProfitLeakage(session.user)) {
    return NextResponse.json(
      { error: "Profit Leakage Detector requires Owner, Accountant, or explicit tab access." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(req.url);
  const maxDiscountPct = Number(searchParams.get("maxDiscountPct") ?? DEFAULT_PROFIT_POLICY.maxDiscountPct);
  const maxRateDeviationPct = Number(searchParams.get("maxRateDeviationPct") ?? DEFAULT_PROFIT_POLICY.maxRateDeviationPct);
  const minGoldVarianceG = Number(searchParams.get("minGoldVarianceG") ?? DEFAULT_PROFIT_POLICY.minGoldVarianceG);

  const companyId = session.user.companyId;
  const [autoRates, invoices, returns, repairs, jobCards, approvals] = await Promise.all([
    getOrAutoRefreshLiveRates(companyId),
    prisma.saleInvoice.findMany({
      where: { companyId },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 250,
    }),
    prisma.salesReturn.findMany({
      where: { companyId },
      orderBy: { returnedAt: "desc" },
      take: 100,
    }),
    prisma.repairOrder.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    prisma.jobCard.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.approvalRequest.findMany({
      where: { companyId, requestType: "DISCOUNT", status: "APPROVED" },
      select: { entityId: true },
    }),
  ]);

  const approvedDiscountEntityIds = new Set(
    approvals.map((a) => a.entityId).filter((id): id is string => Boolean(id)),
  );

  const summary = analyzeProfitLeakage(
    {
      ratesMap: autoRates.ratesMap,
      approvedDiscountEntityIds,
      invoices: invoices.map((inv) => ({
        ...inv,
        subtotal: inv.subtotal.toString(),
        discountAmount: inv.discountAmount.toString(),
        gstAmount: inv.gstAmount.toString(),
        grandTotal: inv.grandTotal.toString(),
        items: inv.items.map((it) => ({
          ...it,
          netWeightG: it.netWeightG.toString(),
          ratePerGram: it.ratePerGram.toString(),
          metalValue: it.metalValue.toString(),
          makingCharge: it.makingCharge.toString(),
          stoneCharge: it.stoneCharge.toString(),
          lineTotal: it.lineTotal.toString(),
        })),
      })),
      returns: returns.map((r) => ({
        ...r,
        refundAmount: r.refundAmount.toString(),
      })),
      repairs: repairs.map((r) => ({
        ...r,
        estimatedCharge: r.estimatedCharge.toString(),
        finalCharge: r.finalCharge !== null ? r.finalCharge.toString() : null,
      })),
      jobCards: jobCards.map((jc) => ({
        ...jc,
        varianceFineG: jc.varianceFineG.toString(),
      })),
    },
    {
      maxDiscountPct: Number.isFinite(maxDiscountPct) && maxDiscountPct >= 0 ? maxDiscountPct : DEFAULT_PROFIT_POLICY.maxDiscountPct,
      maxRateDeviationPct:
        Number.isFinite(maxRateDeviationPct) && maxRateDeviationPct >= 0
          ? maxRateDeviationPct
          : DEFAULT_PROFIT_POLICY.maxRateDeviationPct,
      minGoldVarianceG:
        Number.isFinite(minGoldVarianceG) && minGoldVarianceG >= 0
          ? minGoldVarianceG
          : DEFAULT_PROFIT_POLICY.minGoldVarianceG,
    },
  );

  return NextResponse.json({
    policy: { maxDiscountPct, maxRateDeviationPct, minGoldVarianceG },
    ratesMap: autoRates.ratesMap,
    ...summary,
  });
}

const actionSchema = z.object({
  exceptionId: z.string().min(1),
  referenceNo: z.string().min(1),
  action: z.enum(["MARK_REVIEWED", "APPROVE_EXCEPTION", "FLAG_INVESTIGATION"]),
  note: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessProfitLeakage(session.user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid investigation payload" }, { status: 400 });
  }

  const { exceptionId, referenceNo, action, note } = parsed.data;
  const companyId = session.user.companyId;

  // Never modifies invoices or accounting ledgers automatically — only records audit/investigation state.
  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: `PROFIT_LEAKAGE_${action}`,
    entityType: "ProfitException",
    entityId: exceptionId,
    summary: `${action} on ${referenceNo}${note ? ` — ${note}` : ""}`,
  });

  if (action === "FLAG_INVESTIGATION") {
    await prisma.alertRecord.create({
      data: {
        companyId,
        alertType: "PROFIT_LEAKAGE",
        severity: "WARNING",
        title: `Profit Investigation: ${referenceNo}`,
        message: note || `Flagged from Profit Leakage Detector by ${session.user.name}. Verify supporting document before adjustment.`,
        actionUrl: `/bi/profit-leakage`,
      },
    });
  }

  return NextResponse.json({ ok: true, exceptionId, action });
}
