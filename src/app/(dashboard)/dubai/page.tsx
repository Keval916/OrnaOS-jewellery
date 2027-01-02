"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Globe2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Printer,
  Calculator,
  FileText,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  computeUaeVat,
  formatMoney,
  isUaeAmlKycRequired,
  UAE_AML_CASH_THRESHOLD_AED,
  type DubaiRateRow,
} from "@/lib/region/uae";

interface DubaiApiResponse {
  company: {
    id: string;
    name: string;
    gstNumber: string | null;
    defaultGstPct: number;
    region: "IN" | "AE";
    currency: "INR" | "AED";
    taxLabel: string;
    enableUaeCompliance: boolean;
  } | null;
  spot: {
    xauUsdPerOz: number;
    xagUsdPerOz: number;
    usdToAedPeg: number;
    source: string;
  };
  rates: DubaiRateRow[];
}

export default function DubaiUaeHubPage() {
  const [data, setData] = useState<DubaiApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [trnInput, setTrnInput] = useState("");

  // Live UAE VAT / AML / Bilingual Invoice Simulator
  const [calc, setCalc] = useState({
    customerName: "Ahmed Al Maktoum",
    purityLabel: "21K (875)",
    netWeightG: "15.000",
    makingPerG: "18.00",
    stoneChargeAed: "0",
    paymentMode: "CASH" as "CASH" | "CARD" | "BANK_TRANSFER",
    isInvestmentBullion: false,
    isReverseChargeB2B: false,
    idType: "EMIRATES_ID" as "EMIRATES_ID" | "PASSPORT",
    idNumber: "",
    taxFreeTagNo: "",
  });

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/rates/dubai");
      if (res.ok) {
        const json = (await res.json()) as DubaiApiResponse;
        setData(json);
        setTrnInput(json.company?.gstNumber || "");
      } else {
        setErr("Could not load Dubai / UAE hub data.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  async function switchRegion(region: "IN" | "AE") {
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/rates/dubai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SWITCH_REGION", region, trn: trnInput }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(json.error || "Could not switch region.");
      } else {
        try {
          window.localStorage.setItem("ornaos_region_locked", "1");
        } catch {
          // ignore storage errors
        }
        setMsg(
          region === "AE"
            ? "Company switched to Dubai / UAE Mode (AED, 5% VAT, 0% Bullion, 21K ready)!"
            : "Company switched back to India Mode (INR, 3% GST)."
        );
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  async function syncDubaiRates() {
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/rates/dubai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SYNC_DUBAI_RATES", marginPct: 0 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(json.error || "Could not sync Dubai rates.");
      } else {
        setMsg("Synced all 6 Dubai live AED/g rates (24K, 22K, 21K, 18K, 14K, Silver 999) into MetalRate!");
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  const rateForSelected = useMemo(() => {
    const found = data?.rates.find((r) => r.purityLabel === calc.purityLabel);
    return Number(found?.ratePerGramAed ?? 0);
  }, [data, calc.purityLabel]);

  const invoiceMath = useMemo(() => {
    const wt = Math.max(0, Number(calc.netWeightG || 0));
    const metal = wt * rateForSelected;
    const making = wt * Math.max(0, Number(calc.makingPerG || 0));
    const stone = Math.max(0, Number(calc.stoneChargeAed || 0));
    const taxable = metal + making + stone;
    const vat = computeUaeVat({
      taxableAmountAed: taxable,
      purityLabel: calc.purityLabel,
      isInvestmentBullion: calc.isInvestmentBullion,
      isReverseChargeB2B: calc.isReverseChargeB2B,
    });
    const amlRequired = isUaeAmlKycRequired(calc.paymentMode, vat.totalPayableAed);
    return { metal, making, stone, vat, amlRequired };
  }, [calc, rateForSelected]);

  const isUaeActive = data?.company?.region === "AE";

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C9A35C] to-[#9E752B] text-white shadow-sm">
            <Globe2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                Dubai / UAE Edition (AED • 5% VAT)
              </h1>
              <Badge variant={isUaeActive ? "gold" : "secondary"}>
                {isUaeActive ? "UAE / AED Active" : "India / INR Active"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live AED/g rates (24K, 22K, 21K, 18K), FTA 5% VAT, 0% bullion, Reverse Charge (RCM), AML KYC (≥ AED 55,000), &amp; English/Arabic Tax Invoice.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading || saving}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Spot
          </Button>
          <Button size="sm" onClick={() => void syncDubaiRates()} disabled={saving || !data}>
            Sync Dubai Live Rates (AED)
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      {/* 1. Region Preset & TRN */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4F46E5]" /> Region, Currency &amp; Tax Mode
          </CardTitle>
          <CardDescription className="text-xs">
            Switch cleanly between India (INR / 3% GST) and Dubai / UAE (AED / 5% VAT / TRN). Existing Indian companies stay untouched.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3 text-xs">
          <div className="min-w-[240px] flex-1">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">UAE TRN (15 digits, starts with 100)</label>
            <Input
              placeholder="e.g. 100123456789003"
              value={trnInput}
              onChange={(e) => setTrnInput(e.target.value)}
              className="font-mono"
            />
          </div>
          <Button
            type="button"
            variant={isUaeActive ? "default" : "outline"}
            disabled={saving}
            onClick={() => void switchRegion("AE")}
          >
            Activate Dubai / UAE (AED • 5% VAT)
          </Button>
          <Button
            type="button"
            variant={!isUaeActive ? "default" : "outline"}
            disabled={saving}
            onClick={() => void switchRegion("IN")}
          >
            Switch to India (INR • 3% GST)
          </Button>
        </CardContent>
      </Card>

      {/* 2. Live Dubai Bullion Rates in AED/g */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Live Dubai Bullion Rates (AED / gram)</CardTitle>
          <CardDescription className="text-xs">
            {data?.spot.source ?? "Loading..."} • XAU: ${data?.spot.xauUsdPerOz.toFixed(2) ?? "—"}/oz • USD→AED peg: {data?.spot.usdToAedPeg ?? 3.6725}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-no-translate>
          {(data?.rates ?? []).map((r) => (
            <div
              key={r.purityLabel}
              className={`rounded-xl border p-3.5 ${
                r.purityLabel === "21K (875)"
                  ? "border-[#C9A35C] bg-[#FDF8EC]"
                  : "border-slate-200 bg-slate-50/60"
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-600">
                {r.purityLabel}
                {r.purityLabel === "21K (875)" && " ★"}
              </p>
              <p className="text-lg font-bold tabular-nums text-slate-900 mt-1">
                AED {Number(r.ratePerGramAed).toFixed(2)}
              </p>
              <p className="text-[10px] text-slate-500">per gram</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 3. UAE VAT / RCM / AML Calculator + Bilingual Tax Invoice Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#4F46E5]" /> UAE VAT, RCM &amp; AML Compliance Calculator
            </CardTitle>
            <CardDescription className="text-xs">
              Supports 5% retail VAT, 0% zero-rated 24K bullion, B2B Reverse Charge (RCM), &amp; AED 55,000 cash KYC check.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Customer / Company</label>
                <Input value={calc.customerName} onChange={(e) => setCalc({ ...calc, customerName: e.target.value })} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Purity</label>
                <select
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                  value={calc.purityLabel}
                  onChange={(e) => setCalc({ ...calc, purityLabel: e.target.value })}
                >
                  {(data?.rates ?? []).map((r) => (
                    <option key={r.purityLabel} value={r.purityLabel}>
                      {r.purityLabel} — AED {r.ratePerGramAed}/g
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Net Weight (g)</label>
                <Input type="number" step="0.001" value={calc.netWeightG} onChange={(e) => setCalc({ ...calc, netWeightG: e.target.value })} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Making (AED / g)</label>
                <Input type="number" step="0.5" value={calc.makingPerG} onChange={(e) => setCalc({ ...calc, makingPerG: e.target.value })} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Stone / Diamond (AED)</label>
                <Input type="number" step="1" value={calc.stoneChargeAed} onChange={(e) => setCalc({ ...calc, stoneChargeAed: e.target.value })} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Payment Mode</label>
                <select
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs"
                  value={calc.paymentMode}
                  onChange={(e) => setCalc({ ...calc, paymentMode: e.target.value as typeof calc.paymentMode })}
                >
                  <option value="CASH">Cash (AML check ≥ AED 55,000)</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={calc.isInvestmentBullion}
                  onChange={(e) => setCalc({ ...calc, isInvestmentBullion: e.target.checked })}
                />
                <span>Investment Bullion (≥99% 24K → 0% VAT)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={calc.isReverseChargeB2B}
                  onChange={(e) => setCalc({ ...calc, isReverseChargeB2B: e.target.checked })}
                />
                <span>B2B Reverse Charge (RCM)</span>
              </label>
            </div>

            {invoiceMath.amlRequired && (
              <div className="rounded-xl border border-red-300 bg-red-50/80 p-3 space-y-2 animate-pulse">
                <p className="font-bold text-red-800 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  UAE AML / KYC Required (Cash ≥ AED {UAE_AML_CASH_THRESHOLD_AED.toLocaleString("en-AE")})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className="h-8 rounded-md border border-red-200 bg-white px-2 text-xs"
                    value={calc.idType}
                    onChange={(e) => setCalc({ ...calc, idType: e.target.value as typeof calc.idType })}
                  >
                    <option value="EMIRATES_ID">Emirates ID</option>
                    <option value="PASSPORT">Passport</option>
                  </select>
                  <Input
                    placeholder="784-XXXX-XXXXXXX-X"
                    value={calc.idNumber}
                    onChange={(e) => setCalc({ ...calc, idNumber: e.target.value })}
                    className="h-8 bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Planet Tax Free Tag Ref (Optional — Tourist Refund)</label>
              <Input
                placeholder="e.g. PTF-DXB-2027-001"
                value={calc.taxFreeTagNo}
                onChange={(e) => setCalc({ ...calc, taxFreeTagNo: e.target.value })}
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] text-slate-700">
              <b>Tax Treatment:</b> {invoiceMath.vat.explanation}
            </div>
          </CardContent>
        </Card>

        {/* Bilingual English + Arabic Tax Invoice Preview */}
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#C9A35C]" /> Bilingual UAE Tax Invoice Preview
              </CardTitle>
              <CardDescription className="text-xs">English + Arabic (RTL) compliant FTA layout</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border border-slate-300 bg-white p-5 space-y-4 text-xs" data-no-translate>
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{data?.company?.name || "Dubai Jewellery Showroom"}</p>
                  <p className="text-[11px] text-slate-500">TRN: {trnInput || "100XXXXXXXXXXXX"}</p>
                  <p className="text-[11px] font-semibold text-[#4F46E5] mt-0.5">TAX INVOICE</p>
                </div>
                <div className="text-right" dir="rtl">
                  <p className="font-bold text-slate-900 text-sm">فاتورة ضريبية</p>
                  <p className="text-[11px] text-slate-500">رقم التسجيل الضريبي</p>
                  <p className="text-[11px] text-slate-500">دبي - الإمارات العربية المتحدة</p>
                </div>
              </div>

              <div className="flex justify-between text-[11px] text-slate-700">
                <span><b>Customer / العميل:</b> {calc.customerName}</span>
                <span><b>Payment / الدفع:</b> {calc.paymentMode}</span>
              </div>
              {calc.idNumber && (
                <p className="text-[11px] text-slate-600">
                  <b>KYC ID ({calc.idType}):</b> {calc.idNumber}
                </p>
              )}
              {calc.taxFreeTagNo && (
                <p className="text-[11px] text-emerald-700 font-medium">
                  <b>Planet Tax Free Tag:</b> {calc.taxFreeTagNo}
                </p>
              )}

              <div className="border-t border-b border-slate-200 py-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span>Metal Value / قيمة الذهب ({calc.netWeightG}g {calc.purityLabel})</span>
                  <span className="font-medium">{formatMoney(invoiceMath.metal, "AED")}</span>
                </div>
                <div className="flex justify-between">
                  <span>Making Charge / المصنعية</span>
                  <span className="font-medium">{formatMoney(invoiceMath.making, "AED")}</span>
                </div>
                <div className="flex justify-between">
                  <span>Stone / الأحجار</span>
                  <span className="font-medium">{formatMoney(invoiceMath.stone, "AED")}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
                  <span>Taxable Value / القيمة الخاضعة للضريبة</span>
                  <span>{formatMoney(invoiceMath.vat.taxableAed, "AED")}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>VAT ({invoiceMath.vat.vatRatePct}%) / ضريبة القيمة المضافة</span>
                  <span>{formatMoney(invoiceMath.vat.vatAmountAed, "AED")}</span>
                </div>
              </div>

              <div className="flex justify-between items-center text-base font-bold text-[#4F46E5] tabular-nums">
                <span>Grand Total / الإجمالي</span>
                <span>{formatMoney(invoiceMath.vat.totalPayableAed, "AED")}</span>
              </div>

              {calc.isReverseChargeB2B && (
                <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                  Reverse Charge Applies (آلية الاحتساب العكسي) — Recipient to account for 5% VAT under UAE Cabinet Decision No. 25 of 2018.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
