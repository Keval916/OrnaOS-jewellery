import { D, roundWeight, toFineWeight } from "@/lib/decimal";

/** Exact weight arithmetic for tagging. All values are grams, 4 decimal places. */
export interface WeightBreakdown {
  grossG: string;
  stoneG: string;
  netMetalG: string;
  fineGoldG: string;
}

export function weightBreakdown(grossG: string, stoneG: string, purityPct: number): WeightBreakdown {
  const gross = D(grossG);
  const stone = D(stoneG || 0);
  const net = gross.minus(stone);
  return {
    grossG: roundWeight(gross),
    stoneG: roundWeight(stone),
    netMetalG: roundWeight(net),
    fineGoldG: roundWeight(toFineWeight(net, purityPct)),
  };
}

/** Returns an error message, or null when the weights can be tagged. */
export function validateTaggableWeights(grossG: string, stoneG: string): string | null {
  const gross = D(grossG);
  const stone = D(stoneG || 0);
  if (!gross.isFinite() || gross.lte(0)) return "Gross weight must be greater than zero";
  if (stone.lt(0)) return "Stone weight cannot be negative";
  if (stone.gte(gross)) return "Stone weight must be less than the gross weight";
  if (gross.minus(stone).lt("0.0001")) return "Net metal weight is too small to tag";
  return null;
}
