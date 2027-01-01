import { D } from "@/lib/decimal";
import { convertToGrams, type SupportedWeightUnit } from "./protocols";

export interface WeightValidationInput {
  grossWeight: string | number;
  tareWeight?: string | number;
  stoneWeight?: string | number;
  unit?: SupportedWeightUnit;
  maxCapacityG?: string | number;
  isStable?: boolean;
  isOverload?: boolean;
  measuredAtIso?: string;
  maxStaleSeconds?: number;
  allowZeroOrNegative?: boolean;
  purityPct?: string | number;
  ratePerGram?: string | number;
  makingChargeVal?: string | number;
  makingChargeType?: "PER_GRAM" | "FIXED" | "PERCENTAGE";
}

export interface WeightValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  grossWeightG: string;
  tareWeightG: string;
  stoneWeightG: string;
  netWeightG: string;
  fineGoldEqG: string;
  estimatedValuationINR: string;
}

/**
 * Exact-decimal real-time weight engine for Orna SmartWeigh.
 * Enforces:
 * - Zero / negative / overload / stale / unstable rejection
 * - Exact decimal arithmetic (no floating point drift)
 * - Net metal weight & fine gold equivalent calculation
 */
export function validateAndComputeWeight(input: WeightValidationInput): WeightValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unit: SupportedWeightUnit = input.unit ?? "g";

  const grossG = D(convertToGrams(input.grossWeight ?? 0, unit));
  const tareG = D(convertToGrams(input.tareWeight ?? 0, unit));
  const stoneG = D(input.stoneWeight ?? 0);
  const netG = grossG.minus(tareG).minus(stoneG);

  if (![grossG, tareG, stoneG, netG].every(n => n.isFinite())) {
    errors.push("Weight must be a finite numeric value.");
  }
  if (input.isOverload) {
    errors.push("Scale reported OVERLOAD. Remove item and re-tare before capturing weight.");
  }
  if (input.isStable === false) {
    errors.push("Weight reading is not yet stable. Wait for stability indicator.");
  }
  if (input.measuredAtIso) {
    const maxStaleMs = (input.maxStaleSeconds ?? 30) * 1000;
    const ageMs = Date.now() - new Date(input.measuredAtIso).getTime();
    if (!Number.isFinite(ageMs) || ageMs < -5000 || ageMs > maxStaleMs) {
      errors.push(`Stale reading rejected (${Math.round(ageMs / 1000)}s old). Capture a fresh reading.`);
    }
  }
  if (!input.allowZeroOrNegative && grossG.lte(0)) {
    errors.push("Gross weight must be greater than 0.000g.");
  }
  if (tareG.lt(0)) {
    errors.push("Tare weight cannot be negative.");
  }
  if (stoneG.lt(0)) {
    errors.push("Stone / non-metal weight cannot be negative.");
  }
  if (netG.lt(0)) {
    errors.push("Net metal weight cannot be negative (stone + tare exceeds gross weight).");
  }
  if (input.maxCapacityG !== undefined && grossG.gt(D(input.maxCapacityG))) {
    errors.push(`Gross weight (${grossG.toFixed(3)}g) exceeds device capacity (${D(input.maxCapacityG).toFixed(3)}g).`);
  }

  const purityPct = D(input.purityPct ?? 91.6);
  if (!purityPct.isFinite() || purityPct.lt(0) || purityPct.gt(100)) errors.push("Purity must be between 0 and 100 percent.");
  const fineEqG = netG.gt(0) ? netG.mul(purityPct).div(100) : D(0);

  const rate = D(input.ratePerGram ?? 0);
  const metalVal = netG.gt(0) && rate.gt(0) ? netG.mul(rate) : D(0);
  let makingVal = D(0);
  const mcVal = D(input.makingChargeVal ?? 0);
  if (!rate.isFinite() || rate.lt(0) || !mcVal.isFinite() || mcVal.lt(0)) errors.push("Rates and making charges must be finite non-negative values.");
  if (input.makingChargeType === "FIXED") {
    makingVal = mcVal;
  } else if (input.makingChargeType === "PERCENTAGE") {
    makingVal = metalVal.mul(mcVal).div(100);
  } else {
    makingVal = netG.gt(0) ? netG.mul(mcVal) : D(0);
  }
  const estimatedValuation = metalVal.plus(makingVal);

  if (stoneG.gt(0) && stoneG.gt(grossG.mul(0.8))) {
    warnings.push("Stone/non-metal weight exceeds 80% of gross weight — please verify physically.");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    grossWeightG: grossG.toFixed(4),
    tareWeightG: tareG.toFixed(4),
    stoneWeightG: stoneG.toFixed(4),
    netWeightG: netG.toFixed(4),
    fineGoldEqG: fineEqG.toFixed(4),
    estimatedValuationINR: estimatedValuation.toFixed(2),
  };
}
