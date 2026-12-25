/**
 * Pure form helpers for customer price rules. No React here, so the rules can be
 * unit-tested with scripts/verify-pricing.ts.
 */
import type { MakingType } from "@/lib/pricing/engine";

/** Form strings for the customer price rules. Empty string means "not set". */
export type PriceRuleForm = {
  priceList: "" | "SHOWROOM" | "WORKSHOP";
  makingDiscountPct: string;
  makingOverrideType: "" | MakingType;
  makingOverrideVal: string;
  wastageOverridePct: string;
  rateAdjustmentPerGram: string;
  gstOverridePct: string;
};

export const EMPTY_PRICE_RULES: PriceRuleForm = {
  priceList: "",
  makingDiscountPct: "",
  makingOverrideType: "",
  makingOverrideVal: "",
  wastageOverridePct: "",
  rateAdjustmentPerGram: "",
  gstOverridePct: "",
};

type StoredCustomer = Partial<Record<keyof PriceRuleForm, string | null>>;

/** Reads the rules stored on a customer row (Decimals arrive as strings). */
export function priceRulesFromCustomer(c: StoredCustomer): PriceRuleForm {
  return {
    priceList: (c.priceList as PriceRuleForm["priceList"]) || "",
    makingDiscountPct: c.makingDiscountPct ?? "",
    makingOverrideType: (c.makingOverrideType as PriceRuleForm["makingOverrideType"]) || "",
    makingOverrideVal: c.makingOverrideVal ?? "",
    wastageOverridePct: c.wastageOverridePct ?? "",
    rateAdjustmentPerGram: c.rateAdjustmentPerGram ?? "",
    gstOverridePct: c.gstOverridePct ?? "",
  };
}

export function hasPriceRules(c: StoredCustomer): boolean {
  return Object.values(priceRulesFromCustomer(c)).some((v) => v !== "");
}

const NUMERIC_FIELDS: Array<keyof PriceRuleForm> = [
  "makingDiscountPct",
  "makingOverrideVal",
  "wastageOverridePct",
  "rateAdjustmentPerGram",
  "gstOverridePct",
];

/** Returns an error message for the first invalid field, or null when the form is valid. */
export function validatePriceRules(f: PriceRuleForm): string | null {
  for (const key of NUMERIC_FIELDS) {
    const v = f[key];
    if (v.trim() !== "" && !Number.isFinite(Number(v))) return `${key} must be a number`;
  }
  if (f.makingOverrideType && f.makingOverrideVal.trim() === "") return "Making override needs a value";
  if (f.makingOverrideType === "PERCENTAGE" && Number(f.makingOverrideVal) > 100) return "Percentage making override cannot exceed 100";
  return null;
}

/** API payload. Empty fields become null, which clears them on the server. */
export function priceRulesPayload(f: PriceRuleForm) {
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  return {
    priceList: f.priceList || null,
    makingDiscountPct: num(f.makingDiscountPct),
    makingOverrideType: f.makingOverrideType || null,
    makingOverrideVal: num(f.makingOverrideVal),
    wastageOverridePct: num(f.wastageOverridePct),
    rateAdjustmentPerGram: num(f.rateAdjustmentPerGram),
    gstOverridePct: num(f.gstOverridePct),
  };
}

