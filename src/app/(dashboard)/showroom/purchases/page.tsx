"use client";

import { useEffect, useState } from "react";
import { FileScan, Plus, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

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
    ratePerGram: "7150",
    makingCharge: "2500",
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
      for (const r of rData.latest || []) map[r.purityLabel] = Number(r.ratePerGram);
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
    if (!form.supplierId) return;
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: form.supplierId,
        supplierBillNo: form.supplierBillNo || undefined,
        gstAmount: Number(form.gstAmount || 0),
        paidAmount: Number(form.paidAmount || 0),
        sourceDocId: ocrResult?.docId,
        addToCatalogue: true,
        items: [
          {
            itemName: form.itemName,
            category: form.category,
            purityLabel: form.purityLabel,
            netWeightG: Number(form.netWeightG),
            qty: Number(form.qty),
            ratePerGram: Number(form.ratePerGram),
            makingCharge: Number(form.makingCharge || 0),
          },
        ],
      }),
    });
    if (res.ok) {
      setOcrResult(null);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <FileScan className="h-5 w-5 text-[#4F46E5]" />
          Purchases &amp; AI Document Scanning (Tesseract OCR)
        </h1>
        <p className="text-xs text-slate-500">
          Upload supplier invoices for local OCR + AI field extraction, duplicate bill detection, and confirmed posting.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Scan Supplier Invoice</CardTitle>
            <CardDescription>Extracts fields locally with confidence warnings before posting</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 space-y-2">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void scanInvoice(file);
                }}
              />
              {scanning && (
                <div className="flex items-center gap-2 text-[#4F46E5]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Running local Tesseract OCR &amp; AI extraction...
                </div>
              )}
            </div>

            {ocrResult && (
              <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> OCR Extraction Preview
                  </span>
                  <Badge variant={ocrResult.overallConfidence >= 70 ? "success" : "warning"}>
                    Confidence: {ocrResult.overallConfidence}%
                  </Badge>
                </div>
                {ocrResult.isDuplicate && (
                  <div className="rounded bg-red-50 border border-red-200 px-2.5 py-1.5 text-red-700 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Duplicate Alert: {ocrResult.duplicateInfo}
                  </div>
                )}
                {ocrResult.uncertainFields.length > 0 && (
                  <p className="text-amber-700">
                    Uncertain fields (verify manually): {ocrResult.uncertainFields.join(", ")}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Confirm &amp; Post Purchase Entry</CardTitle>
            <CardDescription>Auto-updates Showroom Catalogue, Metal Ledger &amp; Supplier Payable</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitPurchase} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium">Supplier</label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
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
                  <label className="font-medium">Supplier Bill No</label>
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
              <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 flex justify-between tabular-nums">
                <span>Live Est. Purchase Total:</span>
                <span className="font-bold text-[#4F46E5]">
                  ₹
                  {(
                    Number(form.netWeightG || 0) * Number(form.ratePerGram || 0) * Number(form.qty || 1) +
                    Number(form.makingCharge || 0) +
                    Number(form.gstAmount || 0)
                  ).toLocaleString("en-IN")}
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
                    <td className="py-2 text-right font-semibold tabular-nums">₹{Number(p.totalAmount).toLocaleString("en-IN")}</td>
                    <td className="py-2 text-right tabular-nums">₹{Number(p.paidAmount).toLocaleString("en-IN")}</td>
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
