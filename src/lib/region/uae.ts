import { D } from "@/lib/decimal";

/** Official UAE Central Bank fixed USD -> AED exchange rate peg. */
export const USD_TO_AED_PEG = 3.6725;
export const TROY_OUNCE_TO_GRAMS = 31.1034768;

/**
 * Standard Dubai Gold & Jewellery Group (DGJG) retail board premium over raw
 * international XAU/USD interbank spot (covers bullion import, assaying & retail spread).
 * Matches Google / Gulf News Dubai 24K retail rate (e.g. $3,577.63 -> spot 422.42 -> retail 431.25 AED/g).
 */
export const DUBAI_DEFAULT_RETAIL_PREMIUM_PCT = 2.09;

/** Rounds a rate to the official Dubai Gold Souk / DGJG 0.25 AED increment. */
export function roundToDubaiQuarterAed(value: number | string): string {
  const num = Number(value || 0);
  return (Math.round(num * 4) / 4).toFixed(2);
}

/** UAE Federal Tax Authority (FTA) jewellery VAT constants. */
export const UAE_STANDARD_VAT_PCT = 5;
export const UAE_BULLION_VAT_PCT = 0; // Investment-grade >= 99% purity (24K bars/coins) is zero-rated in UAE.

/** UAE Ministry of Economy goAML DPMS cash KYC threshold. */
export const UAE_AML_CASH_THRESHOLD_AED = 55000;

export type AppRegion = "IN" | "AE";
export type AppCurrency = "INR" | "AED";

export interface DubaiRateRow {
  purityLabel: "24K (999)" | "22K (916)" | "21K (875)" | "18K (750)" | "14K (585)" | "Silver 999";
  metalType: "GOLD" | "SILVER";
  purityPct: number;
  ratePerGramAed: string;
}

/**
 * Formats an amount in INR (₹1,25,000.00) or AED (AED 1,250.00) with exact 2 decimals.
 */
export function formatMoney(value: string | number, currency: AppCurrency = "INR"): string {
  const num = Number(value || 0);
  if (currency === "AED") {
    return `AED ${num.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Derives Dubai / UAE AED-per-gram live rates from international XAU/USD & XAG/USD spot prices.
 * Applies the standard Dubai retail board premium (default +2.09%) and rounds to 0.25 AED steps
 * so rates match Google / Gulf News / Dubai Gold & Jewellery Group (DGJG).
 */
export function computeDubaiLiveRatesFromUsdOz(
  xauUsdPerOz: number,
  xagUsdPerOz: number,
  retailMarginPct = DUBAI_DEFAULT_RETAIL_PREMIUM_PCT
): DubaiRateRow[] {
  const mult = D(1).plus(D(retailMarginPct).div(100));
  const raw24kSpot = D(xauUsdPerOz).mul(USD_TO_AED_PEG).div(TROY_OUNCE_TO_GRAMS);
  const fine24kAed = raw24kSpot.mul(mult);
  const silver999Aed = D(xagUsdPerOz)
    .mul(USD_TO_AED_PEG)
    .div(TROY_OUNCE_TO_GRAMS)
    .mul(mult);

  // Use DGJG 0.25 AED rounding step for gold rates so board matches Dubai market standard.
  const r24 = roundToDubaiQuarterAed(fine24kAed.toNumber());
  const r22 = roundToDubaiQuarterAed(fine24kAed.mul(22).div(24).toNumber());
  const r21 = roundToDubaiQuarterAed(fine24kAed.mul(21).div(24).toNumber());
  const r18 = roundToDubaiQuarterAed(fine24kAed.mul(18).div(24).toNumber());
  const r14 = roundToDubaiQuarterAed(fine24kAed.mul(14).div(24).toNumber());

  return [
    { purityLabel: "24K (999)", metalType: "GOLD", purityPct: 99.9, ratePerGramAed: r24 },
    { purityLabel: "22K (916)", metalType: "GOLD", purityPct: 91.6, ratePerGramAed: r22 },
    { purityLabel: "21K (875)", metalType: "GOLD", purityPct: 87.5, ratePerGramAed: r21 },
    { purityLabel: "18K (750)", metalType: "GOLD", purityPct: 75.0, ratePerGramAed: r18 },
    { purityLabel: "14K (585)", metalType: "GOLD", purityPct: 58.5, ratePerGramAed: r14 },
    { purityLabel: "Silver 999", metalType: "SILVER", purityPct: 99.9, ratePerGramAed: silver999Aed.toFixed(2) },
  ];
}

export function computeDubaiRawSpot24kAed(xauUsdPerOz: number): string {
  return D(xauUsdPerOz).mul(USD_TO_AED_PEG).div(TROY_OUNCE_TO_GRAMS).toFixed(2);
}

export interface UaeVatResult {
  taxableAed: string;
  vatRatePct: number;
  vatAmountAed: string;
  totalPayableAed: string;
  treatment: "STANDARD_5_PCT" | "ZERO_RATED_BULLION" | "REVERSE_CHARGE_RCM";
  explanation: string;
}

/**
 * Exact Decimal.js UAE FTA VAT calculation for retail jewellery, 24K investment bullion, and B2B Reverse Charge.
 */
export function computeUaeVat(input: {
  taxableAmountAed: string | number;
  purityLabel: string;
  isInvestmentBullion?: boolean;
  isReverseChargeB2B?: boolean;
}): UaeVatResult {
  const taxable = D(input.taxableAmountAed || 0);
  const is24k = /24\s*k|999|995/i.test(input.purityLabel);

  if (input.isReverseChargeB2B) {
    return {
      taxableAed: taxable.toFixed(2),
      vatRatePct: 0,
      vatAmountAed: "0.00",
      totalPayableAed: taxable.toFixed(2),
      treatment: "REVERSE_CHARGE_RCM",
      explanation: "B2B UAE Gold Reverse Charge Mechanism (Cabinet Decision No. 25 of 2018): Buyer accounts for 5% VAT.",
    };
  }

  if (input.isInvestmentBullion && is24k) {
    return {
      taxableAed: taxable.toFixed(2),
      vatRatePct: UAE_BULLION_VAT_PCT,
      vatAmountAed: "0.00",
      totalPayableAed: taxable.toFixed(2),
      treatment: "ZERO_RATED_BULLION",
      explanation: "Zero-Rated (0% VAT): Investment-grade precious metal (≥ 99% purity).",
    };
  }

  const vat = taxable.mul(UAE_STANDARD_VAT_PCT).div(100).toDecimalPlaces(2);
  const total = taxable.plus(vat);
  return {
    taxableAed: taxable.toFixed(2),
    vatRatePct: UAE_STANDARD_VAT_PCT,
    vatAmountAed: vat.toFixed(2),
    totalPayableAed: total.toFixed(2),
    treatment: "STANDARD_5_PCT",
    explanation: "Standard UAE 5% VAT applied on retail jewellery taxable value.",
  };
}

/**
 * Checks whether UAE DPMS goAML KYC (Emirates ID / Passport) is required.
 */
export function isUaeAmlKycRequired(paymentMode: string, totalAed: string | number): boolean {
  const isCash = paymentMode.toUpperCase() === "CASH";
  return isCash && D(totalAed || 0).gte(UAE_AML_CASH_THRESHOLD_AED);
}

/** Valid UAE TRN check (15 digits starting with 100). */
export function isValidUaeTrn(trn: string): boolean {
  const clean = trn.replace(/\D/g, "");
  return /^100\d{12}$/.test(clean);
}
