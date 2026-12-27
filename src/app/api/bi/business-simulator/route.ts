import { NextResponse } from "next/server";
import { z } from "zod";
import Decimal from "decimal.js";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";

const ALLOWED = ["SUPERADMIN", "OWNER", "ACCOUNTANT"];

function canAccessBiSuite(user: { role: string; allowedTabs?: string[] | null }) {
  return ALLOWED.includes(user.role) || Boolean(user.allowedTabs?.includes("/bi/suite"));
}

const scenarioSchema = z.object({
  goldRateChangePct: z.number().min(-50).max(50).default(0),
  makingChargeChangePct: z.number().min(-50).max(100).default(0),
  discountChangePct: z.number().min(-20).max(30).default(0),
  wastageReductionPct: z.number().min(0).max(5).default(0),
  deadStockRecoveryPct: z.number().min(0).max(100).default(0),
  extraMonthlyExpenseINR: z.number().min(0).max(10000000).default(0),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessBiSuite(session.user)) {
    return NextResponse.json({ error: "Owner, Accountant, or explicit BI Suite tab access required." }, { status: 403 });
  }

  const parsed = scenarioSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid simulation assumptions" }, { status: 400 });

  const s = parsed.data;
  const companyId = session.user.companyId;

  const [invoices, products, autoRates] = await Promise.all([
    prisma.saleInvoice.findMany({
      where: { companyId },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 } },
      select: { netWeightG: true, stockQty: true, createdAt: true },
    }),
    getOrAutoRefreshLiveRates(companyId),
  ]);

  const liveGoldRate22k = new Decimal(
    autoRates.ratesMap["22K (916)"] ?? autoRates.ratesMap["24K (999)"] ?? 0,
  );

  const baseMetalRev = invoices.reduce(
    (acc, inv) => acc.plus(inv.items.reduce((a, it) => a.plus(it.metalValue.toString()), new Decimal(0))),
    new Decimal(0),
  );
  const baseMakingRev = invoices.reduce(
    (acc, inv) => acc.plus(inv.items.reduce((a, it) => a.plus(it.makingCharge.toString()), new Decimal(0))),
    new Decimal(0),
  );
  const baseStoneRev = invoices.reduce(
    (acc, inv) => acc.plus(inv.items.reduce((a, it) => a.plus(it.stoneCharge.toString()), new Decimal(0))),
    new Decimal(0),
  );
  const baseRevenue = invoices.reduce((acc, inv) => acc.plus(inv.subtotal.toString()), new Decimal(0));
  const baseDiscount = invoices.reduce((acc, inv) => acc.plus(inv.discountAmount.toString()), new Decimal(0));

  const ninetyDaysAgo = Date.now() - 90 * 86400000;
  const deadGrams = products
    .filter((p) => new Date(p.createdAt).getTime() < ninetyDaysAgo)
    .reduce((acc, p) => acc.plus(new Decimal(p.netWeightG.toString()).mul(p.stockQty)), new Decimal(0));

  function compute(mult: number) {
    const newMetal = baseMetalRev.mul(new Decimal(1).plus(new Decimal(s.goldRateChangePct * mult).div(100)));
    const newMaking = baseMakingRev.mul(new Decimal(1).plus(new Decimal(s.makingChargeChangePct * mult).div(100)));
    const newDisc = baseDiscount.plus(baseRevenue.mul(new Decimal(s.discountChangePct * mult).div(100)));
    const projectedRevenue = newMetal.plus(newMaking).plus(baseStoneRev).minus(newDisc.gt(0) ? newDisc : 0);
    const estGrossProfit = newMaking
      .minus(newDisc.gt(0) ? newDisc : 0)
      .plus(baseMetalRev.mul(new Decimal(s.wastageReductionPct * mult).div(100)))
      .minus(s.extraMonthlyExpenseINR);
    const cashRecovered = deadGrams.mul(liveGoldRate22k).mul(new Decimal(s.deadStockRecoveryPct * mult).div(100));
    const marginPct = projectedRevenue.gt(0) ? estGrossProfit.div(projectedRevenue).mul(100) : new Decimal(0);

    return {
      projectedRevenueINR: projectedRevenue.toDecimalPlaces(2).toFixed(2),
      estimatedProfitINR: estGrossProfit.toDecimalPlaces(2).toFixed(2),
      marginPct: marginPct.toDecimalPlaces(2).toFixed(2),
      deadStockCashUnlockedINR: cashRecovered.toDecimalPlaces(2).toFixed(2),
    };
  }

  return NextResponse.json({
    baseline: {
      invoicesAnalysed: invoices.length,
      baseRevenueINR: baseRevenue.toDecimalPlaces(2).toFixed(2),
      baseMakingINR: baseMakingRev.toDecimalPlaces(2).toFixed(2),
      baseStoneINR: baseStoneRev.toDecimalPlaces(2).toFixed(2),
      deadStockGrams: deadGrams.toFixed(3),
      deadStockRateUsedINR: liveGoldRate22k.toDecimalPlaces(2).toFixed(2),
    },
    assumptions: s,
    scenarios: {
      base: compute(0),
      conservative: compute(0.5),
      expected: compute(1),
      optimistic: compute(1.25),
    },
    disclaimer: "Deterministic scenario estimate based on recorded historical invoices — not a market forecast or guaranteed profit.",
  });
}
