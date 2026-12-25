"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  computeInvoiceTotals,
  priceLine,
  resolveGstPct,
  type CustomerPriceRule,
  type MakingType,
} from "@/lib/pricing/engine";
import {
  priceRulesPayload,
  type PriceRuleForm,
} from "@/lib/pricing/price-rules-form";

export {
  EMPTY_PRICE_RULES,
  hasPriceRules,
  priceRulesFromCustomer,
  priceRulesPayload,
  validatePriceRules,
  type PriceRuleForm,
} from "@/lib/pricing/price-rules-form";

/** Engine rule built from the form, used by the preview. */
function ruleFromForm(f: PriceRuleForm): CustomerPriceRule {
  const payload = priceRulesPayload(f);
  return {
    priceList: payload.priceList,
    makingDiscountPct: payload.makingDiscountPct,
    makingOverrideType: payload.makingOverrideType,
    makingOverrideVal: payload.makingOverrideVal,
    wastageOverridePct: payload.wastageOverridePct,
    rateAdjustmentPerGram: payload.rateAdjustmentPerGram,
    gstOverridePct: payload.gstOverridePct,
  };
}

type Sample = {
  netWeightG: string;
  ratePerGram: string;
  makingType: MakingType;
  makingVal: string;
  wastagePct: string;
  stoneCharges: string;
};

const DEFAULT_SAMPLE: Sample = {
  netWeightG: "10",
  ratePerGram: "7000",
  makingType: "PER_GRAM",
  makingVal: "500",
  wastagePct: "0",
  stoneCharges: "0",
};

function calculate(sample: Sample, rule: CustomerPriceRule | null, companyGstPct: number) {
  const line = priceLine({
    product: {
      netWeightG: sample.netWeightG,
      makingChargeType: sample.makingType,
      makingChargeVal: sample.makingVal,
      stoneCharges: sample.stoneCharges,
      wastagePct: sample.wastagePct,
    },
    qty: 1,
    marketRatePerGram: sample.ratePerGram,
    rule,
  });
  const totals = computeInvoiceTotals({ lines: [line], gstPct: resolveGstPct(companyGstPct, rule) });
  return { line, totals };
}

function money(v: string) {
  return `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const selectClass = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs";
const labelClass = "text-[11px] font-medium text-slate-500";

export function CustomerPriceRulesEditor({
  value,
  onChange,
  companyGstPct,
}: {
  value: PriceRuleForm;
  onChange: (next: PriceRuleForm) => void;
  companyGstPct: number;
}) {
  const [sample, setSample] = useState<Sample>(DEFAULT_SAMPLE);
  const setField = <K extends keyof PriceRuleForm>(key: K, v: PriceRuleForm[K]) => onChange({ ...value, [key]: v });

  const preview = useMemo(() => {
    try {
      const standard = calculate(sample, null, companyGstPct);
      const customer = calculate(sample, ruleFromForm(value), companyGstPct);
      return { standard, customer, error: null as string | null };
    } catch (err) {
      return { standard: null, customer: null, error: err instanceof Error ? err.message : "Preview failed" };
    }
  }, [sample, value, companyGstPct]);

  const setSampleField = (key: keyof Sample, v: string) => setSample({ ...sample, [key]: v });

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <p className="text-xs font-semibold text-slate-700">Customer price rules</p>
      <p className="text-[11px] text-slate-500">Leave a field empty to use the company default. These rules apply to every sale for this customer.</p>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelClass}>Price list</label>
          <select className={selectClass} value={value.priceList} onChange={(e) => setField("priceList", e.target.value as PriceRuleForm["priceList"])}>
            <option value="">Default (Showroom)</option>
            <option value="SHOWROOM">Showroom (retail)</option>
            <option value="WORKSHOP">Workshop (trade)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Making discount %</label>
          <Input type="number" step="0.01" min="0" max="100" placeholder="0" value={value.makingDiscountPct} onChange={(e) => setField("makingDiscountPct", e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Making override</label>
          <select className={selectClass} value={value.makingOverrideType} onChange={(e) => setField("makingOverrideType", e.target.value as PriceRuleForm["makingOverrideType"])}>
            <option value="">Use product making</option>
            <option value="PER_GRAM">Per gram (₹)</option>
            <option value="FIXED">Fixed (₹ per piece)</option>
            <option value="PERCENTAGE">Percent of metal value (%)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Override value</label>
          <Input type="number" step="0.01" min="0" placeholder="—" value={value.makingOverrideVal} onChange={(e) => setField("makingOverrideVal", e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Wastage override %</label>
          <Input type="number" step="0.01" min="0" max="100" placeholder="Product wastage" value={value.wastageOverridePct} onChange={(e) => setField("wastageOverridePct", e.target.value)} />
        </div>
        <div>
          <label className={labelClass}>Rate change per gram (₹, +/-)</label>
          <Input type="number" step="0.01" placeholder="0" value={value.rateAdjustmentPerGram} onChange={(e) => setField("rateAdjustmentPerGram", e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className={labelClass}>GST override %</label>
          <Input type="number" step="0.01" min="0" max="28" placeholder={`Company default ${companyGstPct}%`} value={value.gstOverridePct} onChange={(e) => setField("gstOverridePct", e.target.value)} />
        </div>
      </div>

      <div className="space-y-2 rounded-lg bg-slate-50 p-3">
        <p className="text-xs font-semibold text-slate-700">Preview: one piece, same calculation as a sale</p>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={labelClass}>Net weight (g)</label>
            <Input type="number" step="0.001" value={sample.netWeightG} onChange={(e) => setSampleField("netWeightG", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Rate per gram (₹)</label>
            <Input type="number" step="0.01" value={sample.ratePerGram} onChange={(e) => setSampleField("ratePerGram", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Wastage %</label>
            <Input type="number" step="0.01" value={sample.wastagePct} onChange={(e) => setSampleField("wastagePct", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Product making</label>
            <select className={selectClass} value={sample.makingType} onChange={(e) => setSample({ ...sample, makingType: e.target.value as MakingType })}>
              <option value="PER_GRAM">Per gram</option>
              <option value="FIXED">Fixed</option>
              <option value="PERCENTAGE">Percent</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Making value</label>
            <Input type="number" step="0.01" value={sample.makingVal} onChange={(e) => setSampleField("makingVal", e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Stone charges (₹)</label>
            <Input type="number" step="0.01" value={sample.stoneCharges} onChange={(e) => setSampleField("stoneCharges", e.target.value)} />
          </div>
        </div>

        {preview.error ? (
          <p className="text-xs text-red-600">{preview.error}</p>
        ) : preview.standard && preview.customer ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-1 font-medium">Line</th>
                <th className="py-1 text-right font-medium">Standard</th>
                <th className="py-1 text-right font-medium">This customer</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Rate per gram", preview.standard.line.ratePerGram, preview.customer.line.ratePerGram, true],
                ["Metal value", preview.standard.line.metalValue, preview.customer.line.metalValue, false],
                ["Making charge", preview.standard.line.makingCharge, preview.customer.line.makingCharge, false],
                ["Stone charge", preview.standard.line.stoneCharge, preview.customer.line.stoneCharge, false],
                ["Taxable value", preview.standard.totals.taxable, preview.customer.totals.taxable, false],
                ["GST %", preview.standard.totals.gstPct, preview.customer.totals.gstPct, "pct"],
                ["GST amount", preview.standard.totals.gstAmount, preview.customer.totals.gstAmount, false],
                ["Total payable", preview.standard.totals.payable, preview.customer.totals.payable, false],
              ].map(([label, std, cust, kind]) => (
                <tr key={String(label)} className="border-t border-slate-200">
                  <td className="py-1">{String(label)}</td>
                  <td className="py-1 text-right">{kind === "pct" ? `${Number(std).toFixed(2)}%` : money(String(std))}</td>
                  <td className={`py-1 text-right font-semibold ${std !== cust ? "text-[#4F46E5]" : ""}`}>
                    {kind === "pct" ? `${Number(cust).toFixed(2)}%` : money(String(cust))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </div>
  );
}
