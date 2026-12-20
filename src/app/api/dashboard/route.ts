import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = session.user.companyId;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(startOfDay.getTime() - 6 * 24 * 60 * 60 * 1000);

  const [company, rates, todaysSales, recentSales, products, activeJobs, karigars, alerts, recs, pendingConfirmations] =
    await Promise.all([
      prisma.company.findUnique({ where: { id: companyId } }),
      prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" } }),
      prisma.saleInvoice.findMany({ where: { companyId, soldAt: { gte: startOfDay } } }),
      prisma.saleInvoice.findMany({ where: { companyId, soldAt: { gte: sevenDaysAgo } } }),
      prisma.product.findMany({ where: { companyId, status: "IN_STOCK" } }),
      prisma.jobCard.findMany({
        where: { companyId, currentStage: { not: "COMPLETED" } },
        include: { karigar: { select: { name: true } } },
        orderBy: { dueDate: "asc" },
        take: 10,
      }),
      prisma.karigar.findMany({ where: { companyId, isActive: true } }),
      prisma.alertRecord.findMany({
        where: { companyId, isResolved: false },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.aiRecommendation.findMany({
        where: { companyId, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.pendingConfirmation.count({ where: { companyId, status: "PENDING" } }),
    ]);

  // Deduplicate latest rate per purityLabel
  const latestRatesMap = new Map<string, { purityLabel: string; ratePerGram: string; metalType: string }>();
  for (const r of rates) {
    if (!latestRatesMap.has(r.purityLabel)) {
      latestRatesMap.set(r.purityLabel, {
        purityLabel: r.purityLabel,
        ratePerGram: r.ratePerGram.toString(),
        metalType: r.metalType,
      });
    }
  }

  const todaysTotal = todaysSales.reduce((acc, s) => acc.plus(D(s.grandTotal)), D(0));
  const karigarGold = karigars.reduce((acc, k) => acc.plus(D(k.goldBalanceFineG)), D(0));
  const lowStockCount = products.filter((p) => p.stockQty <= p.reorderLevel).length;

  // Build 7-day sales chart buckets
  const chartMap = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfDay.getTime() - i * 86400000);
    chartMap.set(d.toISOString().slice(5, 10), 0);
  }
  for (const s of recentSales) {
    const key = s.soldAt.toISOString().slice(5, 10);
    chartMap.set(key, (chartMap.get(key) ?? 0) + Number(s.grandTotal));
  }

  return NextResponse.json({
    company: {
      name: company?.name ?? session.user.companyName,
      enableShowroom: company?.enableShowroom ?? true,
      enableManufacturing: company?.enableManufacturing ?? true,
      aiEnabled: company?.aiEnabled ?? true,
      isDemo: company?.isDemo ?? false,
    },
    kpis: {
      todaysSalesINR: todaysTotal.toFixed(2),
      todaysSalesCount: todaysSales.length,
      inStockCount: products.reduce((a, p) => a + p.stockQty, 0),
      lowStockCount,
      activeJobCards: activeJobs.length,
      karigarGoldFineG: karigarGold.toFixed(4),
      openAlerts: alerts.length,
      pendingConfirmations,
    },
    rates: Array.from(latestRatesMap.values()),
    salesChart: Array.from(chartMap.entries()).map(([date, amount]) => ({ date, amount: Math.round(amount) })),
    alerts,
    recommendations: recs,
    recentJobs: activeJobs.map((j) => ({
      jobCardNo: j.jobCardNo,
      currentStage: j.currentStage,
      karigarName: j.karigar?.name ?? "Unassigned",
      issuedGoldG: j.issuedGoldG.toString(),
      dueDate: j.dueDate.toISOString().slice(0, 10),
    })),
  });
}
