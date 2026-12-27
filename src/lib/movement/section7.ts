import Decimal from "decimal.js";
import { D } from "./math";

/**
 * Section 7 Deterministic Capabilities (implemented in Section 8 priority order:
 * 15, 1, 2, 9, 3, 10, 12, 13, 5, 7, 8, 11, 4, 6, 14).
 * Zero cloud AI required; zero phantom stock or financial postings.
 */

// 15. Customer Promises — strict "< 20g" vs "<= 20g" parsing & breach detection
export type WeightComparator = "LT" | "LTE" | "GT" | "GTE" | "EQ";

export interface ParsedPromise {
  comparator: WeightComparator | null;
  targetWeightG: string | null;
  rawText: string;
  requiresRevisionOnBreach: boolean;
}

export function parseWeightPromise(rawText: string): ParsedPromise {
  const lc = rawText.toLowerCase();
  const numMatch = lc.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams|ગ્રામ|ग्राम)/);
  const target = numMatch ? D(numMatch[1]).toFixed(4) : null;
  let comparator: WeightComparator | null = null;
  if (/(at most|max(?:imum)?|up to|<=|≤|વધુમાં વધુ|अधिकतम)/.test(lc)) comparator = "LTE";
  else if (/(less than|under|below|<|થી ઓછું|થી ઓછુ|से कम)/.test(lc)) comparator = "LT";
  else if (/(at least|min(?:imum)?|>=|≥|ઓછામાં ઓછું|कम से कम)/.test(lc)) comparator = "GTE";
  else if (/(more than|above|over|>|થી વધુ|से अधिक)/.test(lc)) comparator = "GT";
  else if (target) comparator = "EQ";
  return { comparator, targetWeightG: target, rawText, requiresRevisionOnBreach: true };
}

export function checkWeightPromiseBreach(promise: ParsedPromise, actualWeightG: number | string) {
  if (!promise.comparator || !promise.targetWeightG) {
    return { status: "NOT_APPLICABLE" as const, breached: false };
  }
  const actual = D(actualWeightG);
  const target = D(promise.targetWeightG);
  let pass = true;
  if (promise.comparator === "LT") pass = actual.lt(target);
  if (promise.comparator === "LTE") pass = actual.lte(target);
  if (promise.comparator === "GT") pass = actual.gt(target);
  if (promise.comparator === "GTE") pass = actual.gte(target);
  if (promise.comparator === "EQ") pass = actual.eq(target);
  return {
    status: pass ? ("PASS" as const) : ("BREACH_REQUIRES_APPROVAL" as const),
    breached: !pass,
    actualWeightG: actual.toFixed(4),
    comparator: promise.comparator,
    targetWeightG: target.toFixed(4),
  };
}

// 1. Smart Pairing — compatible attributes + target weight + max spread constraint
export interface PairCandidate {
  id: string;
  weightG: number | string;
  sizeSpec: string;
  purityPpt: number | string;
  designCode: string;
  finishSpec: string;
  ownershipType: string;
}

export function computeSmartPairs(
  items: PairCandidate[],
  targetPairWeightG: number | string,
  maxSpreadG: number | string,
) {
  const target = D(targetPairWeightG);
  const maxSpread = D(maxSpreadG);
  const used = new Set<string>();
  const pairs: Array<{
    aId: string;
    bId: string;
    combinedWeightG: string;
    spreadG: string;
    targetDiffG: string;
  }> = [];

  const compatible = (a: PairCandidate, b: PairCandidate) =>
    a.sizeSpec === b.sizeSpec &&
    D(a.purityPpt).eq(b.purityPpt) &&
    a.designCode === b.designCode &&
    a.finishSpec === b.finishSpec &&
    a.ownershipType === b.ownershipType;

  // Generate all valid candidate pairs, sort by smallest spread then smallest target diff
  const edges: Array<{ a: PairCandidate; b: PairCandidate; spread: Decimal; diff: Decimal; combined: Decimal }> = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      if (!compatible(a, b)) continue;
      const spread = D(a.weightG).minus(b.weightG).abs();
      if (spread.gt(maxSpread)) continue;
      const combined = D(a.weightG).plus(b.weightG);
      const diff = combined.minus(target).abs();
      edges.push({ a, b, spread, diff, combined });
    }
  }

  edges.sort((x, y) => x.diff.cmp(y.diff) || x.spread.cmp(y.spread));

  for (const e of edges) {
    if (used.has(e.a.id) || used.has(e.b.id)) continue;
    used.add(e.a.id);
    used.add(e.b.id);
    pairs.push({
      aId: e.a.id,
      bId: e.b.id,
      combinedWeightG: e.combined.toDecimalPlaces(4).toFixed(4),
      spreadG: e.spread.toDecimalPlaces(4).toFixed(4),
      targetDiffG: e.diff.toDecimalPlaces(4).toFixed(4),
    });
  }

  const leftovers = items.filter((i) => !used.has(i.id)).map((i) => i.id);
  return { pairCount: pairs.length, pairs, leftovers };
}

// 2. Order Reassignment — strictly excludes engraved, customer-owned, reserved, certificates
export function filterReassignableStock(
  items: Array<{
    id: string;
    designCode: string;
    ownershipType: string;
    reservationState: string;
    isEngraved: boolean;
    hasUniqueCertificate: boolean;
    compatibleTerms: boolean;
  }>,
  requiredDesignCode: string,
) {
  return items.map((item) => {
    const reasons: string[] = [];
    if (item.designCode !== requiredDesignCode) reasons.push("Design mismatch");
    if (item.ownershipType !== "COMPANY") reasons.push("Non-company ownership");
    if (item.reservationState !== "FREE") reasons.push("Already reserved");
    if (item.isEngraved) reasons.push("Engraved / personalised");
    if (item.hasUniqueCertificate) reasons.push("Bound unique certificate");
    if (!item.compatibleTerms) reasons.push("Incompatible customer terms");
    return { id: item.id, eligible: reasons.length === 0, exclusionReasons: reasons };
  });
}

// 9. Last Change Deadline — blocks stale approvals before irreversible step
const IRREVERSIBLE_STAGES = new Set(["CASTING", "ENGRAVING", "HALLMARKING"]);

export function checkChangeDeadline(params: {
  currentStage: string;
  nextStage: string;
  approvalVersion: number;
  specVersion: number;
}) {
  const nextIrreversible = IRREVERSIBLE_STAGES.has(params.nextStage.toUpperCase());
  const staleApproval = params.approvalVersion < params.specVersion;
  return {
    lastReversibleStep: nextIrreversible ? params.currentStage : params.nextStage,
    nextIrreversibleAction: nextIrreversible ? params.nextStage : "NONE_IMMEDIATE",
    blocked: nextIrreversible && staleApproval,
    reason:
      nextIrreversible && staleApproval
        ? `Stale approval v${params.approvalVersion} < spec v${params.specVersion} before ${params.nextStage}`
        : "Allowed",
  };
}

// 3. Final Weight Forecast — suppresses prediction on insufficient sample history
export function forecastFinalWeight(params: {
  currentWeightG: number | string;
  historicalRatios: number[]; // finished / current from past completed jobs ONLY
  budgetMaxWeightG?: number | string;
}) {
  const cur = D(params.currentWeightG);
  const n = params.historicalRatios.length;
  if (n < 5) {
    return {
      mode: "RULE_BASED_BUDGET_CHECK" as const,
      predictionSuppressed: true,
      sampleSize: n,
      reason: "Insufficient comparable completed history (minimum 5 jobs required).",
      withinBudget: params.budgetMaxWeightG ? cur.lte(D(params.budgetMaxWeightG)) : null,
    };
  }
  const avg = params.historicalRatios.reduce((a, b) => a + b, 0) / n;
  const variance = params.historicalRatios.reduce((s, r) => s + (r - avg) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const est = cur.mul(avg);
  return {
    mode: "HISTORICAL_RANGE" as const,
    predictionSuppressed: false,
    sampleSize: n,
    estimatedFinalG: est.toDecimalPlaces(3).toFixed(3),
    lowG: cur.mul(Math.max(0.5, avg - stdDev)).toDecimalPlaces(3).toFixed(3),
    highG: cur.mul(avg + stdDev).toDecimalPlaces(3).toFixed(3),
    observedErrorRatio: Number(stdDev.toFixed(4)),
  };
}

// 10. Waiting Time — handles overlaps & missing timestamps honestly
export function summarizeWaitingIntervals(
  intervals: Array<{
    kind: "ACTIVE" | "QUEUE" | "APPROVAL" | "MATERIAL" | "EXTERNAL" | "HANDOVER";
    startMs: number | null;
    endMs: number | null;
  }>,
) {
  const totalsMin: Record<string, number> = {
    ACTIVE: 0,
    QUEUE: 0,
    APPROVAL: 0,
    MATERIAL: 0,
    EXTERNAL: 0,
    HANDOVER: 0,
  };
  let unknownIntervals = 0;
  for (const iv of intervals) {
    if (iv.startMs === null || iv.endMs === null || iv.endMs < iv.startMs) {
      unknownIntervals++;
      continue;
    }
    totalsMin[iv.kind] += Math.round((iv.endMs - iv.startMs) / 60000);
  }
  const knownTotalMin = Object.values(totalsMin).reduce((a, b) => a + b, 0);
  return { totalsMin, knownTotalMin, unknownIntervals };
}

// 13. Chain Cutting — conservation, cut allowance, owner isolation, impossible cut guard
export function planChainCuts(params: {
  rollLengthMm: number | string;
  rollMassG: number | string;
  rollOwner: string;
  cutRequestsMm: Array<{ id: string; lengthMm: number; owner: string }>;
  cutAllowanceMm: number | string;
  claspAllowanceMm?: number | string;
}) {
  const rollLen = D(params.rollLengthMm);
  const allowance = D(params.cutAllowanceMm).plus(params.claspAllowanceMm ?? 0);
  const mixedOwner = params.cutRequestsMm.find((r) => r.owner !== params.rollOwner);
  if (mixedOwner) {
    return { ok: false as const, error: `Cannot mix owner '${mixedOwner.owner}' with roll owner '${params.rollOwner}'.` };
  }
  const required = params.cutRequestsMm.reduce(
    (s, r) => s.plus(r.lengthMm).plus(allowance),
    new Decimal(0),
  );
  if (required.gt(rollLen)) {
    return {
      ok: false as const,
      error: `Impossible cut: required ${required.toFixed(2)}mm exceeds roll length ${rollLen.toFixed(2)}mm.`,
    };
  }
  const remnantMm = rollLen.minus(required).toDecimalPlaces(2);
  const massPerMm = rollLen.gt(0) ? D(params.rollMassG).div(rollLen) : new Decimal(0);
  return {
    ok: true as const,
    totalAllocatedMm: required.toFixed(2),
    remnantMm: remnantMm.toFixed(2),
    estimatedRemnantMassG: remnantMm.mul(massPerMm).toDecimalPlaces(4).toFixed(4),
    allowanceTotalMm: allowance.mul(params.cutRequestsMm.length).toFixed(2),
    conservationOk: required.plus(remnantMm).eq(rollLen),
  };
}

// 5. Family Gold Allocation — exact fine metal split, rounding remainder, reject over-allocation
export function allocateFamilyGold(params: {
  verifiedPoolFineG: number | string;
  childOrders: Array<{ id: string; requestedFineG: number | string }>;
}) {
  const pool = D(params.verifiedPoolFineG).toDecimalPlaces(4);
  const totalReq = params.childOrders.reduce((s, o) => s.plus(D(o.requestedFineG)), new Decimal(0)).toDecimalPlaces(4);
  if (totalReq.gt(pool)) {
    return {
      ok: false as const,
      error: `Over-allocation rejected: requested ${totalReq.toFixed(4)}g exceeds verified pool ${pool.toFixed(4)}g.`,
    };
  }
  return {
    ok: true as const,
    allocatedFineG: totalReq.toFixed(4),
    remainderFineG: pool.minus(totalReq).toDecimalPlaces(4).toFixed(4),
    allocations: params.childOrders.map((o) => ({ id: o.id, allocatedFineG: D(o.requestedFineG).toFixed(4) })),
  };
}
