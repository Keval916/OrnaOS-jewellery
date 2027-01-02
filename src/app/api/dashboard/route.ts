import { NextResponse } from "next/server";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { runAiIssueDiagnostics } from "@/lib/ai/issue-resolver";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const rawRange = (searchParams.get("range") || "7d").toLowerCase();
  const range: "7d" | "1m" | "3m" | "6m" | "1y" =
    rawRange === "1m" || rawRange === "3m" || rawRange === "6m" || rawRange === "1y"
      ? rawRange
      : "7d";

  const companyId = session.user.companyId;
  const allowedTabs = session.user.allowedTabs ?? [];
  const canUseShowroom = hasModuleAccess(session.user, "SHOWROOM");
  const canUseManufacturing =
    hasModuleAccess(session.user, "MANUFACTURING") &&
    (session.user.role === "SUPERADMIN" ||
      allowedTabs.length === 0 ||
      allowedTabs.some((t) => t.startsWith("/manufacturing")));
  const canUseAutomation = hasModuleAccess(session.user, "AI_AUTOMATION") && hasAiFeatureAccess(session.user, "AI_AUTOMATION");
  const canUseAnalytics = hasModuleAccess(session.user, "AI_ASSISTANT") && hasAiFeatureAccess(session.user, "AI_ADVANCED_ANALYTICS");
  const alertEntities = [
    ...(canUseShowroom ? ["Product", "SaleInvoice", "PurchaseEntry", "Customer", "Supplier"] : []),
    ...(canUseManufacturing ? ["JobCard", "ProductionOrder", "Karigar", "RawMaterial", "ScrapRecovery"] : []),
  ];
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const rangeStart = new Date(startOfDay);
  if (range === "7d") rangeStart.setDate(rangeStart.getDate() - 6);
  else if (range === "1m") rangeStart.setDate(rangeStart.getDate() - 29);
  else if (range === "3m") rangeStart.setDate(rangeStart.getDate() - 83);
  else if (range === "6m") rangeStart.setMonth(rangeStart.getMonth() - 5, 1);
  else rangeStart.setMonth(rangeStart.getMonth() - 11, 1);

  const [company, rates, todaysSales, recentSales, products, activeJobs, activeJobsCount, karigars, alerts, openAlertsCount, recs, pendingConfirmations] =
    await Promise.all([
      prisma.company.findUnique({ where: { id: companyId } }),
      // Live gold & silver rates are visible to all authenticated users across every module
      prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" }, take: 50 }),
      canUseShowroom ? prisma.saleInvoice.findMany({ where: { companyId, soldAt: { gte: startOfDay } } }) : Promise.resolve([]),
      canUseShowroom ? prisma.saleInvoice.findMany({ where: { companyId, soldAt: { gte: rangeStart } } }) : Promise.resolve([]),
      canUseShowroom ? prisma.product.findMany({ where: { companyId, status: "IN_STOCK" } }) : Promise.resolve([]),
      canUseManufacturing ? prisma.jobCard.findMany({
        where: { companyId, currentStage: { not: "COMPLETED" } },
        include: { karigar: { select: { name: true } } },
        orderBy: { dueDate: "asc" },
      }) : Promise.resolve([]),
      canUseManufacturing ? prisma.jobCard.count({
        where: { companyId, currentStage: { not: "COMPLETED" } },
      }) : Promise.resolve(0),
      canUseManufacturing ? prisma.karigar.findMany({ where: { companyId, isActive: true } }) : Promise.resolve([]),
      canUseAutomation ? prisma.alertRecord.findMany({
        where: {
          companyId,
          isResolved: false,
          ...(canUseShowroom && canUseManufacturing
            ? {}
            : { OR: [{ entityType: null }, { entityType: { in: alertEntities } }] }),
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }) : Promise.resolve([]),
      canUseAutomation ? prisma.alertRecord.count({
        where: {
          companyId,
          isResolved: false,
          ...(canUseShowroom && canUseManufacturing
            ? {}
            : { OR: [{ entityType: null }, { entityType: { in: alertEntities } }] }),
        },
      }) : Promise.resolve(0),
      canUseAnalytics ? prisma.aiRecommendation.findMany({
        where: {
          companyId,
          status: "ACTIVE",
          ...(canUseShowroom && canUseManufacturing
            ? {}
            : { category: { in: [...(canUseShowroom ? ["INVENTORY", "SALES", "REPLENISHMENT"] : []), ...(canUseManufacturing ? ["PRODUCTION", "VARIANCE"] : [])] } }),
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }) : Promise.resolve([]),
      canUseAutomation && session.user.canApproveSensitive
        ? prisma.pendingConfirmation.count({ where: { companyId, status: "PENDING" } })
        : Promise.resolve(0),
    ]);

  // Deduplicate latest rate per purityLabel (hide Dubai-only 21K / DUBAI_* rates in India mode)
  const isUaeCompany = company?.region === "AE";
  const latestRatesMap = new Map<string, { purityLabel: string; ratePerGram: string; metalType: string }>();
  for (const r of rates) {
    if (!isUaeCompany && (r.purityLabel.includes("21K") || (r.notes || "").includes("DUBAI_"))) {
      continue;
    }
    if (isUaeCompany && Number(r.ratePerGram) > 2000) {
      continue;
    }
    if (!latestRatesMap.has(r.purityLabel)) {
      latestRatesMap.set(r.purityLabel, {
        purityLabel: r.purityLabel,
        ratePerGram: r.ratePerGram.toString(),
        metalType: r.metalType,
      });
    }
  }

  const todaysTotal = todaysSales.reduce((acc, s) => acc.plus(D(s.grandTotal)), D(0));
  const karigarGoldFineLedger = karigars.reduce((acc, k) => acc.plus(D(k.goldBalanceFineG)), D(0));
  const karigarIssuedGross = activeJobs.reduce((acc, j) => acc.plus(D(j.issuedGoldG)), D(0));
  const karigarIssuedFine = activeJobs.reduce((acc, j) => acc.plus(D(j.issuedFineGoldG)), D(0));
  // Use authoritative ledger balance when posted; fall back to active job fine gold if ledger is still empty
  const karigarGold = karigarGoldFineLedger.gt(0) ? karigarGoldFineLedger : karigarIssuedFine;
  const lowStockCount = products.filter((p) => p.stockQty <= p.reorderLevel).length;

  // Build dynamic revenue chart buckets for 7d / 1m / 3m / 6m / 1y
  const chartMap = new Map<string, { amount: number; invoices: number }>();
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthKey = (dt: Date) => `${MONTH_NAMES[dt.getMonth()]} ${String(dt.getFullYear()).slice(2)}`;

  if (range === "7d" || range === "1m") {
    const days = range === "7d" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(startOfDay.getTime() - i * 86400000);
      chartMap.set(d.toISOString().slice(5, 10), { amount: 0, invoices: 0 });
    }
    for (const s of recentSales) {
      const key = s.soldAt.toISOString().slice(5, 10);
      const prev = chartMap.get(key) ?? { amount: 0, invoices: 0 };
      chartMap.set(key, { amount: prev.amount + Number(s.grandTotal), invoices: prev.invoices + 1 });
    }
  } else if (range === "3m") {
    // 12 weekly buckets
    for (let w = 11; w >= 0; w--) {
      const d = new Date(startOfDay.getTime() - w * 7 * 86400000);
      chartMap.set(d.toISOString().slice(5, 10), { amount: 0, invoices: 0 });
    }
    const keys = Array.from(chartMap.keys());
    for (const s of recentSales) {
      const daysAgo = Math.max(0, Math.floor((startOfDay.getTime() - s.soldAt.getTime()) / 86400000));
      const idx = Math.max(0, Math.min(11, 11 - Math.floor(daysAgo / 7)));
      const key = keys[idx];
      const prev = chartMap.get(key) ?? { amount: 0, invoices: 0 };
      chartMap.set(key, { amount: prev.amount + Number(s.grandTotal), invoices: prev.invoices + 1 });
    }
  } else {
    const months = range === "6m" ? 6 : 12;
    for (let m = months - 1; m >= 0; m--) {
      const d = new Date(startOfDay.getFullYear(), startOfDay.getMonth() - m, 1);
      chartMap.set(monthKey(d), { amount: 0, invoices: 0 });
    }
    for (const s of recentSales) {
      const key = monthKey(s.soldAt);
      if (chartMap.has(key)) {
        const prev = chartMap.get(key)!;
        chartMap.set(key, { amount: prev.amount + Number(s.grandTotal), invoices: prev.invoices + 1 });
      }
    }
  }

  let cumulative = 0;
  const salesChart = Array.from(chartMap.entries()).map(([date, v]) => {
    cumulative += Math.round(v.amount);
    return {
      date,
      amount: Math.round(v.amount),
      invoices: v.invoices,
      cumulative,
    };
  });
  const rangeTotalRevenue = cumulative;

  // Real Karigar-to-Karigar gold & active job chart
  const karigarGoldById = new Map<string, number>();
  const karigarJobsById = new Map<string, number>();
  for (const j of activeJobs) {
    if (j.karigarId) {
      karigarGoldById.set(j.karigarId, (karigarGoldById.get(j.karigarId) ?? 0) + Number(j.issuedGoldG));
      karigarJobsById.set(j.karigarId, (karigarJobsById.get(j.karigarId) ?? 0) + 1);
    }
  }
  const karigarChart = karigars.map((k) => ({
    name: k.name.split(" ")[0],
    fullName: k.name,
    issuedGoldG: Number((karigarGoldById.get(k.id) ?? 0).toFixed(2)),
    ledgerFineG: Number(Number(k.goldBalanceFineG).toFixed(2)),
    activeJobs: karigarJobsById.get(k.id) ?? 0,
  }));

  // Real Production Stage Distribution chart
  const stageMap = new Map<string, { jobs: number; goldG: number }>();
  for (const j of activeJobs) {
    const prev = stageMap.get(j.currentStage) ?? { jobs: 0, goldG: 0 };
    stageMap.set(j.currentStage, {
      jobs: prev.jobs + 1,
      goldG: Number((prev.goldG + Number(j.issuedGoldG)).toFixed(2)),
    });
  }
  const stageChart = Array.from(stageMap.entries()).map(([stage, v]) => ({
    stage,
    jobs: v.jobs,
    goldG: v.goldG,
  }));

  // Live 24/7 AI Gold & Calculation Watchdog summary
  const aiDiag = canUseManufacturing || canUseShowroom
    ? await runAiIssueDiagnostics(companyId).catch(() => null)
    : null;

  return NextResponse.json({
    company: {
      name: company?.name ?? session.user.companyName,
      region: company?.region === "AE" ? "AE" : "IN",
      currency: company?.currency === "AED" ? "AED" : "INR",
      taxLabel: company?.taxLabel || (company?.region === "AE" ? "VAT" : "GST"),
      defaultTaxPct: Number(company?.defaultGstPct ?? (company?.region === "AE" ? 5 : 3)),
      enableShowroom: canUseShowroom,
      enableManufacturing: canUseManufacturing,
      canUseCadDesign:
        session.user.role === "SUPERADMIN" ||
        (canUseManufacturing &&
          Boolean(session.user.canUseCadDesign) &&
          ((session.user.allowedTabs ?? []).length === 0 || (session.user.allowedTabs ?? []).includes("/manufacturing/designs"))),
      aiEnabled: company?.aiEnabled ?? true,
      isDemo: company?.isDemo ?? false,
    },
    kpis: {
      todaysSalesINR: todaysTotal.toFixed(2),
      todaysSalesCount: todaysSales.length,
      inStockCount: products.reduce((a, p) => a + p.stockQty, 0),
      lowStockCount,
      activeJobCards: activeJobsCount,
      karigarGoldFineG: karigarGold.toFixed(4),
      karigarIssuedGrossG: karigarIssuedGross.toFixed(4),
      openAlerts: openAlertsCount,
      pendingConfirmations,
      totalQueueCount: openAlertsCount + pendingConfirmations,
    },
    rates: Array.from(latestRatesMap.values()),
    salesRange: range,
    rangeTotalRevenue,
    salesChart,
    karigarChart,
    stageChart,
    aiMonitor: aiDiag
      ? {
          healthScore: aiDiag.healthScore,
          totalIssues: aiDiag.totalIssues,
          criticalCount: aiDiag.criticalCount,
          autoFixableCount: aiDiag.autoFixableCount,
          summary: aiDiag.summary,
          topIssues: aiDiag.issues.slice(0, 4).map((i) => ({
            id: i.id,
            title: i.title,
            severity: i.severity,
            category: i.category,
            actionUrl: i.actionUrl,
          })),
        }
      : null,
    alerts,
    recommendations: recs,
    recentJobs: activeJobs.slice(0, 10).map((j) => ({
      jobCardNo: j.jobCardNo,
      currentStage: j.currentStage,
      karigarName: j.karigar?.name ?? "Unassigned",
      issuedGoldG: j.issuedGoldG.toString(),
      dueDate: j.dueDate.toISOString().slice(0, 10),
    })),
  });
}
