import Decimal from "decimal.js";
import { createHash } from "node:crypto";

export type Numeric = string | number | Decimal;

export function D(v: Numeric | null | undefined): Decimal {
  if (v === null || v === undefined || v === "") return new Decimal(0);
  return new Decimal(v);
}

/**
 * Canonical payload hash for idempotency verification:
 * same key + same payload => returns original result;
 * same key + different payload => throws IDEMPOTENCY_CONFLICT.
 */
export function hashMovementPayload(payload: unknown): string {
  const canonical = JSON.stringify(payload, (_k, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.keys(v)
        .sort()
        .reduce<Record<string, unknown>>((acc, key) => {
          acc[key] = (v as Record<string, unknown>)[key];
          return acc;
        }, {});
    }
    return v;
  });
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Fine grams = net metal grams × verified fineness (parts per thousand) / 1000.
 * Never infers purity from weight or images: returns null if purity is unverified or missing.
 */
export function calcFineGrams(
  netMetalWeightG: Numeric,
  purityPpt: Numeric | null | undefined,
  purityVerified: boolean,
): Decimal | null {
  if (!purityVerified || purityPpt === null || purityPpt === undefined) return null;
  const ppt = D(purityPpt);
  if (ppt.lte(0) || ppt.gt(1000)) {
    throw new Error(`Invalid purity fineness ppt: ${ppt.toString()}. Must be > 0 and <= 1000.`);
  }
  return D(netMetalWeightG).mul(ppt).div(1000).toDecimalPlaces(4);
}

/**
 * Conservation equation on exact fine-metal basis:
 * openingWIP + receipts + additions
 *   = outputs + recoverableReturns + samples + approvedLoss + closingWIP + unresolvedDifference
 * Tolerance changes escalation severity, NEVER erases variance.
 */
export function reconcileOperationMassBalance(input: {
  openingWipFineG: Numeric;
  receiptsFineG: Numeric;
  additionsFineG: Numeric;
  outputsFineG: Numeric;
  recoverableReturnsFineG: Numeric;
  samplesFineG: Numeric;
  approvedLossFineG: Numeric;
  closingWipFineG: Numeric;
  toleranceFineG?: Numeric;
}) {
  const totalIn = D(input.openingWipFineG)
    .plus(input.receiptsFineG)
    .plus(input.additionsFineG)
    .toDecimalPlaces(4);
  const totalAccounted = D(input.outputsFineG)
    .plus(input.recoverableReturnsFineG)
    .plus(input.samplesFineG)
    .plus(input.approvedLossFineG)
    .plus(input.closingWipFineG)
    .toDecimalPlaces(4);
  const unresolvedDifferenceFineG = totalIn.minus(totalAccounted).toDecimalPlaces(4);
  const tol = D(input.toleranceFineG ?? 0.05);
  const absDiff = unresolvedDifferenceFineG.abs();
  return {
    totalInFineG: totalIn.toFixed(4),
    totalAccountedFineG: totalAccounted.toFixed(4),
    unresolvedDifferenceFineG: unresolvedDifferenceFineG.toFixed(4),
    isBalanced: absDiff.eq(0),
    exceedsTolerance: absDiff.gt(tol),
    escalation: absDiff.eq(0)
      ? "NONE"
      : absDiff.lte(tol)
        ? "REVIEW_WITHIN_TOLERANCE"
        : "ESCALATE_UNRESOLVED",
  };
}

export interface TraySnapshot {
  trayCode: string;
  expectedIds: string[];
  observedIds: string[];
  expectedWeightG?: Numeric;
  observedWeightG?: Numeric;
}

export interface TrayDiffResult {
  trayCode: string;
  expectedCount: number;
  observedCount: number;
  countMatches: boolean;
  missingIds: string[];
  extraIds: string[];
  equalCountMismatch: boolean;
  crossTraySwapMatches: Array<{ id: string; foundInTray: string }>;
  swapDetected: boolean;
  weightDiffG: string;
  status: "MATCHED" | "SWAP_DETECTED" | "MISMATCH";
}

/**
 * Bidirectional ID-set reconciliation across ALL open trays.
 * Catches equal-count swaps (e.g. A1,B2 vs B1,A2 with identical weights).
 */
export function detectTraySwaps(trays: TraySnapshot[]): TrayDiffResult[] {
  const extraMap = new Map<string, string[]>();
  const prelim = trays.map((t) => {
    const exp = new Set(t.expectedIds.map((x) => x.trim()).filter(Boolean));
    const obs = new Set(t.observedIds.map((x) => x.trim()).filter(Boolean));
    const missingIds = Array.from(exp).filter((id) => !obs.has(id)).sort();
    const extraIds = Array.from(obs).filter((id) => !exp.has(id)).sort();
    for (const id of extraIds) {
      const list = extraMap.get(id) ?? [];
      list.push(t.trayCode);
      extraMap.set(id, list);
    }
    return { t, exp, obs, missingIds, extraIds };
  });

  return prelim.map(({ t, exp, obs, missingIds, extraIds }) => {
    const crossTraySwapMatches: Array<{ id: string; foundInTray: string }> = [];
    for (const id of missingIds) {
      const foundIn = (extraMap.get(id) ?? []).filter((c) => c !== t.trayCode);
      for (const f of foundIn) crossTraySwapMatches.push({ id, foundInTray: f });
    }
    const countMatches = exp.size === obs.size;
    const hasDiff = missingIds.length > 0 || extraIds.length > 0;
    const swapDetected = crossTraySwapMatches.length > 0 || (countMatches && hasDiff);
    const weightDiffG = D(t.observedWeightG ?? 0)
      .minus(D(t.expectedWeightG ?? 0))
      .toDecimalPlaces(4)
      .toFixed(4);

    return {
      trayCode: t.trayCode,
      expectedCount: exp.size,
      observedCount: obs.size,
      countMatches,
      missingIds,
      extraIds,
      equalCountMismatch: countMatches && hasDiff,
      crossTraySwapMatches,
      swapDetected,
      weightDiffG,
      status: !hasDiff ? "MATCHED" : swapDetected ? "SWAP_DETECTED" : "MISMATCH",
    };
  });
}

/**
 * Gujarati bounded-search alert message per Section 6A.
 */
export function buildGujaratiMissingHandoverHint(params: {
  displayName: string;
  permanentCode: string;
  lastLocation: string;
  expectedDestination: string;
}): string {
  return `${params.displayName} ${params.permanentCode} છેલ્લે ${params.lastLocation} પર ચકાસાઈ હતી. ${params.expectedDestination}માં પરત મૂક્યાની પુષ્ટિ બાકી છે.`;
}

/**
 * Detect missing device sequence numbers after offline reconnect (T10).
 */
export function checkSequenceGaps(seqNos: number[]): {
  sortedUnique: number[];
  missingSeqNos: number[];
  duplicateSeqNos: number[];
} {
  const counts = new Map<number, number>();
  for (const n of seqNos) counts.set(n, (counts.get(n) ?? 0) + 1);
  const duplicateSeqNos = Array.from(counts.entries())
    .filter(([, c]) => c > 1)
    .map(([n]) => n)
    .sort((a, b) => a - b);
  const sortedUnique = Array.from(counts.keys()).sort((a, b) => a - b);
  const missingSeqNos: number[] = [];
  for (let i = 1; i < sortedUnique.length; i++) {
    for (let gap = sortedUnique[i - 1] + 1; gap < sortedUnique[i]; gap++) {
      missingSeqNos.push(gap);
    }
  }
  return { sortedUnique, missingSeqNos, duplicateSeqNos };
}

/**
 * Prevent container hierarchy cycles (Section 3.2).
 */
export function wouldCreateCycle(
  parentMap: Map<string, string | null>,
  containerId: string,
  proposedParentId: string | null,
): boolean {
  let cur = proposedParentId;
  const seen = new Set<string>([containerId]);
  while (cur) {
    if (seen.has(cur)) return true;
    seen.add(cur);
    cur = parentMap.get(cur) ?? null;
  }
  return false;
}
