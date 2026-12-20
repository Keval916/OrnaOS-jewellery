import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";

/**
 * Deterministic Smart Production Planning calculator:
 * Computes BOM metal & alloy requirements, checks available raw stock,
 * identifies shortages, ranks karigars by current workload & specialty,
 * suggests batch splits, and estimates delivery dates.
 */
export async function computeProductionPlan(params: {
  companyId: string;
  category: string;
  purityLabel: string;
  purityPct: number;
  quantity: number;
  targetPieceWtG: number;
}) {
  const totalGrossG = D(params.quantity).mul(D(params.targetPieceWtG)).toDecimalPlaces(4);
  const processAllowanceG = totalGrossG.mul(0.03).toDecimalPlaces(4); // 3% runner/sprue/filing allowance
  const grossWithAllowanceG = totalGrossG.plus(processAllowanceG).toDecimalPlaces(4);
  const fineGoldRequiredG = toFineWeight(grossWithAllowanceG, params.purityPct);

  const rawMaterials = await prisma.rawMaterial.findMany({
    where: { companyId: params.companyId },
  });

  const goldStocks = rawMaterials.filter((m) => m.materialType === "GOLD_BAR" || m.metalType === "GOLD");
  let availableFineGoldG = D(0);
  for (const stock of goldStocks) {
    const pct = stock.purityPct ? D(stock.purityPct) : D(99.9);
    availableFineGoldG = availableFineGoldG.plus(toFineWeight(stock.stockQty, pct));
  }

  const shortageFineGoldG = availableFineGoldG.gte(fineGoldRequiredG)
    ? D(0)
    : fineGoldRequiredG.minus(availableFineGoldG).toDecimalPlaces(4);

  const karigars = await prisma.karigar.findMany({
    where: { companyId: params.companyId, isActive: true },
    include: {
      jobCards: {
        where: { currentStage: { not: "COMPLETED" } },
      },
    },
  });

  const rankedKarigars = karigars
    .map((k) => {
      const activeJobs = k.jobCards.length;
      const freeCapacity = Math.max(0, k.maxConcurrentJobs - activeJobs);
      const specialtyMatch = k.specialty.toLowerCase().includes(params.category.toLowerCase()) ? 1 : 0;
      return {
        id: k.id,
        code: k.code,
        name: k.name,
        specialty: k.specialty,
        activeJobs,
        maxConcurrentJobs: k.maxConcurrentJobs,
        freeCapacity,
        goldBalanceFineG: D(k.goldBalanceFineG).toFixed(3),
        specialtyMatch,
        score: specialtyMatch * 10 + freeCapacity * 2 - activeJobs,
      };
    })
    .sort((a, b) => b.score - a.score);

  const recommendedBatchSize = params.quantity > 25 ? 25 : params.quantity;
  const suggestedBatches = Math.ceil(params.quantity / recommendedBatchSize);
  const estimatedDays = Math.max(3, Math.ceil(params.quantity / 8) + (shortageFineGoldG.gt(0) ? 2 : 0));
  const estimatedDeliveryDate = new Date(Date.now() + estimatedDays * 24 * 60 * 60 * 1000);

  return {
    totalPieceGoldG: totalGrossG.toFixed(4),
    processAllowanceG: processAllowanceG.toFixed(4),
    grossWithAllowanceG: grossWithAllowanceG.toFixed(4),
    fineGoldRequiredG: fineGoldRequiredG.toFixed(4),
    availableFineGoldG: availableFineGoldG.toFixed(4),
    shortageFineGoldG: shortageFineGoldG.toFixed(4),
    hasShortage: shortageFineGoldG.gt(0),
    suggestedBatches,
    recommendedBatchSize,
    estimatedDays,
    estimatedDeliveryDate: estimatedDeliveryDate.toISOString(),
    rankedKarigars,
  };
}

/**
 * Deterministic Fine-Metal Variance Monitor for a JobCard.
 */
export function evaluateJobCardVariance(params: {
  issuedFineGoldG: string | number;
  returnedProductG: string | number;
  recoveredScrapG: string | number;
  remainingGoldG: string | number;
  purityPct: string | number;
  tolerancePct: string | number;
}) {
  const issuedFine = D(params.issuedFineGoldG);
  const accountedGross = D(params.returnedProductG)
    .plus(D(params.recoveredScrapG))
    .plus(D(params.remainingGoldG));
  const accountedFine = toFineWeight(accountedGross, params.purityPct);
  const varianceFine = issuedFine.minus(accountedFine).toDecimalPlaces(4);
  const variancePct = issuedFine.gt(0)
    ? varianceFine.abs().div(issuedFine).mul(100).toDecimalPlaces(2)
    : D(0);
  const tolerancePct = D(params.tolerancePct);
  const isAbnormal = issuedFine.gt(0) && variancePct.gt(tolerancePct) && D(params.returnedProductG).gt(0);

  return {
    issuedFineG: issuedFine.toFixed(4),
    accountedFineG: accountedFine.toFixed(4),
    varianceFineG: varianceFine.toFixed(4),
    variancePct: variancePct.toFixed(2),
    tolerancePct: tolerancePct.toFixed(2),
    isAbnormal,
  };
}

/**
 * AI Inventory & Sales Intelligence using actual historical records.
 * Clearly indicates when historical sales volume is insufficient for forecasting.
 */
export async function computeInventoryAndSalesIntelligence(companyId: string) {
  const now = new Date();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [products, saleItems, totalInvoices] = await Promise.all([
    prisma.product.findMany({
      where: { companyId },
      include: { images: true },
    }),
    prisma.saleItem.findMany({
      where: { saleInvoice: { companyId, soldAt: { gte: ninetyDaysAgo } } },
      include: { saleInvoice: { select: { soldAt: true } } },
    }),
    prisma.saleInvoice.count({ where: { companyId } }),
  ]);

  const lowStock = products.filter((p) => p.status === "IN_STOCK" && p.stockQty <= p.reorderLevel);
  const slowMoving = products.filter((p) => {
    if (p.status !== "IN_STOCK" || p.stockQty <= 0) return false;
    const refDate = p.lastSoldAt ?? p.createdAt;
    return refDate <= ninetyDaysAgo;
  });

  const salesByProduct = new Map<string, { name: string; code: string; qty: number; revenue: number }>();
  for (const item of saleItems) {
    const prev = salesByProduct.get(item.productId) ?? {
      name: item.productName,
      code: item.productCode,
      qty: 0,
      revenue: 0,
    };
    prev.qty += item.qty;
    prev.revenue += Number(item.lineTotal);
    salesByProduct.set(item.productId, prev);
  }

  const bestSellers = Array.from(salesByProduct.entries())
    .map(([productId, val]) => ({ productId, ...val }))
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  const recentSalesCount = saleItems.filter((s) => s.saleInvoice.soldAt >= thirtyDaysAgo).length;
  const forecastStatus =
    totalInvoices < 10
      ? {
          reliable: false,
          message: `Insufficient historical sales data (${totalInvoices} invoice(s) recorded; at least 10 invoices across multiple weeks are required for reliable demand forecasting).`,
          projectedMonthlyUnits: null as number | null,
        }
      : {
          reliable: true,
          message: `Based on ${recentSalesCount} item(s) sold in the last 30 days.`,
          projectedMonthlyUnits: recentSalesCount,
        };

  return {
    lowStock: lowStock.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      category: p.category,
      stockQty: p.stockQty,
      reorderLevel: p.reorderLevel,
    })),
    slowMoving: slowMoving.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      category: p.category,
      daysInStock: Math.floor((now.getTime() - (p.lastSoldAt ?? p.createdAt).getTime()) / 86400000),
      netWeightG: p.netWeightG.toString(),
    })),
    bestSellers,
    replenishmentRecommendations: lowStock.map((p) => ({
      productId: p.id,
      code: p.code,
      name: p.name,
      suggestedOrderQty: Math.max(2, p.reorderLevel * 2 - p.stockQty),
      reason: `Stock (${p.stockQty}) is at/below reorder threshold (${p.reorderLevel}).`,
    })),
    forecastStatus,
  };
}
