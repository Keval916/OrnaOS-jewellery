"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { useLiveRates } from "@/lib/hooks/useLiveRates";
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
  purityLabel: "24K (999)" | "22K (916)" | "18K (750)" | "Silver 999";
  netWeightG: string;
  ratePerGram: string;
  makingType: MakingType;
  makingVal: string;
  wastagePct: string;
  stoneCharges: string;
};

const DEFAULT_SAMPLE: Sample = {
  purityLabel: "22K (916)",
  netWeightG: "10",
  ratePerGram: "7000",
  makingType: "PER_GRAM",
  makingVal: "500",
  wastagePct: "0",
  stoneCharges: "0",
};

const PURITY_OPTIONS: Array<Sample["purityLabel"]> = [
  "24K (999)",
  "22K (916)",
  "18K (750)",
  "Silver 999",
];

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

function money(v: string | number) {
  return `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const selectClass =
  "h-9.5 w-full rounded-xl border border-slate-200/90 bg-white pl-3 pr-7 text-xs text-slate-800 truncate focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:border-[#4F46E5]";
const labelClass = "block text-[11px] font-medium text-slate-600 mb-1 whitespace-nowrap truncate";
const inputClass = "h-9 text-xs tabular-nums";

export function CustomerPriceRulesEditor({
  value,
  onChange,
  companyGstPct,
}: {
  value: PriceRuleForm;
  onChange: (next: PriceRuleForm) => void;
  companyGstPct: number;
}) {
  const { ratesMap } = useLiveRates();
  const [sample, setSample] = useState<Sample>({
    ...DEFAULT_SAMPLE,
    ratePerGram: ratesMap["22K (916)"] ? String(ratesMap["22K (916)"]) : DEFAULT_SAMPLE.ratePerGram,
  });
  const [rateEdited, setRateEdited] = useState(false);

  const selectedLiveRate =
    ratesMap[sample.purityLabel] ?? ratesMap["22K (916)"] ?? ratesMap["24K (999)"] ?? 0;

  useEffect(() => {
    if (!rateEdited && selectedLiveRate > 0) {
      setSample((s) =>
        s.ratePerGram === String(selectedLiveRate) ? s : { ...s, ratePerGram: String(selectedLiveRate) },
      );
    }
  }, [selectedLiveRate, rateEdited]);

  const setField = <K extends keyof PriceRuleForm>(key: K, v: PriceRuleForm[K]) =>
    onChange({ ...value, [key]: v });

  const preview = useMemo(() => {
    try {
      const standard = calculate(sample, null, companyGstPct);
      const customer = calculate(sample, ruleFromForm(value), companyGstPct);
      return { standard, customer, error: null as string | null };
    } catch (err) {
      return { standard: null, customer: null, error: err instanceof Error ? err.message : "Preview failed" };
    }
  }, [sample, value, companyGstPct]);

  const setSampleField = (key: keyof Sample, v: string) => {
    if (key === "ratePerGram") setRateEdited(true);
    setSample({ ...sample, [key]: v });
  };

  const totalDiff =
    preview.standard && preview.customer
      ? Number(preview.customer.totals.payable) - Number(preview.standard.totals.payable)
      : 0;

  const purityShort = sample.purityLabel.split(" ")[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Customer Price Rules (flat, no nested box) */}
      <div className="space-y-3">
        <div>
          <p className="text-xs font-bold text-slate-900">Customer Price Rules</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Leave blank to use default showroom pricing. Applies automatically on every bill.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Price List</label>
          <select
            className={selectClass}
            value={value.priceList}
            onChange={(e) => setField("priceList", e.target.value as PriceRuleForm["priceList"])}
          >
            <option value="">Default (Showroom)</option>
            <option value="SHOWROOM">Showroom (Retail)</option>
            <option value="WORKSHOP">Workshop (Trade)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Making Discount %</label>
          <Input
            className={inputClass}
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="0"
            value={value.makingDiscountPct}
            onChange={(e) => setField("makingDiscountPct", e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass}>Making Override</label>
          <select
            className={selectClass}
            value={value.makingOverrideType}
            onChange={(e) => setField("makingOverrideType", e.target.value as PriceRuleForm["makingOverrideType"])}
          >
            <option value="">Use product making</option>
            <option value="PER_GRAM">Per gram (₹)</option>
            <option value="FIXED">Fixed (₹ / piece)</option>
            <option value="PERCENTAGE">Percent of metal (%)</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Override Value</label>
          <Input
            className={inputClass}
            type="number"
            step="0.01"
            min="0"
            placeholder="—"
            value={value.makingOverrideVal}
            onChange={(e) => setField("makingOverrideVal", e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass}>Wastage Override %</label>
          <Input
            className={inputClass}
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="Product wastage"
            value={value.wastageOverridePct}
            onChange={(e) => setField("wastageOverridePct", e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass}>Rate Adjust (₹/g, +/-)</label>
          <Input
            className={inputClass}
            type="number"
            step="0.01"
            placeholder="0"
            value={value.rateAdjustmentPerGram}
            onChange={(e) => setField("rateAdjustmentPerGram", e.target.value)}
          />
        </div>
        <div className="col-span-2">
          <label className={labelClass}>GST Override %</label>
          <Input
            className={inputClass}
            type="number"
            step="0.01"
            min="0"
            max="28"
            placeholder={`Company default ${companyGstPct}%`}
            value={value.gstOverridePct}
            onChange={(e) => setField("gstOverridePct", e.target.value)}
          />
        </div>
      </div>
      </div>

      {/* Right: Live Sale Preview */}
      <div className="space-y-3 rounded-xl bg-slate-50/70 p-4 border border-slate-200/70">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800">Live Sale Preview (1 Piece)</p>
            {rateEdited && selectedLiveRate > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setRateEdited(false);
                  setSample((s) => ({ ...s, ratePerGram: String(selectedLiveRate) }));
                }}
                className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-[#4F46E5] border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
              >
                ↺ Use Live {purityShort}
              </button>
            ) : selectedLiveRate > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live {purityShort}
              </span>
            ) : null}
          </div>

          {/* Segmented Purity Selector */}
          <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {PURITY_OPTIONS.map((p) => {
              const active = sample.purityLabel === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setRateEdited(false);
                    const r = ratesMap[p] ?? 0;
                    setSample((s) => ({
                      ...s,
                      purityLabel: p,
                      ratePerGram: r > 0 ? String(r) : s.ratePerGram,
                    }));
                  }}
                  className={`rounded-md py-1 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? "bg-[#4F46E5] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {p.split(" ")[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean 2-Column Aligned Inputs */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Net Weight (g)</label>
            <Input
              className={`${inputClass} bg-white`}
              type="number"
              step="0.001"
              value={sample.netWeightG}
              onChange={(e) => setSampleField("netWeightG", e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Rate / gram (₹)</label>
            <Input
              className={`${inputClass} bg-white`}
              type="number"
              step="0.01"
              value={sample.ratePerGram}
              onChange={(e) => setSampleField("ratePerGram", e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Wastage %</label>
            <Input
              className={`${inputClass} bg-white`}
              type="number"
              step="0.01"
              value={sample.wastagePct}
              onChange={(e) => setSampleField("wastagePct", e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Stone Charges (₹)</label>
            <Input
              className={`${inputClass} bg-white`}
              type="number"
              step="0.01"
              value={sample.stoneCharges}
              onChange={(e) => setSampleField("stoneCharges", e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Making Type</label>
            <select
              className={selectClass}
              value={sample.makingType}
              onChange={(e) => setSample({ ...sample, makingType: e.target.value as MakingType })}
            >
              <option value="PER_GRAM">Per gram (₹/g)</option>
              <option value="FIXED">Fixed (₹)</option>
              <option value="PERCENTAGE">Percent (%)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Making Value</label>
            <Input
              className={`${inputClass} bg-white`}
              type="number"
              step="0.01"
              value={sample.makingVal}
              onChange={(e) => setSampleField("makingVal", e.target.value)}
            />
          </div>
        </div>

        {/* Clean Price Breakdown Table */}
        {preview.error ? (
          <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {preview.error}
          </p>
        ) : preview.standard && preview.customer ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-[11px] tabular-nums">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200">
                  <th className="py-2 pl-3 pr-2 text-left font-semibold">Line Item</th>
                  <th className="py-2 px-2 text-right font-semibold">Standard</th>
                  <th className="py-2 pl-2 pr-3 text-right font-semibold text-[#4F46E5]">This Customer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { label: "Rate / gram", std: preview.standard.line.ratePerGram, cust: preview.customer.line.ratePerGram },
                  { label: "Metal value", std: preview.standard.line.metalValue, cust: preview.customer.line.metalValue },
                  { label: "Making charge", std: preview.standard.line.makingCharge, cust: preview.customer.line.makingCharge },
                  { label: "Stone charge", std: preview.standard.line.stoneCharge, cust: preview.customer.line.stoneCharge },
                  { label: "Taxable value", std: preview.standard.totals.taxable, cust: preview.customer.totals.taxable, subtotal: true },
                  { label: "GST %", std: preview.standard.totals.gstPct, cust: preview.customer.totals.gstPct, pct: true },
                  { label: "GST amount", std: preview.standard.totals.gstAmount, cust: preview.customer.totals.gstAmount },
                ].map((row) => {
                  const changed = row.std !== row.cust;
                  return (
                    <tr key={row.label} className={row.subtotal ? "bg-slate-50/90 font-semibold text-slate-800" : "text-slate-600"}>
                      <td className="py-1.5 pl-3 pr-2">{row.label}</td>
                      <td className="py-1.5 px-2 text-right">
                        {row.pct ? `${Number(row.std).toFixed(2)}%` : money(row.std)}
                      </td>
                      <td className={`py-1.5 pl-2 pr-3 text-right ${changed ? "font-bold text-[#4F46E5]" : row.subtotal ? "font-semibold text-slate-900" : "text-slate-800"}`}>
                        {row.pct ? `${Number(row.cust).toFixed(2)}%` : money(row.cust)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-indigo-50/70 border-t-2 border-indigo-200 font-bold text-slate-900 text-xs">
                  <td className="py-2.5 pl-3 pr-2">Total Payable</td>
                  <td className="py-2.5 px-2 text-right text-slate-600 font-semibold">
                    {money(preview.standard.totals.payable)}
                  </td>
                  <td className="py-2.5 pl-2 pr-3 text-right text-[#4F46E5]">
                    {money(preview.customer.totals.payable)}
                  </td>
                </tr>
              </tbody>
            </table>

            {Math.abs(totalDiff) >= 0.01 && (
              <div className={`px-3 py-1.5 text-[11px] font-medium flex items-center justify-between border-t ${
                totalDiff < 0
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}>
                <span>Difference vs Standard</span>
                <span className="font-bold tabular-nums">
                  {totalDiff < 0 ? `Saves ${money(Math.abs(totalDiff))}` : `+${money(totalDiff)}`}
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
