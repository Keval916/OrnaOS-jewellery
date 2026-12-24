import { D, type NumericInput } from "@/lib/decimal";
import Decimal from "decimal.js";

/**
 * Pricing engine for sales invoices. Pure functions only (no database access),
 * so every rule can be unit-verified. All money is Decimal, rounded HALF_UP to
 * 2 decimals at each stored step. Per-unit values are rounded first, then
 * multiplied by quantity (the same order the sales route has always used).
 */

export const PRICE_LISTS = ["SHOWROOM", "WORKSHOP"] as const;
export type PriceList = (typeof PRICE_LISTS)[number];
export type MakingType = "PER_GRAM" | "FIXED" | "PERCENTAGE";

/** Per-customer overrides. Every field is optional; null/undefined means "use the default". */
export interface CustomerPriceRule {
  priceList?: PriceList | null;
  /** Percent off the making charge, 0 to 100. */
  makingDiscountPct?: NumericInput | null;
  /** Replaces the product's making charge type and value for this customer. */
  makingOverrideType?: MakingType | null;
  makingOverrideVal?: NumericInput | null;
  /** Replaces the product's wastage percent for this customer. */
  wastageOverridePct?: NumericInput | null;
  /** Signed rupees per gram added to the market metal rate for this customer. */
  rateAdjustmentPerGram?: NumericInput | null;
  /** Replaces the company default GST percent for this customer. */
  gstOverridePct?: NumericInput | null;
}

export interface PricedProduct {
  netWeightG: NumericInput;
  makingChargeType: MakingType;
  makingChargeVal: NumericInput;
  stoneCharges: NumericInput;
  wastagePct: NumericInput;
}

export interface LinePriceResult {
  priceList: PriceList;
  ratePerGram: string;
  netWeightG: string;
  wastagePct: string;
  chargeableWeightG: string;
  metalValue: string;
  makingCharge: string;
  stoneCharge: string;
  unitTaxable: string;
  qty: number;
  lineTaxable: string;
}

export interface InvoiceTotalsResult {
  taxableBeforeDiscount: string;
  discount: string;
  taxable: string;
  gstPct: string;
  gstAmount: string;
  oldGoldCredit: string;
  walletValue: string;
  grandTotal: string;
  /** Amount the customer still has to pay (never negative). */
  payable: string;
  /** Credit left over when old gold and wallet exceed the bill. Must be refunded or kept as wallet credit. */
  creditDue: string;
}

const HUNDRED = D(100);

function nonNegative(value: NumericInput, label: string): Decimal {
  const v = D(value);
  if (v.isNaN() || v.lt(0)) throw new Error(`${label} must be zero or more`);
  return v;
}

function percentage(value: NumericInput, label: string): Decimal {
  const v = D(value);
  if (v.isNaN() || v.lt(0) || v.gt(100)) throw new Error(`${label} must be between 0 and 100`);
  return v;
}

/** Resolves the GST percent for one customer: their override if set, otherwise the company default. */
export function resolveGstPct(companyDefaultGstPct: NumericInput, rule?: CustomerPriceRule | null): Decimal {
  if (rule?.gstOverridePct !== undefined && rule?.gstOverridePct !== null) {
    return percentage(rule.gstOverridePct, "GST override");
  }
  return percentage(companyDefaultGstPct, "Company GST");
}

function roundMoneyDec(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function makingFor(type: MakingType, value: NumericInput, netWeightG: Decimal, metalValue: Decimal): Decimal {
  if (type === "PER_GRAM") return roundMoneyDec(netWeightG.mul(D(value)));
  if (type === "FIXED") return roundMoneyDec(D(value));
  return roundMoneyDec(metalValue.mul(D(value)).div(HUNDRED));
}

/**
 * Prices one unit of a product for one customer, then multiplies by qty.
 * Without a rule, the result matches calculateJewelleryPrice in src/lib/decimal.ts.
 */
export function priceLine(input: {
  product: PricedProduct;
  qty: number;
  marketRatePerGram: NumericInput;
  rule?: CustomerPriceRule | null;
  waiveMaking?: boolean;
}): LinePriceResult {
  const { product, rule } = input;
  if (!Number.isInteger(input.qty) || input.qty < 1) throw new Error("Quantity must be a whole number of 1 or more");

  const netWeightG = D(product.netWeightG);
  if (netWeightG.lte(0)) throw new Error("Net weight must be greater than zero");

  const rateAdjustment = D(rule?.rateAdjustmentPerGram ?? 0);
  const ratePerGram = nonNegative(input.marketRatePerGram, "Market rate").plus(rateAdjustment);
  if (ratePerGram.lte(0)) throw new Error("Effective rate per gram must be greater than zero");

  const wastagePct = rule?.wastageOverridePct !== undefined && rule?.wastageOverridePct !== null
    ? nonNegative(rule.wastageOverridePct, "Wastage override")
    : nonNegative(product.wastagePct, "Wastage");
  const chargeableWeightG = netWeightG.mul(HUNDRED.plus(wastagePct)).div(HUNDRED);
  const metalValue = roundMoneyDec(chargeableWeightG.mul(ratePerGram));

  const overrideType = rule?.makingOverrideType ?? null;
  const makingType: MakingType = overrideType ?? product.makingChargeType;
  const makingVal: NumericInput = overrideType ? (rule?.makingOverrideVal ?? 0) : product.makingChargeVal;
  let makingCharge = makingFor(makingType, makingVal, netWeightG, metalValue);

  const makingDiscount = percentage(rule?.makingDiscountPct ?? 0, "Making discount");
  if (makingDiscount.gt(0)) {
    makingCharge = roundMoneyDec(makingCharge.mul(HUNDRED.minus(makingDiscount)).div(HUNDRED));
  }
  if (input.waiveMaking) makingCharge = D(0);

  const stoneCharge = roundMoneyDec(nonNegative(product.stoneCharges, "Stone charges"));
  const unitTaxable = metalValue.plus(makingCharge).plus(stoneCharge);

  return {
    priceList: rule?.priceList ?? "SHOWROOM",
    ratePerGram: ratePerGram.toFixed(2),
    netWeightG: netWeightG.toFixed(4),
    wastagePct: wastagePct.toFixed(4),
    chargeableWeightG: chargeableWeightG.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    metalValue: metalValue.toFixed(2),
    makingCharge: makingCharge.toFixed(2),
    stoneCharge: stoneCharge.toFixed(2),
    unitTaxable: unitTaxable.toFixed(2),
    qty: input.qty,
    lineTaxable: unitTaxable.mul(input.qty).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
  };
}

/**
 * Invoice totals. The invoice discount reduces the taxable value BEFORE GST, so GST
 * is charged on the discounted amount. Old gold and wallet credit settle the bill
 * after tax. Any credit beyond the bill is reported as creditDue, never dropped.
 */
export function computeInvoiceTotals(input: {
  lines: LinePriceResult[];
  discount?: NumericInput;
  gstPct: NumericInput;
  oldGoldCredit?: NumericInput;
  walletValue?: NumericInput;
}): InvoiceTotalsResult {
  const round = (v: Decimal) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const taxableBeforeDiscount = round(input.lines.reduce((sum, line) => sum.plus(D(line.lineTaxable)), D(0)));
  const discount = round(nonNegative(input.discount ?? 0, "Discount"));
  if (discount.gt(taxableBeforeDiscount)) throw new Error("Discount cannot exceed the taxable value of the bill");

  const taxable = taxableBeforeDiscount.minus(discount);
  const gstPct = percentage(input.gstPct, "GST");
  const gstAmount = round(taxable.mul(gstPct).div(HUNDRED));
  const oldGoldCredit = round(nonNegative(input.oldGoldCredit ?? 0, "Old gold credit"));
  const walletValue = round(nonNegative(input.walletValue ?? 0, "Wallet value"));

  const grandTotal = round(taxable.plus(gstAmount).minus(oldGoldCredit).minus(walletValue));
  const payable = grandTotal.lt(0) ? D(0) : grandTotal;
  const creditDue = grandTotal.lt(0) ? grandTotal.negated() : D(0);

  return {
    taxableBeforeDiscount: taxableBeforeDiscount.toFixed(2),
    discount: discount.toFixed(2),
    taxable: taxable.toFixed(2),
    gstPct: gstPct.toFixed(4),
    gstAmount: gstAmount.toFixed(2),
    oldGoldCredit: oldGoldCredit.toFixed(2),
    walletValue: walletValue.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
    payable: payable.toFixed(2),
    creditDue: creditDue.toFixed(2),
  };
}

/** Shape of the customer price fields as stored on the Customer row (Decimal or string or null). */
export interface CustomerPriceRow {
  priceList?: string | null;
  makingDiscountPct?: NumericInput | null;
  makingOverrideType?: string | null;
  makingOverrideVal?: NumericInput | null;
  wastageOverridePct?: NumericInput | null;
  rateAdjustmentPerGram?: NumericInput | null;
  gstOverridePct?: NumericInput | null;
}

/**
 * Maps a stored customer row to a rule. Unknown stored codes are rejected so that a
 * typo in the database can never silently change a price.
 */
export function customerPriceRuleFrom(row: CustomerPriceRow): CustomerPriceRule {
  const priceList = row.priceList ?? null;
  if (priceList !== null && !(PRICE_LISTS as readonly string[]).includes(priceList)) {
    throw new Error(`Unknown price list "${priceList}" on customer`);
  }
  const makingType = row.makingOverrideType ?? null;
  if (makingType !== null && !["PER_GRAM", "FIXED", "PERCENTAGE"].includes(makingType)) {
    throw new Error(`Unknown making override type "${makingType}" on customer`);
  }
  const rule: CustomerPriceRule = {
    priceList: priceList as PriceList | null,
    makingDiscountPct: row.makingDiscountPct ?? null,
    makingOverrideType: makingType as MakingType | null,
    makingOverrideVal: row.makingOverrideVal ?? null,
    wastageOverridePct: row.wastageOverridePct ?? null,
    rateAdjustmentPerGram: row.rateAdjustmentPerGram ?? null,
    gstOverridePct: row.gstOverridePct ?? null,
  };
  if (rule.makingOverrideType && (rule.makingOverrideVal === null || rule.makingOverrideVal === undefined)) {
    throw new Error("Customer making override needs a value");
  }
  return rule;
}
