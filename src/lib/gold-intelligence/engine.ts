import { D } from "@/lib/decimal";

export type GoldFindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM";

export interface GoldIntelFinding {
  id: string;
  category:
    | "NEGATIVE_SCOPE"
    | "KARIGAR_BALANCE_DRIFT"
    | "EXCESS_WASTAGE"
    | "IMPOSSIBLE_WEIGHT_GAIN"
    | "OVERDUE_CUSTODY"
    | "REPEAT_SALES_RETURN";
  severity: GoldFindingSeverity;
  entityType: string;
  entityRef: string;
  title: string;
  evidence: string;
  impactFineG: string;
  impactInr: string;
  recommendedAction: string;
}

export interface GoldIntelInput {
  referenceRate24k: string | number;
  varianceTolerancePct: string | number;
  overdueDaysThreshold?: number;
  ledgerEntries: Array<{
    accountScope: string;
    karigarId: string | null;
    direction: "IN" | "OUT";
    grossWeightG: string | number;
    fineWeightG: string | number;
  }>;
  karigars: Array<{
    id: string;
    code: string;
    name: string;
    goldBalanceFineG: string | number;
    wastageAllowancePct: string | number;
  }>;
  jobCards: Array<{
    id: string;
    jobCardNo: string;
    karigarName: string | null;
    currentStage: string;
    issuedGoldG: string | number;
    issuedFineGoldG: string | number;
    returnedProductG: string | number;
    recoveredScrapG: string | number;
    remainingGoldG: string | number;
    varianceFineG: string | number;
    purityPct: string | number;
    dueDate: Date;
  }>;
  invoicesWithReturns: Array<{
    id: string;
    invoiceNo: string;
    grandTotal: string | number;
    returns: Array<{ returnNo: string; refundAmount: string | number }>;
  }>;
  now?: Date;
}

export interface GoldIntelScopeSummary {
  scope: string;
  inFineG: string;
  outFineG: string;
  netFineG: string;
  estimatedValueInr: string;
  isNegative: boolean;
}

export interface GoldIntelReport {
  generatedAt: string;
  referenceRate24k: string;
  healthScore: number;
  totalFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  totalFineAtRiskG: string;
  totalInrAtRisk: string;
  scopes: GoldIntelScopeSummary[];
  findings: GoldIntelFinding[];
  disclaimer: string;
}

/**
 * Pure deterministic Orna Gold Intelligence Engine.
 * - Uses Decimal.js exclusively (never floats or LLM guesses).
 * - Never writes off losses or assigns blame automatically; produces auditable evidence only.
 */
export function runGoldIntelligenceAnalysis(input: GoldIntelInput): GoldIntelReport {
  const now = input.now ?? new Date();
  const rate24k = D(input.referenceRate24k || 0);
  const companyTolerancePct = D(input.varianceTolerancePct || 1.5);
  const overdueThreshold = input.overdueDaysThreshold ?? 3;
  const findings: GoldIntelFinding[] = [];

  // 1. Aggregate fine-gold conservation by ledger scope
  const scopeMap = new Map<string, { inFine: ReturnType<typeof D>; outFine: ReturnType<typeof D> }>();
  const karigarLedgerMap = new Map<string, ReturnType<typeof D>>();

  for (const e of input.ledgerEntries) {
    const fine = D(e.fineWeightG || 0);
    const cur = scopeMap.get(e.accountScope) ?? { inFine: D(0), outFine: D(0) };
    if (e.direction === "IN") cur.inFine = cur.inFine.plus(fine);
    else cur.outFine = cur.outFine.plus(fine);
    scopeMap.set(e.accountScope, cur);

    if (e.accountScope === "KARIGAR" && e.karigarId) {
      const kBal = karigarLedgerMap.get(e.karigarId) ?? D(0);
      karigarLedgerMap.set(e.karigarId, e.direction === "IN" ? kBal.plus(fine) : kBal.minus(fine));
    }
  }

  const scopes: GoldIntelScopeSummary[] = Array.from(scopeMap.entries()).map(([scope, v]) => {
    const net = v.inFine.minus(v.outFine).toDecimalPlaces(4);
    const isNegative = net.lt(0);
    if (isNegative) {
      const absFine = net.abs();
      findings.push({
        id: `NEG-SCOPE-${scope}`,
        category: "NEGATIVE_SCOPE",
        severity: "CRITICAL",
        entityType: "MetalLedgerScope",
        entityRef: scope,
        title: `Negative fine-gold balance in ${scope}`,
        evidence: `Ledger IN ${v.inFine.toFixed(4)}g − OUT ${v.outFine.toFixed(4)}g = ${net.toFixed(4)}g fine.`,
        impactFineG: absFine.toFixed(4),
        impactInr: absFine.mul(rate24k).toDecimalPlaces(2).toFixed(2),
        recommendedAction: `Verify opening stock or missing METAL IN entry for ${scope}. Do not auto-zero.`,
      });
    }
    return {
      scope,
      inFineG: v.inFine.toFixed(4),
      outFineG: v.outFine.toFixed(4),
      netFineG: net.toFixed(4),
      estimatedValueInr: net.mul(rate24k).toDecimalPlaces(2).toFixed(2),
      isNegative,
    };
  });

  // 2. Karigar cached balance vs authoritative MetalLedgerEntry sum
  for (const k of input.karigars) {
    const cached = D(k.goldBalanceFineG || 0).toDecimalPlaces(4);
    const ledger = (karigarLedgerMap.get(k.id) ?? D(0)).toDecimalPlaces(4);
    const diff = cached.minus(ledger).abs();
    if (diff.gt(D("0.001"))) {
      findings.push({
        id: `DRIFT-${k.code}`,
        category: "KARIGAR_BALANCE_DRIFT",
        severity: diff.gte(1) ? "CRITICAL" : "HIGH",
        entityType: "Karigar",
        entityRef: k.code,
        title: `Karigar balance sync drift: ${k.name} (${k.code})`,
        evidence: `Cached balance ${cached.toFixed(4)}g vs ledger sum ${ledger.toFixed(4)}g (diff ${diff.toFixed(4)}g fine).`,
        impactFineG: diff.toFixed(4),
        impactInr: diff.mul(rate24k).toDecimalPlaces(2).toFixed(2),
        recommendedAction: "Audit recent job card issue/return/scrap entries and rebuild cached balance from MetalLedger.",
      });
    }
  }

  // 3. Job card wastage, impossible gain, and overdue custody
  for (const jc of input.jobCards) {
    const issuedGross = D(jc.issuedGoldG || 0);
    const issuedFine = D(jc.issuedFineGoldG || 0);
    const outPlusScrap = D(jc.returnedProductG || 0).plus(D(jc.recoveredScrapG || 0));
    const varianceFine = D(jc.varianceFineG || 0);

    if (issuedGross.gt(0) && outPlusScrap.gt(issuedGross.mul(D("1.001")))) {
      const gainGross = outPlusScrap.minus(issuedGross);
      const gainFine = gainGross.mul(D(jc.purityPct || 0)).div(100).toDecimalPlaces(4);
      findings.push({
        id: `GAIN-${jc.jobCardNo}`,
        category: "IMPOSSIBLE_WEIGHT_GAIN",
        severity: "CRITICAL",
        entityType: "JobCard",
        entityRef: jc.jobCardNo,
        title: `Impossible weight gain on ${jc.jobCardNo}`,
        evidence: `Returned + scrap (${outPlusScrap.toFixed(4)}g) exceeds issued (${issuedGross.toFixed(4)}g) by ${gainGross.toFixed(4)}g gross.`,
        impactFineG: gainFine.toFixed(4),
        impactInr: gainFine.mul(rate24k).toDecimalPlaces(2).toFixed(2),
        recommendedAction: "Check for added solder/stones/alloy or incorrect scale tare reading.",
      });
    }

    if (issuedFine.gt(0) && varianceFine.gt(0)) {
      const varPct = varianceFine.div(issuedFine).mul(100);
      if (varPct.gt(companyTolerancePct)) {
        findings.push({
          id: `WASTAGE-${jc.jobCardNo}`,
          category: "EXCESS_WASTAGE",
          severity: varPct.gt(companyTolerancePct.mul(2)) ? "CRITICAL" : "HIGH",
          entityType: "JobCard",
          entityRef: jc.jobCardNo,
          title: `Excess fine-gold variance on ${jc.jobCardNo} (${varPct.toFixed(2)}%)`,
          evidence: `Unexplained fine loss ${varianceFine.toFixed(4)}g vs ${companyTolerancePct.toFixed(2)}% tolerance (Karigar: ${jc.karigarName || "Unassigned"}).`,
          impactFineG: varianceFine.toFixed(4),
          impactInr: varianceFine.mul(rate24k).toDecimalPlaces(2).toFixed(2),
          recommendedAction: "Perform physical weigh-in, check scrap tray, and require owner approval before settlement.",
        });
      }
    }

    if (jc.currentStage !== "COMPLETED" && issuedFine.gt(0) && jc.dueDate < now) {
      const overdueDays = Math.floor((now.getTime() - jc.dueDate.getTime()) / 86_400_000);
      if (overdueDays >= overdueThreshold) {
        findings.push({
          id: `OVERDUE-${jc.jobCardNo}`,
          category: "OVERDUE_CUSTODY",
          severity: overdueDays >= 15 ? "HIGH" : "MEDIUM",
          entityType: "JobCard",
          entityRef: jc.jobCardNo,
          title: `Overdue gold custody: ${jc.jobCardNo} (${overdueDays}d late)`,
          evidence: `${issuedFine.toFixed(4)}g fine held in ${jc.currentStage} by ${jc.karigarName || "Unassigned"}.`,
          impactFineG: issuedFine.toFixed(4),
          impactInr: issuedFine.mul(rate24k).toDecimalPlaces(2).toFixed(2),
          recommendedAction: "Verify physical custody status and update expected completion date.",
        });
      }
    }
  }

  // 4. Repeat or over-refunded sales returns
  for (const inv of input.invoicesWithReturns) {
    if (inv.returns.length === 0) continue;
    const totalRefund = inv.returns.reduce((s, r) => s.plus(D(r.refundAmount || 0)), D(0));
    const grandTotal = D(inv.grandTotal || 0);
    if (inv.returns.length >= 2 || (grandTotal.gt(0) && totalRefund.gt(grandTotal))) {
      const excess = grandTotal.gt(0) && totalRefund.gt(grandTotal) ? totalRefund.minus(grandTotal) : totalRefund;
      findings.push({
        id: `RET-${inv.invoiceNo}`,
        category: "REPEAT_SALES_RETURN",
        severity: totalRefund.gt(grandTotal) ? "CRITICAL" : "HIGH",
        entityType: "SaleInvoice",
        entityRef: inv.invoiceNo,
        title: `Multiple/excess sales returns on ${inv.invoiceNo} (${inv.returns.length} returns)`,
        evidence: `Total refunded ₹${totalRefund.toFixed(2)} against invoice total ₹${grandTotal.toFixed(2)}.`,
        impactFineG: "0.0000",
        impactInr: excess.toDecimalPlaces(2).toFixed(2),
        recommendedAction: "Verify physical restocked pieces and customer receivable balance before closing books.",
      });
    }
  }

  // Sort by severity then INR impact desc
  const rank: Record<GoldFindingSeverity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
  findings.sort((a, b) => rank[a.severity] - rank[b.severity] || Number(b.impactInr) - Number(a.impactInr));

  const criticalCount = findings.filter((f) => f.severity === "CRITICAL").length;
  const highCount = findings.filter((f) => f.severity === "HIGH").length;
  const mediumCount = findings.filter((f) => f.severity === "MEDIUM").length;
  const penalty = criticalCount * 18 + highCount * 8 + mediumCount * 3;
  const healthScore = Math.max(0, 100 - penalty);

  const totalFineAtRiskG = findings.reduce((s, f) => s.plus(D(f.impactFineG)), D(0));
  const totalInrAtRisk = findings.reduce((s, f) => s.plus(D(f.impactInr)), D(0));

  return {
    generatedAt: now.toISOString(),
    referenceRate24k: rate24k.toFixed(2),
    healthScore,
    totalFindings: findings.length,
    criticalCount,
    highCount,
    mediumCount,
    totalFineAtRiskG: totalFineAtRiskG.toFixed(4),
    totalInrAtRisk: totalInrAtRisk.toFixed(2),
    scopes,
    findings,
    disclaimer:
      "Evidence-based ledger diagnostics only. Flags highlight discrepancies for physical inspection and authorized approval; OrnaOS never writes off gold or assigns blame automatically.",
  };
}
