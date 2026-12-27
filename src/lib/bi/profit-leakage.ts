import Decimal from "decimal.js";

export type LeakageCategory =
  | "POLICY_DISCOUNT_EXCEEDED"
  | "MISSING_MAKING_CHARGE"
  | "UNRECORDED_REPAIR_CHARGE"
  | "GOLD_VARIANCE_DISCREPANCY"
  | "RATE_DEVIATION"
  | "HIGH_REFUND_RATIO";

export type LeakageBucket =
  | "CONFIRMED_ERROR"
  | "APPROVED_EXCEPTION"
  | "POTENTIAL_DISCREPANCY"
  | "EXPECTED_COST";

export interface ProfitExceptionItem {
  id: string;
  sourceType: "SALE_INVOICE" | "SALE_ITEM" | "REPAIR_ORDER" | "JOB_CARD" | "SALES_RETURN";
  sourceId: string;
  referenceNo: string;
  date: string;
  department: "SHOWROOM" | "REPAIR" | "MANUFACTURING";
  category: LeakageCategory;
  bucket: LeakageBucket;
  title: string;
  explanation: string;
  expectedAmount: string;
  actualAmount: string;
  leakageAmount: string;
  approved: boolean;
  href: string;
}

export interface ProfitLeakageSummary {
  potentialLeakageINR: string;
  confirmedLeakageINR: string;
  approvedExceptionsINR: string;
  totalSalesAnalysedINR: string;
  invoiceCount: number;
  jobCardCount: number;
  repairCount: number;
  returnCount: number;
  byDepartment: Record<"SHOWROOM" | "REPAIR" | "MANUFACTURING", string>;
  exceptions: ProfitExceptionItem[];
}

export interface ProfitPolicyConfig {
  /** Max allowed invoice discount % before flagging for owner approval (default 5%) */
  maxDiscountPct: number;
  /** Max allowed deviation % between billed ratePerGram and reference live rate (default 3%) */
  maxRateDeviationPct: number;
  /** Minimum fine gold variance grams to flag in manufacturing (default 0.05g) */
  minGoldVarianceG: number;
}

export const DEFAULT_PROFIT_POLICY: ProfitPolicyConfig = {
  maxDiscountPct: 5,
  maxRateDeviationPct: 3,
  minGoldVarianceG: 0.05,
};

function D(v: string | number | Decimal | null | undefined): Decimal {
  if (v === null || v === undefined || v === "") return new Decimal(0);
  try {
    return new Decimal(v);
  } catch {
    return new Decimal(0);
  }
}

export interface ProfitInputData {
  ratesMap: Record<string, number>;
  approvedDiscountEntityIds: Set<string>;
  invoices: Array<{
    id: string;
    invoiceNo: string;
    createdAt: Date | string;
    subtotal: string | Decimal;
    discountAmount: string | Decimal;
    gstAmount: string | Decimal;
    grandTotal: string | Decimal;
    items: Array<{
      id: string;
      productCode: string;
      productName: string;
      qty: number;
      netWeightG: string | Decimal;
      purityLabel: string;
      ratePerGram: string | Decimal;
      metalValue: string | Decimal;
      makingCharge: string | Decimal;
      stoneCharge: string | Decimal;
      lineTotal: string | Decimal;
    }>;
  }>;
  returns: Array<{
    id: string;
    returnNo: string;
    saleInvoiceId: string;
    refundAmount: string | Decimal;
    reason: string;
    returnedAt: Date | string;
  }>;
  repairs: Array<{
    id: string;
    repairNo: string;
    itemDescription: string;
    estimatedCharge: string | Decimal;
    finalCharge: string | Decimal | null;
    status: string;
    dueDate: Date | string;
  }>;
  jobCards: Array<{
    id: string;
    jobCardNo: string;
    varianceFineG: string | Decimal;
    currentStage: string;
    updatedAt?: Date | string;
    dueDate: Date | string;
  }>;
}

/**
 * Deterministic Decimal.js Profit Leakage Detector.
 * - Never double-counts a discrepancy (unique deterministic IDs per source + category).
 * - Never accuses an employee; frames findings strictly as verification exceptions.
 * - Separates approved discounts from unapproved potential leakage.
 */
export function analyzeProfitLeakage(
  data: ProfitInputData,
  policy: ProfitPolicyConfig = DEFAULT_PROFIT_POLICY,
): ProfitLeakageSummary {
  const exceptions: ProfitExceptionItem[] = [];
  const seenKeys = new Set<string>();
  const ref24k = D(data.ratesMap["24K (999)"] ?? data.ratesMap["22K (916)"] ?? 0);

  let totalSales = D(0);
  let potentialLeakage = D(0);
  let confirmedLeakage = D(0);
  let approvedExceptions = D(0);
  const deptTotals: Record<"SHOWROOM" | "REPAIR" | "MANUFACTURING", Decimal> = {
    SHOWROOM: D(0),
    REPAIR: D(0),
    MANUFACTURING: D(0),
  };

  function addException(item: ProfitExceptionItem) {
    const key = `${item.sourceType}:${item.sourceId}:${item.category}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    exceptions.push(item);

    const amt = D(item.leakageAmount);
    if (amt.lte(0)) return;
    if (item.bucket === "APPROVED_EXCEPTION") {
      approvedExceptions = approvedExceptions.plus(amt);
    } else if (item.bucket === "CONFIRMED_ERROR") {
      confirmedLeakage = confirmedLeakage.plus(amt);
      deptTotals[item.department] = deptTotals[item.department].plus(amt);
    } else if (item.bucket === "POTENTIAL_DISCREPANCY") {
      potentialLeakage = potentialLeakage.plus(amt);
      deptTotals[item.department] = deptTotals[item.department].plus(amt);
    }
  }

  for (const inv of data.invoices) {
    const sub = D(inv.subtotal);
    const disc = D(inv.discountAmount);
    totalSales = totalSales.plus(D(inv.grandTotal));

    // 1. Discount exceeding authorised policy %
    if (sub.gt(0) && disc.gt(0)) {
      const discPct = disc.div(sub).mul(100);
      if (discPct.gt(policy.maxDiscountPct)) {
        const allowedDisc = sub.mul(policy.maxDiscountPct).div(100).toDecimalPlaces(2);
        const excess = disc.minus(allowedDisc).toDecimalPlaces(2);
        const isApproved = data.approvedDiscountEntityIds.has(inv.id);
        addException({
          id: `disc-${inv.id}`,
          sourceType: "SALE_INVOICE",
          sourceId: inv.id,
          referenceNo: inv.invoiceNo,
          date: new Date(inv.createdAt).toISOString(),
          department: "SHOWROOM",
          category: "POLICY_DISCOUNT_EXCEEDED",
          bucket: isApproved ? "APPROVED_EXCEPTION" : "POTENTIAL_DISCREPANCY",
          title: `Discount ${discPct.toFixed(2)}% exceeds ${policy.maxDiscountPct}% policy`,
          explanation: isApproved
            ? "Authorised discount approval recorded; excluded from unapproved leakage."
            : `Allowed discount was ₹${allowedDisc.toFixed(2)}, billed ₹${disc.toFixed(2)}. Verify owner approval.`,
          expectedAmount: allowedDisc.toFixed(2),
          actualAmount: disc.toFixed(2),
          leakageAmount: excess.gt(0) ? excess.toFixed(2) : "0.00",
          approved: isApproved,
          href: `/showroom/sales`,
        });
      }
    }

    // 2. Per-item missing making charge & gold rate deviation check
    for (const item of inv.items) {
      const making = D(item.makingCharge);
      const netWt = D(item.netWeightG);
      const billedRate = D(item.ratePerGram);
      if (making.lte(0) && netWt.gt(0)) {
        addException({
          id: `mk-${item.id}`,
          sourceType: "SALE_ITEM",
          sourceId: item.id,
          referenceNo: `${inv.invoiceNo} / ${item.productCode}`,
          date: new Date(inv.createdAt).toISOString(),
          department: "SHOWROOM",
          category: "MISSING_MAKING_CHARGE",
          bucket: "CONFIRMED_ERROR",
          title: `Zero making charge billed on ${item.productName}`,
          explanation: `No making charge recorded for ${netWt.toFixed(3)} g item. Verify if zero-making promo applied.`,
          expectedAmount: "0.00",
          actualAmount: "0.00",
          leakageAmount: "0.00",
          approved: false,
          href: `/showroom/sales`,
        });
      }

      const refRate = D(data.ratesMap[item.purityLabel] ?? 0);
      if (refRate.gt(0) && billedRate.gt(0) && billedRate.lt(refRate)) {
        const devPct = refRate.minus(billedRate).div(refRate).mul(100);
        if (devPct.gt(policy.maxRateDeviationPct)) {
          const diffINR = refRate.minus(billedRate).mul(netWt).mul(item.qty).toDecimalPlaces(2);
          addException({
            id: `rate-${item.id}`,
            sourceType: "SALE_ITEM",
            sourceId: item.id,
            referenceNo: `${inv.invoiceNo} / ${item.productCode}`,
            date: new Date(inv.createdAt).toISOString(),
            department: "SHOWROOM",
            category: "RATE_DEVIATION",
            bucket: "POTENTIAL_DISCREPANCY",
            title: `Billed rate ${devPct.toFixed(1)}% below current ${item.purityLabel} rate`,
            explanation: `Historical bill used ₹${billedRate.toFixed(2)}/g vs reference ₹${refRate.toFixed(2)}/g. Verify historical rate-lock or date rate.`,
            expectedAmount: refRate.mul(netWt).mul(item.qty).toFixed(2),
            actualAmount: billedRate.mul(netWt).mul(item.qty).toFixed(2),
            leakageAmount: diffINR.gt(0) ? diffINR.toFixed(2) : "0.00",
            approved: false,
            href: `/showroom/sales`,
          });
        }
      }
    }
  }

  // 3. Delivered repairs with missing/lower final charge vs estimate
  for (const r of data.repairs) {
    if (r.status === "DELIVERED") {
      const est = D(r.estimatedCharge);
      const fin = r.finalCharge !== null ? D(r.finalCharge) : D(0);
      if (est.gt(0) && fin.lt(est)) {
        const diff = est.minus(fin).toDecimalPlaces(2);
        addException({
          id: `rep-${r.id}`,
          sourceType: "REPAIR_ORDER",
          sourceId: r.id,
          referenceNo: r.repairNo,
          date: new Date(r.dueDate).toISOString(),
          department: "REPAIR",
          category: "UNRECORDED_REPAIR_CHARGE",
          bucket: "POTENTIAL_DISCREPANCY",
          title: `Repair delivered below estimated charge (${r.itemDescription})`,
          explanation: `Estimated ₹${est.toFixed(2)}, final recorded ₹${fin.toFixed(2)}. Verify waived fee or pending receipt.`,
          expectedAmount: est.toFixed(2),
          actualAmount: fin.toFixed(2),
          leakageAmount: diff.toFixed(2),
          approved: false,
          href: `/showroom/exchange-repairs`,
        });
      }
    }
  }

  // 4. Manufacturing fine gold variance beyond tolerance
  for (const jc of data.jobCards) {
    const variance = D(jc.varianceFineG);
    if (variance.abs().gt(policy.minGoldVarianceG) && variance.gt(0)) {
      const exposure = ref24k.gt(0) ? variance.mul(ref24k).toDecimalPlaces(2) : D(0);
      addException({
        id: `jc-${jc.id}`,
        sourceType: "JOB_CARD",
        sourceId: jc.id,
        referenceNo: jc.jobCardNo,
        date: new Date(jc.updatedAt ?? jc.dueDate).toISOString(),
        department: "MANUFACTURING",
        category: "GOLD_VARIANCE_DISCREPANCY",
        bucket: "POTENTIAL_DISCREPANCY",
        title: `Fine gold variance of ${variance.toFixed(4)} g pending verification`,
        explanation: `Verify recovered dust, pending scrap, scale calibration & measurements before settlement.`,
        expectedAmount: "0.00",
        actualAmount: exposure.toFixed(2),
        leakageAmount: exposure.toFixed(2),
        approved: false,
        href: `/manufacturing/job-cards?code=${encodeURIComponent(jc.jobCardNo)}`,
      });
    }
  }

  // Sort highest financial impact first
  exceptions.sort((a, b) => D(b.leakageAmount).cmp(D(a.leakageAmount)));

  return {
    potentialLeakageINR: potentialLeakage.toDecimalPlaces(2).toFixed(2),
    confirmedLeakageINR: confirmedLeakage.toDecimalPlaces(2).toFixed(2),
    approvedExceptionsINR: approvedExceptions.toDecimalPlaces(2).toFixed(2),
    totalSalesAnalysedINR: totalSales.toDecimalPlaces(2).toFixed(2),
    invoiceCount: data.invoices.length,
    jobCardCount: data.jobCards.length,
    repairCount: data.repairs.length,
    returnCount: data.returns.length,
    byDepartment: {
      SHOWROOM: deptTotals.SHOWROOM.toDecimalPlaces(2).toFixed(2),
      REPAIR: deptTotals.REPAIR.toDecimalPlaces(2).toFixed(2),
      MANUFACTURING: deptTotals.MANUFACTURING.toDecimalPlaces(2).toFixed(2),
    },
    exceptions,
  };
}
