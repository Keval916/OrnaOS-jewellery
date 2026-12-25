/**
 * Pricing verification. Run with: npx tsx scripts/verify-pricing.ts
 *
 * Layer 1: hand-worked fixtures. Expected values were worked out on paper, and the
 *          arithmetic is written next to each one.
 * Layer 2: independent reference. A separate implementation using only integer paise
 *          and half-up integer division (no Decimal library). 3,000 seeded random
 *          invoices must match the engine to the paisa.
 * Layer 3: regression. With no customer rule, the engine must match the existing
 *          calculateJewelleryPrice() on random products.
 */
import assert from "node:assert/strict";
import { calculateJewelleryPrice } from "../src/lib/decimal";
import { computeInvoiceTotals, customerPriceRuleFrom, priceLine, resolveGstPct, type CustomerPriceRule, type PricedProduct } from "../src/lib/pricing/engine";
import { EMPTY_PRICE_RULES, hasPriceRules, priceRulesFromCustomer, priceRulesPayload, validatePriceRules } from "../src/lib/pricing/price-rules-form";

let checks = 0;
function check(label: string, actual: unknown, expected: unknown) {
  checks += 1;
  assert.deepEqual(actual, expected, label);
}

// ---------- Layer 1: hand-worked fixtures ----------
function layer1() {
  // F1: 10.000 g @ 7000/g, making 500/g. Metal 70000.00 + making 5000.00 = 75000.00.
  // GST 3% = 2250.00, total 77250.00.
  const f1 = priceLine({
    product: { netWeightG: "10.0000", makingChargeType: "PER_GRAM", makingChargeVal: "500", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "7000",
  });
  check("F1 metal", f1.metalValue, "70000.00");
  check("F1 making", f1.makingCharge, "5000.00");
  check("F1 taxable", f1.lineTaxable, "75000.00");
  const t1 = computeInvoiceTotals({ lines: [f1], gstPct: 3 });
  check("F1 gst", t1.gstAmount, "2250.00");
  check("F1 total", t1.grandTotal, "77250.00");

  // F2: 12.5 g with 8% wastage = 13.5 g chargeable @ 6500 = 87750.00. Making fixed 3000. Stone 1500.
  // Unit taxable 92250.00. Qty 2 = 184500.00. Discount 4500 -> taxable 180000.00.
  // GST 3% of 180000 = 5400.00. Total 185400.00. Old gold 20000 -> payable 165400.00.
  const f2 = priceLine({
    product: { netWeightG: "12.5000", makingChargeType: "FIXED", makingChargeVal: "3000", stoneCharges: "1500", wastagePct: "8" },
    qty: 2, marketRatePerGram: "6500",
  });
  check("F2 chargeable", f2.chargeableWeightG, "13.5000");
  check("F2 unit taxable", f2.unitTaxable, "92250.00");
  check("F2 line", f2.lineTaxable, "184500.00");
  const t2 = computeInvoiceTotals({ lines: [f2], discount: 4500, gstPct: 3, oldGoldCredit: 20000 });
  check("F2 taxable", t2.taxable, "180000.00");
  check("F2 gst on discounted base", t2.gstAmount, "5400.00");
  check("F2 grand total", t2.grandTotal, "165400.00");
  check("F2 payable", t2.payable, "165400.00");
  check("F2 credit due", t2.creditDue, "0.00");

  // F3: customer rule. Market 7200, adjustment -50 -> 7150. Product wastage 10%, rule overrides to 5%.
  // Chargeable 8.000 g x 1.05 = 8.4000 g. Metal 8.4 x 7150 = 60060.00.
  // Making override PERCENTAGE 12% of metal = 7207.20, then 10% customer discount = 6486.48.
  // Unit taxable 66546.48. Customer GST override 1.5% (company default 3%):
  // GST 998.1972 -> 998.20. Total 67544.68.
  const rule3: CustomerPriceRule = {
    priceList: "SHOWROOM",
    makingDiscountPct: 10,
    makingOverrideType: "PERCENTAGE",
    makingOverrideVal: 12,
    wastageOverridePct: 5,
    rateAdjustmentPerGram: -50,
    gstOverridePct: 1.5,
  };
  const p3: PricedProduct = { netWeightG: "8.0000", makingChargeType: "PER_GRAM", makingChargeVal: "999", stoneCharges: "0", wastagePct: "10" };
  const f3 = priceLine({ product: p3, qty: 1, marketRatePerGram: "7200", rule: rule3 });
  check("F3 rate", f3.ratePerGram, "7150.00");
  check("F3 metal", f3.metalValue, "60060.00");
  check("F3 making", f3.makingCharge, "6486.48");
  check("F3 unit taxable", f3.unitTaxable, "66546.48");
  const gst3 = resolveGstPct(3, rule3);
  check("F3 gst pct", gst3.toFixed(4), "1.5000");
  const t3 = computeInvoiceTotals({ lines: [f3], gstPct: gst3 });
  check("F3 gst", t3.gstAmount, "998.20");
  check("F3 total", t3.grandTotal, "67544.68");

  // F4: GST base after discount. Metal 100000.00 (20 g @ 5000), discount 10000.
  // Taxable 90000.00, GST 2700.00 (the old route charged 3000.00), total 92700.00.
  const f4 = priceLine({
    product: { netWeightG: "20", makingChargeType: "FIXED", makingChargeVal: "0", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "5000",
  });
  const t4 = computeInvoiceTotals({ lines: [f4], discount: 10000, gstPct: 3 });
  check("F4 gst", t4.gstAmount, "2700.00");
  check("F4 total", t4.grandTotal, "92700.00");

  // F5: old gold and wallet exceed the bill. Taxable 10000, GST 300, total 10300.
  // Credit 12000 -> grand -1700. Payable 0.00. Credit due 1700.00 (the old route dropped this).
  const f5 = priceLine({
    product: { netWeightG: "2", makingChargeType: "FIXED", makingChargeVal: "0", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "5000",
  });
  const t5 = computeInvoiceTotals({ lines: [f5], gstPct: 3, oldGoldCredit: 12000 });
  check("F5 grand", t5.grandTotal, "-1700.00");
  check("F5 payable", t5.payable, "0.00");
  check("F5 credit due", t5.creditDue, "1700.00");

  // F6: making waived (wallet redemption). Only metal + stone remain: 5000 metal + 0 making.
  const f6 = priceLine({
    product: { netWeightG: "1", makingChargeType: "FIXED", makingChargeVal: "800", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "5000", waiveMaking: true,
  });
  check("F6 making waived", f6.makingCharge, "0.00");
  check("F6 taxable", f6.unitTaxable, "5000.00");

  // F7: half-up rounding. 0.125 g x 1 per gram = 0.125 -> 0.13 (banker's rounding would give 0.12).
  const f7 = priceLine({
    product: { netWeightG: "0.125", makingChargeType: "PER_GRAM", makingChargeVal: "1", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "1",
  });
  check("F7 half-up making", f7.makingCharge, "0.13");

  // F8: customer discount on FIXED making. 1000 fixed, 25% off -> 750.00.
  const f8 = priceLine({
    product: { netWeightG: "1", makingChargeType: "FIXED", makingChargeVal: "1000", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "5000", rule: { makingDiscountPct: 25 },
  });
  check("F8 discounted fixed making", f8.makingCharge, "750.00");

  // F9: invalid input is refused rather than priced.
  assert.throws(() => priceLine({
    product: { netWeightG: "1", makingChargeType: "FIXED", makingChargeVal: "0", stoneCharges: "0", wastagePct: "0" },
    qty: 1, marketRatePerGram: "5000", rule: { makingDiscountPct: 120 },
  }), /between 0 and 100/);
  assert.throws(() => computeInvoiceTotals({ lines: [f1], discount: 999999, gstPct: 3 }), /cannot exceed/);
  checks += 2;
}

// ---------- Layer 2: independent integer-paise reference ----------
// Half-up integer division: round(num / den) for num >= 0, den > 0.
function rdiv(num: number, den: number): number {
  return Math.floor((2 * num + den) / (2 * den));
}

interface RefCase {
  mg: number; wastage: number; rateP: number; adjP: number;
  makingType: "PER_GRAM" | "FIXED" | "PERCENTAGE";
  makingP: number; makingPct: number; stoneP: number; qty: number;
  discPct: number; overrideType: null | "PERCENTAGE" | "FIXED" | "PER_GRAM";
  overrideP: number; overridePct: number; waive: boolean;
  invDiscP: number; gst: number; oldGoldP: number; walletP: number;
}

function reference(c: RefCase) {
  const rate = c.rateP + c.adjP;
  const chargeable = c.mg * (100 + c.wastage); // weight x 100 for percent
  const metal = rdiv(chargeable * rate, 100 * 1000);
  const type = c.overrideType ?? c.makingType;
  let making = 0;
  if (type === "PER_GRAM") making = rdiv(c.mg * (c.overrideType ? c.overrideP : c.makingP), 1000);
  else if (type === "FIXED") making = c.overrideType ? c.overrideP : c.makingP;
  else making = rdiv(metal * (c.overrideType ? c.overridePct : c.makingPct), 100);
  if (c.discPct > 0) making = rdiv(making * (100 - c.discPct), 100);
  if (c.waive) making = 0;
  const unit = metal + making + c.stoneP;
  const lineTaxable = unit * c.qty;
  const discount = c.invDiscP;
  const taxable = lineTaxable - discount;
  const gst = rdiv(taxable * c.gst, 100);
  const grand = taxable + gst - c.oldGoldP - c.walletP;
  return {
    metal, making, unit, lineTaxable, taxable, gst, grand,
    payable: Math.max(0, grand), creditDue: Math.max(0, -grand),
  };
}

function money(p: number): string {
  return (p / 100).toFixed(2);
}

function layer2(seed: number, cases: number) {
  let state = seed >>> 0;
  const rnd = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = <T,>(xs: T[]): T => xs[int(0, xs.length - 1)];

  for (let i = 0; i < cases; i += 1) {
    const makingType = pick(["PER_GRAM", "FIXED", "PERCENTAGE"] as const);
    const useRule = rnd() < 0.6;
    const c: RefCase = {
      mg: int(1, 50000), wastage: int(0, 15), rateP: int(400000, 1200000), adjP: useRule ? int(-5000, 5000) : 0,
      makingType, makingP: int(0, 100000), makingPct: int(0, 30), stoneP: int(0, 500000), qty: int(1, 5),
      discPct: useRule && rnd() < 0.5 ? int(0, 30) : 0,
      overrideType: useRule && rnd() < 0.4 ? pick(["PERCENTAGE", "FIXED", "PER_GRAM"] as const) : null,
      overrideP: int(0, 100000), overridePct: int(0, 30), waive: rnd() < 0.1,
      invDiscP: 0, gst: pick([3, 3, 3, 5, 18, 0]), oldGoldP: 0, walletP: 0,
    };
    const ref = reference({ ...c, invDiscP: 0 });
    c.invDiscP = int(0, Math.floor(ref.lineTaxable / 2));
    c.oldGoldP = rnd() < 0.4 ? int(0, ref.lineTaxable) : 0;
    c.walletP = rnd() < 0.2 ? int(0, ref.lineTaxable) : 0;
    const expected = reference(c);

    const rule: CustomerPriceRule | null = useRule ? {
      makingDiscountPct: c.discPct,
      makingOverrideType: c.overrideType,
      makingOverrideVal: c.overrideType === "PERCENTAGE" ? c.overridePct : c.overrideType ? c.overrideP / 100 : null,
      rateAdjustmentPerGram: c.adjP / 100,
    } : null;
    const product: PricedProduct = {
      netWeightG: (c.mg / 1000).toFixed(3),
      makingChargeType: c.makingType,
      makingChargeVal: c.makingType === "PERCENTAGE" ? c.makingPct : c.makingType === "FIXED" ? c.makingP / 100 : c.makingP / 100,
      stoneCharges: money(c.stoneP),
      wastagePct: String(c.wastage),
    };
    const line = priceLine({ product, qty: c.qty, marketRatePerGram: money(c.rateP), rule, waiveMaking: c.waive });
    check(`R${i} metal`, line.metalValue, money(expected.metal));
    check(`R${i} making`, line.makingCharge, money(expected.making));
    check(`R${i} unit`, line.unitTaxable, money(expected.unit));
    check(`R${i} line`, line.lineTaxable, money(expected.lineTaxable));
    const totals = computeInvoiceTotals({
      lines: [line], discount: money(c.invDiscP), gstPct: c.gst,
      oldGoldCredit: money(c.oldGoldP), walletValue: money(c.walletP),
    });
    check(`R${i} taxable`, totals.taxable, money(expected.taxable));
    check(`R${i} gst`, totals.gstAmount, money(expected.gst));
    check(`R${i} grand`, totals.grandTotal, money(expected.grand));
    check(`R${i} payable`, totals.payable, money(expected.payable));
    check(`R${i} credit`, totals.creditDue, money(expected.creditDue));
  }
}

// ---------- Layer 3: regression against the existing calculator ----------
function layer3(seed: number, cases: number) {
  let state = seed >>> 0;
  const rnd = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  for (let i = 0; i < cases; i += 1) {
    const type = (["PER_GRAM", "FIXED", "PERCENTAGE"] as const)[int(0, 2)];
    const mg = int(1, 90000);
    const product: PricedProduct = {
      netWeightG: (mg / 1000).toFixed(3),
      makingChargeType: type,
      makingChargeVal: type === "PERCENTAGE" ? int(0, 30) : int(0, 90000) / 100,
      stoneCharges: (int(0, 300000) / 100).toFixed(2),
      wastagePct: String(int(0, 15)),
    };
    const rate = (int(400000, 1200000) / 100).toFixed(2);
    const legacy = calculateJewelleryPrice({
      netWeightG: product.netWeightG, ratePerGram: rate, makingChargeType: type,
      makingChargeVal: product.makingChargeVal, stoneCharges: product.stoneCharges,
      wastagePct: product.wastagePct, gstPct: 3,
    });
    const next = priceLine({ product, qty: 1, marketRatePerGram: rate });
    check(`L${i} metal`, next.metalValue, legacy.metalValue);
    check(`L${i} making`, next.makingCharge, legacy.makingCharge);
    check(`L${i} stone`, next.stoneCharge, legacy.stoneCharge);
    check(`L${i} taxable`, next.unitTaxable, legacy.taxableAmount);
  }
}

// ---------- Layer 4: customer rows from the database ----------
function layer4() {
  const product: PricedProduct = { netWeightG: "10", makingChargeType: "PER_GRAM", makingChargeVal: "500", stoneCharges: "0", wastagePct: "0" };
  const blank = customerPriceRuleFrom({ priceList: null, makingDiscountPct: null, makingOverrideType: null, makingOverrideVal: null, wastageOverridePct: null, rateAdjustmentPerGram: null, gstOverridePct: null });
  // A customer with every field empty must price exactly like no customer rule at all.
  check("C1 blank row == no rule", priceLine({ product, qty: 1, marketRatePerGram: "7000", rule: blank }), priceLine({ product, qty: 1, marketRatePerGram: "7000", rule: null }));
  check("C2 blank row GST default", resolveGstPct(3, blank).toFixed(4), "3.0000");
  // String values as they arrive from the database still work.
  const strRule = customerPriceRuleFrom({ makingDiscountPct: "10.0000", rateAdjustmentPerGram: "-50.00", gstOverridePct: "1.5000", priceList: "WORKSHOP" });
  check("C3 string decimals", priceLine({ product, qty: 1, marketRatePerGram: "7200", rule: strRule }).metalValue, "71500.00");
  check("C4 price list kept", priceLine({ product, qty: 1, marketRatePerGram: "7200", rule: strRule }).priceList, "WORKSHOP");
  // Unknown stored codes are refused, never silently priced.
  assert.throws(() => customerPriceRuleFrom({ priceList: "WHOLESALE" }), /Unknown price list/);
  assert.throws(() => customerPriceRuleFrom({ makingOverrideType: "PCT", makingOverrideVal: "5" }), /Unknown making override type/);
  assert.throws(() => customerPriceRuleFrom({ makingOverrideType: "FIXED", makingOverrideVal: null }), /needs a value/);
  checks += 5;
}

// ---------- Layer 5: price-rule form round trip ----------
function layer5() {
  // G1: an empty form clears every field (null), it does not leave them unchanged (undefined).
  const cleared = priceRulesPayload(EMPTY_PRICE_RULES);
  check("G1 empty form sends nulls", Object.values(cleared).every((v) => v === null), true);
  check("G2 empty form is valid", validatePriceRules(EMPTY_PRICE_RULES), null);
  check("G3 blank customer has no rules", hasPriceRules({ makingDiscountPct: null, gstOverridePct: null }), false);

  // G4: the same customer as fixture F3, saved as Decimal strings, read into the form, sent, and priced.
  const stored = { priceList: "WORKSHOP", makingDiscountPct: "10.0000", makingOverrideType: "PERCENTAGE", makingOverrideVal: "12.0000", wastageOverridePct: "5.0000", rateAdjustmentPerGram: "-50.00", gstOverridePct: "1.5000" };
  const form = priceRulesFromCustomer(stored);
  check("G4 customer has rules", hasPriceRules(stored), true);
  check("G5 form round trip keeps values", priceRulesPayload(form).makingOverrideVal, 12);
  const sent = priceRulesPayload(form);
  const rule = customerPriceRuleFrom({ ...sent });
  const p3: PricedProduct = { netWeightG: "8.0000", makingChargeType: "PER_GRAM", makingChargeVal: "999", stoneCharges: "0", wastagePct: "10" };
  const priced = priceLine({ product: p3, qty: 1, marketRatePerGram: "7200", rule });
  check("G6 round-tripped rule metal", priced.metalValue, "60060.00");
  check("G7 round-tripped rule making", priced.makingCharge, "6486.48");
  check("G8 round-tripped GST", resolveGstPct(3, rule).toFixed(4), "1.5000");

  // G9: invalid input is refused before it reaches the server.
  check("G9 non-number refused", validatePriceRules({ ...EMPTY_PRICE_RULES, makingDiscountPct: "abc" }), "makingDiscountPct must be a number");
  check("G10 override needs value", validatePriceRules({ ...EMPTY_PRICE_RULES, makingOverrideType: "PER_GRAM" }), "Making override needs a value");
  check("G11 percent override capped", validatePriceRules({ ...EMPTY_PRICE_RULES, makingOverrideType: "PERCENTAGE", makingOverrideVal: "150" }), "Percentage making override cannot exceed 100");
}

layer1();
layer2(20261224, 3000);
layer4();
layer5();
layer3(7, 1000);
console.log(`PRICING VERIFY OK: ${checks} checks passed (fixtures + 3000 reference invoices + 1000 regression products)`);
