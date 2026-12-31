"use client";

import { useEffect, useState } from "react";
import { FileScan, Plus, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toaster";

interface PurchaseRow {
  id: string;
  purchaseNo: string;
  supplierBillNo: string | null;
  billDate: string;
  totalAmount: string;
  paidAmount: string;
  supplier: { name: string };
}

export default function PurchasesOcrPage() {
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string }>>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});
  const [scanning, setScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState<{
    docId: string;
    isDuplicate: boolean;
    duplicateInfo: string | null;
    overallConfidence: number;
    uncertainFields: string[];
  } | null>(null);

  const [form, setForm] = useState({
    supplierId: "",
    supplierBillNo: "",
    gstAmount: "0",
    paidAmount: "0",
    itemName: "22K Gold Bullion / Ornaments",
    category: "Ring",
    purityLabel: "22K (916)",
    netWeightG: "10.000",
    qty: "1",
    ratePerGram: "",
    makingCharge: "0",
  });

  async function load() {
    const [pRes, partyRes, rRes] = await Promise.all([
      fetch("/api/purchases"),
      fetch("/api/parties"),
      fetch("/api/rates"),
    ]);
    if (pRes.ok) {
      const p = await pRes.json();
      setPurchases(p.purchases || []);
    }
    if (rRes.ok) {
      const rData = await rRes.json();
      const map: Record<string, number> = {};
      for (const r of rData.latest || rData.rates || []) {
        if (!(r.purityLabel in map)) map[r.purityLabel] = Number(r.ratePerGram);
      }
      setRatesMap(map);
      if (map["22K (916)"]) {
        setForm((f) => ({ ...f, ratePerGram: String(map["22K (916)"]) }));
      }
    }
    if (partyRes.ok) {
      const par = await partyRes.json();
      setSuppliers(par.suppliers || []);
      if (par.suppliers?.[0]?.id && !form.supplierId) {
        setForm((f) => ({ ...f, supplierId: par.suppliers[0].id }));
      }
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function scanInvoice(file: File) {
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", "SUPPLIER_INVOICE");
      const res = await fetch("/api/ai/ocr-scan", { method: "POST", body: fd });
      if (res.ok) {
        const data = await res.json();
        const ex = data.extracted;
        const first = ex.items?.[0];
        setOcrResult({
          docId: data.document.id,
          isDuplicate: data.isDuplicate,
          duplicateInfo: data.duplicateInfo,
          overallConfidence: ex.overallConfidence ?? 60,
          uncertainFields: ex.uncertainFields ?? [],
        });
        setForm((f) => ({
          ...f,
          supplierBillNo: ex.supplierBillNo?.value || f.supplierBillNo,
          gstAmount: ex.gstAmount?.value ? String(ex.gstAmount.value) : f.gstAmount,
          itemName: first?.itemName || f.itemName,
          category: first?.category || f.category,
          purityLabel: first?.purityLabel || f.purityLabel,
          netWeightG: first?.netWeightG ? String(first.netWeightG) : f.netWeightG,
          ratePerGram: first?.ratePerGram ? String(first.ratePerGram) : f.ratePerGram,
        }));
      }
    } finally {
      setScanning(false);
    }
  }

  async function submitPurchase(e: React.FormEvent) {
    e.preventDefault();
    if (!form.supplierId) {
      showToast.error("Please select a supplier before posting the purchase.");
      return;
    }
    const netWt = Number(form.netWeightG || 0);
    const rate = Number(form.ratePerGram || 0);
    const qty = Number(form.qty || 0);
    const making = Number(form.makingCharge || 0);
    const gst = Number(form.gstAmount || 0);
    const paid = Number(form.paidAmount || 0);
    if (!Number.isFinite(netWt) || netWt <= 0) {
      showToast.error("Net weight must be greater than 0g. Please check your calculation.");
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      showToast.error("Rate per gram must be greater than ₹0. Please enter a valid metal rate.");
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      showToast.error("Quantity must be a whole number of 1 or more.");
      return;
    }
    if (making < 0 || gst < 0 || paid < 0) {
      showToast.error("Making charge, GST, and Paid amount cannot be negative.");
      return;
    }
    const subtotal = (netWt * rate + making) * qty;
    const total = subtotal + gst;
    if (gst > subtotal) {
      showToast.error(`GST (₹${gst.toFixed(2)}) cannot exceed subtotal (₹${subtotal.toFixed(2)}). Please resolve before saving.`);
      return;
    }
    if (paid > total) {
      showToast.error(`Paid amount (₹${paid.toFixed(2)}) exceeds total purchase bill (₹${total.toFixed(2)}). Please correct it first.`);
      return;
    }
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: form.supplierId,
        supplierBillNo: form.supplierBillNo || undefined,
        gstAmount: gst,
        paidAmount: paid,
        sourceDocId: ocrResult?.docId,
        addToCatalogue: true,
        items: [
          {
            itemName: form.itemName,
            category: form.category,
            purityLabel: form.purityLabel,
            netWeightG: netWt,
            qty,
            ratePerGram: rate,
            makingCharge: making,
          },
        ],
      }),
    });
    if (res.ok) {
      showToast.success(`Purchase posted for ₹${total.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Catalogue, metal ledger & supplier balance updated.`);
      setOcrResult(null);
      await load();
    } else {
      const errData = await res.json().catch(() => ({}));
      const errMsg = typeof errData?.error === "string" ? errData.error : "Purchase validation failed. Please check all fields and try again.";
      showToast.error(errMsg);
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <FileScan className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                Purchases &amp; AI Document Scanning
              </h1>
              <Badge variant="success">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                Tesseract OCR Ready
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload supplier invoices for local OCR + AI field extraction, duplicate bill detection &amp; confirmed posting.
            </p>
          </div>
        </div>
        <Badge variant="gold" className="shrink-0 self-start lg:self-center">Auto-syncs to OrnaBooks ITC</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5]">
                <FileScan className="h-4 w-4" />
              </span>
              Scan Supplier Invoice
            </CardTitle>
            <CardDescription>Extracts fields locally with confidence warnings before posting</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <label className="group flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300/80 bg-gradient-to-b from-slate-50 to-slate-100/70 px-6 py-9 text-center cursor-pointer transition-all hover:border-indigo-400 hover:bg-indigo-50/40">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-xs text-[#4F46E5] transition-transform group-hover:scale-105">
                {scanning ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileScan className="h-6 w-6" />}
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {scanning ? "Scanning supplier invoice..." : "Click to upload supplier bill photo"}
              </p>
              <p className="text-[11px] text-slate-500">Supports JPG, PNG, WebP • Runs privately on local OCR</p>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void scanInvoice(file);
                }}
              />
            </label>

            {ocrResult && (
              <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 animate-soft-in">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> OCR Extraction Preview
                  </span>
                  <Badge variant={ocrResult.overallConfidence >= 70 ? "success" : "warning"}>
                    Confidence: {ocrResult.overallConfidence}%
                  </Badge>
                </div>
                {ocrResult.isDuplicate && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-700 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Duplicate Alert: {ocrResult.duplicateInfo}
                  </div>
                )}
                {ocrResult.uncertainFields.length > 0 && (
                  <p className="text-amber-700 font-medium">
                    Uncertain fields (verify manually): {ocrResult.uncertainFields.join(", ")}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
          <CardHeader>
            <CardTitle>Confirm &amp; Post Purchase Entry</CardTitle>
            <CardDescription>Auto-updates Showroom Catalogue, Metal Ledger &amp; Supplier Payable</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitPurchase} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Supplier</label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-900"
                    required
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Supplier Bill No</label>
                  <Input
                    value={form.supplierBillNo}
                    onChange={(e) => setForm({ ...form, supplierBillNo: e.target.value })}
                    className={ocrResult?.uncertainFields.includes("supplierBillNo") ? "border-amber-400 bg-amber-50/40" : ""}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="font-medium">Item Name</label>
                  <Input value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} required />
                </div>
                <div>
                  <label className="font-medium">Purity</label>
                  <select
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    value={form.purityLabel}
                    onChange={(e) => {
                      const purityLabel = e.target.value;
                      const liveRate = ratesMap[purityLabel];
                      setForm({ ...form, purityLabel, ...(liveRate ? { ratePerGram: String(liveRate) } : {}) });
                    }}
                  >
                    {["24K (999)", "22K (916)", "18K (750)", "14K (585)", "Silver 999", "Silver 925"].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-medium">Qty</label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium">Making / pc (₹)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.makingCharge}
                    onChange={(e) => setForm({ ...form, makingCharge: e.target.value })}
                  />
                </div>
                <div>
                  <label className="font-medium">GST (₹)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.gstAmount}
                    onChange={(e) => setForm({ ...form, gstAmount: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-medium">Net Wt (g)</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={form.netWeightG}
                    onChange={(e) => setForm({ ...form, netWeightG: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium">Rate / g (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.ratePerGram}
                    onChange={(e) => setForm({ ...form, ratePerGram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium">Paid (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.paidAmount}
                    onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                  />
                </div>
              </div>
              <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between tabular-nums">
                <span>Live Est. Purchase Total:</span>
                <span className="font-bold text-[#4F46E5]">
                  ₹
                  {(
                    (Number(form.netWeightG || 0) * Number(form.ratePerGram || 0) +
                      Number(form.makingCharge || 0)) *
                      Math.max(1, Number(form.qty || 1)) +
                    Number(form.gstAmount || 0)
                  ).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-3.5 w-3.5" /> Confirm &amp; Post Purchase
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Purchase Register</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Purchase No</th>
                  <th className="py-2">Supplier</th>
                  <th className="py-2">Bill No</th>
                  <th className="py-2 text-right">Total (₹)</th>
                  <th className="py-2 text-right">Paid (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-mono font-semibold text-[#4F46E5]">{p.purchaseNo}</td>
                    <td className="py-2">{p.supplier.name}</td>
                    <td className="py-2">{p.supplierBillNo || "—"}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">₹{Number(p.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right tabular-nums">₹{Number(p.paidAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
