import Decimal from "decimal.js";

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export type NumericInput = string | number | Decimal | { toString(): string } | null | undefined;

export function D(val: NumericInput): Decimal {
  if (val === null || val === undefined || val === "") {
    return new Decimal(0);
  }
  return new Decimal(val.toString());
}

export function roundWeight(val: NumericInput): string {
  return D(val).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

export function roundMoney(val: NumericInput): string {
  return D(val).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/**
 * Deterministic fine-metal normalization:
 * fineWeight = weight * (purityPct / 100)
 */
export function toFineWeight(weightG: NumericInput, purityPct: NumericInput): Decimal {
  return D(weightG).mul(D(purityPct)).div(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
}

export function formatINR(val: NumericInput): string {
  const num = D(val).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatWeight(val: NumericInput, unit = "g"): string {
  return `${D(val).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3)} ${unit}`;
}

export interface JewelleryPriceInput {
  netWeightG: NumericInput;
  ratePerGram: NumericInput;
  makingChargeType: "PER_GRAM" | "FIXED" | "PERCENTAGE";
  makingChargeVal: NumericInput;
  stoneCharges?: NumericInput;
  wastagePct?: NumericInput;
  gstPct?: NumericInput;
}

export function calculateJewelleryPrice(input: JewelleryPriceInput) {
  const netWt = D(input.netWeightG);
  const rate = D(input.ratePerGram);
  const wastagePct = D(input.wastagePct);
  const chargeableWt = netWt.mul(D(1).plus(wastagePct.div(100)));
  const metalValue = chargeableWt.mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let makingCharge = D(0);
  if (input.makingChargeType === "PER_GRAM") {
    makingCharge = netWt.mul(D(input.makingChargeVal)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else if (input.makingChargeType === "FIXED") {
    makingCharge = D(input.makingChargeVal).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else if (input.makingChargeType === "PERCENTAGE") {
    makingCharge = metalValue.mul(D(input.makingChargeVal).div(100)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  const stoneCharge = D(input.stoneCharges).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const taxableAmount = metalValue.plus(makingCharge).plus(stoneCharge);
  const gstPct = input.gstPct !== undefined ? D(input.gstPct) : D(3);
  const gstAmount = taxableAmount.mul(gstPct.div(100)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const totalAmount = taxableAmount.plus(gstAmount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    metalValue: metalValue.toFixed(2),
    makingCharge: makingCharge.toFixed(2),
    stoneCharge: stoneCharge.toFixed(2),
    taxableAmount: taxableAmount.toFixed(2),
    gstAmount: gstAmount.toFixed(2),
    totalAmount: totalAmount.toFixed(2),
  };
}

export const PURITY_PERCENT_MAP: Record<string, number> = {
  "24K (999)": 99.9,
  "24K": 99.9,
  "22K (916)": 91.6,
  "22K": 91.6,
  "21K (875)": 87.5,
  "21K": 87.5,
  "20K (833)": 83.3,
  "18K (750)": 75.0,
  "18K": 75.0,
  "14K (585)": 58.5,
  "14K": 58.5,
  "Silver 999": 99.9,
  "Silver 925": 92.5,
};

export function inferPurityPercent(purityLabel: string): number {
  const exact = PURITY_PERCENT_MAP[purityLabel];
  if (exact) return exact;
  const label = String(purityLabel || "").trim();
  if (label.includes("24") || label.includes("999")) return 99.9;
  if (label.includes("22") || label.includes("916")) return 91.6;
  if (label.includes("21") || label.includes("875")) return 87.5;
  if (label.includes("20") || label.includes("833")) return 83.3;
  if (label.includes("18") || label.includes("750")) return 75.0;
  if (label.includes("14") || label.includes("585")) return 58.5;
  if (label.includes("925")) return 92.5;
  throw new Error(`Unsupported purity label "${purityLabel}". Use 24K (999), 22K (916), 21K (875), 20K (833), 18K (750), 14K (585), Silver 999, or Silver 925.`);
}
