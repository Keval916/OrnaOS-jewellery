"use client";

import { useEffect, useState } from "react";
import {
  FileJson,
  Target,
  Gift,
  Truck,
  ArrowLeftRight,
  Radio,
  Download,
  CheckCircle2,
  Plus,
  Trash2,
  ShieldAlert,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { whatsAppLink } from "@/lib/whatsapp";

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.56 1.77 6.54L3 29l6.65-1.74A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z" fill="#25D366" />
      <path fillRule="evenodd" clipRule="evenodd" d="M12.66 9.88c-.25-.56-.52-.57-.76-.58h-.65c-.23 0-.59.09-.9.43-.31.34-1.18 1.15-1.18 2.81 0 1.66 1.21 3.26 1.38 3.49.17.23 2.33 3.74 5.75 5.09 2.84 1.12 3.42.9 4.04.84.62-.06 1.99-.81 2.27-1.6.28-.79.28-1.46.2-1.6-.08-.14-.31-.23-.65-.4-.34-.17-1.99-.98-2.3-1.09-.31-.11-.53-.17-.76.17-.23.34-.87 1.09-1.07 1.32-.2.23-.39.25-.73.08-.34-.17-1.42-.52-2.71-1.67-1-.89-1.68-1.99-1.88-2.33-.2-.34-.02-.52.15-.69.15-.15.34-.39.51-.59.17-.2.23-.34.34-.56.11-.23.06-.42-.03-.59-.08-.17-.74-1.83-1.04-2.5Z" fill="#FFFFFF" />
    </svg>
  );
}

export default function EnterpriseHubPage() {
  const [tab, setTab] = useState("einvoice");
  const [msg, setMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  // E-Invoice state
  const [einvData, setEinvData] = useState<any>(null);
  const [einvForm, setEinvForm] = useState({
    invoiceNo: "",
    buyerName: "",
    buyerGstin: "",
    hsnCode: "7113",
    taxableValue: "",
    cgstAmount: "",
    sgstAmount: "",
    igstAmount: "",
    transporterName: "",
    vehicleNo: "",
    distanceKm: "",
    irnNumber: "",
    ackNumber: "",
    ewayBillNo: "",
  });

  // Sales Targets state
  const [targetsData, setTargetsData] = useState<any>(null);
  const [targetForm, setTargetForm] = useState({
    userId: "",
    salespersonName: "",
    periodLabel: new Date().toISOString().slice(0, 7),
    periodStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
    periodEnd: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10),
    targetAmountINR: "500000",
    commissionPct: "",
    flatPerInvoiceINR: "",
    bonusAmountINR: "",
  });

  // Loyalty state
  const [loyaltyData, setLoyaltyData] = useState<any>(null);
  const [ptsForm, setPtsForm] = useState({ customerId: "", direction: "EARN", points: "100", reason: "Purchase reward" });
  const [dobForm, setDobForm] = useState({ customerId: "", birthDate: "", anniversaryDate: "" });

  // Vendor Outsource state
  const [outData, setOutData] = useState<any>(null);
  const [outForm, setOutForm] = useState({
    vendorName: "",
    vendorPhone: "",
    processType: "PLATING",
    itemDescription: "",
    purityLabel: "22K (916)",
    weightSentG: "",
    ratePerG: "",
    flatChargeINR: "",
    dueDays: "",
  });

  // Branch Transfers state
  const [trfData, setTrfData] = useState<any>(null);
  const [branchForm, setBranchForm] = useState({ code: "", name: "", city: "", phone: "" });
  const [trfForm, setTrfForm] = useState({
    fromBranchId: "",
    toBranchId: "",
    productCode: "",
    itemName: "",
    purityLabel: "22K (916)",
    qty: "1",
    grossWeightG: "",
    netWeightG: "",
  });

  // RFID state
  const [rfidData, setRfidData] = useState<any>(null);
  const [rfidForm, setRfidForm] = useState({
    epcCode: "",
    productCode: "",
    itemName: "",
    purityLabel: "22K (916)",
    grossWeightG: "",
    counterZone: "Counter 1",
  });
  const [scanInput, setScanInput] = useState("");
  const [auditResult, setAuditResult] = useState<any>(null);

  function notify(text: string) {
    setErrMsg("");
    setMsg(text);
    setTimeout(() => setMsg(""), 4000);
  }

  function notifyErr(text: string) {
    setMsg("");
    setErrMsg(text);
  }

  async function loadAll() {
    const [ei, tg, lo, ou, tr, rf] = await Promise.all([
      fetch("/api/enterprise/einvoice").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/enterprise/targets").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/enterprise/loyalty").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/enterprise/outsourcing").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/enterprise/transfers").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/enterprise/rfid").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (ei) setEinvData(ei);
    if (tg) setTargetsData(tg);
    if (lo) setLoyaltyData(lo);
    if (ou) setOutData(ou);
    if (tr) setTrfData(tr);
    if (rf) setRfidData(rf);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function downloadJson(name: string, payload: unknown) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function submitEInvoice(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/einvoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...einvForm,
        taxableValue: Number(einvForm.taxableValue),
        cgstAmount: Number(einvForm.cgstAmount || 0),
        sgstAmount: Number(einvForm.sgstAmount || 0),
        igstAmount: Number(einvForm.igstAmount || 0),
        distanceKm: Number(einvForm.distanceKm || 0),
        irnNumber: einvForm.irnNumber || undefined,
        ackNumber: einvForm.ackNumber || undefined,
        ewayBillNo: einvForm.ewayBillNo || undefined,
      }),
    });
    if (res.ok) {
      notify("NIC-compliant E-Invoice / E-Way Bill JSON generated and saved.");
      setEinvForm({
        ...einvForm,
        invoiceNo: "",
        buyerName: "",
        buyerGstin: "",
        taxableValue: "",
        cgstAmount: "",
        sgstAmount: "",
        igstAmount: "0",
        irnNumber: "",
        ackNumber: "",
        ewayBillNo: "",
      });
      await loadAll();
    } else {
      const d = await res.json().catch(() => ({}));
      notifyErr(typeof d.error === "string" ? d.error : "Could not generate E-Invoice.");
    }
  }

  async function submitTarget(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/targets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...targetForm,
        userId: targetForm.userId || undefined,
        targetAmountINR: Number(targetForm.targetAmountINR),
        commissionPct: Number(targetForm.commissionPct),
        flatPerInvoiceINR: Number(targetForm.flatPerInvoiceINR),
        bonusAmountINR: Number(targetForm.bonusAmountINR),
      }),
    });
    if (res.ok) {
      notify("Salesperson target & commission plan saved.");
      await loadAll();
    }
  }

  async function submitPoints(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/loyalty", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...ptsForm, points: Number(ptsForm.points) }),
    });
    if (res.ok) {
      notify("Customer loyalty points updated.");
      await loadAll();
    } else {
      const d = await res.json().catch(() => ({}));
      notifyErr(typeof d.error === "string" ? d.error : "Could not update loyalty points.");
    }
  }

  async function submitDates(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/loyalty", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dobForm),
    });
    if (res.ok) {
      notify("Customer birthday / anniversary saved.");
      await loadAll();
    }
  }

  async function submitOutsource(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/outsourcing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...outForm,
        weightSentG: Number(outForm.weightSentG),
        ratePerG: Number(outForm.ratePerG),
        flatChargeINR: Number(outForm.flatChargeINR),
        dueDays: Number(outForm.dueDays),
      }),
    });
    if (res.ok) {
      notify("Vendor outsource challan created.");
      setOutForm({ ...outForm, vendorName: "", itemDescription: "", weightSentG: "" });
      await loadAll();
    }
  }

  async function updateOutsource(id: string, status: string, weightReceivedG?: number) {
    await fetch("/api/enterprise/outsourcing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, weightReceivedG }),
    });
    notify(`Outsource challan marked ${status}.`);
    await loadAll();
  }

  async function submitBranch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_BRANCH", ...branchForm }),
    });
    if (res.ok) {
      notify("Branch added.");
      setBranchForm({ code: "", name: "", city: "", phone: "" });
      await loadAll();
    }
  }

  async function submitTransfer(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_TRANSFER",
        ...trfForm,
        qty: Number(trfForm.qty),
        grossWeightG: Number(trfForm.grossWeightG),
        netWeightG: Number(trfForm.netWeightG || trfForm.grossWeightG),
      }),
    });
    if (res.ok) {
      notify("Stock transfer challan dispatched.");
      setTrfForm({ ...trfForm, productCode: "", itemName: "", grossWeightG: "", netWeightG: "" });
      await loadAll();
    }
  }

  async function updateTransfer(id: string, status: string) {
    await fetch("/api/enterprise/transfers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    notify(`Transfer marked ${status}.`);
    await loadAll();
  }

  async function submitRfid(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/enterprise/rfid", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...rfidForm,
        grossWeightG: Number(rfidForm.grossWeightG || 0),
      }),
    });
    if (res.ok) {
      notify("RFID EPC tag registered.");
      setRfidForm({ ...rfidForm, epcCode: "", productCode: "", itemName: "", grossWeightG: "" });
      await loadAll();
    }
  }

  async function runRfidAudit() {
    const epcList = scanInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (epcList.length === 0) return;
    const res = await fetch("/api/enterprise/rfid", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "AUDIT_SCAN", epcList }),
    });
    if (res.ok) {
      const data = await res.json();
      setAuditResult(data.audit);
      notify(`RFID Audit completed: ${data.audit.foundCount} found, ${data.audit.missingCount} missing.`);
      await loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Enterprise Operations Hub</h1>
        <p className="text-xs text-slate-500">
          E-Invoice &amp; E-Way Bill, Salesperson Targets &amp; Commissions, Loyalty &amp; Birthdays, Vendor Outsourcing, Branch Stock Transfers, and RFID Tagging Registry.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" /> {errMsg}
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="einvoice" className="gap-1.5"><FileJson className="h-3.5 w-3.5" /> E-Invoice / EWB</TabsTrigger>
          <TabsTrigger value="targets" className="gap-1.5"><Target className="h-3.5 w-3.5" /> Sales Targets</TabsTrigger>
          <TabsTrigger value="loyalty" className="gap-1.5"><Gift className="h-3.5 w-3.5" /> Loyalty &amp; Birthdays</TabsTrigger>
          <TabsTrigger value="outsourcing" className="gap-1.5"><Truck className="h-3.5 w-3.5" /> Vendor Outsourcing</TabsTrigger>
          <TabsTrigger value="transfers" className="gap-1.5"><ArrowLeftRight className="h-3.5 w-3.5" /> Branch Transfers</TabsTrigger>
          <TabsTrigger value="rfid" className="gap-1.5"><Radio className="h-3.5 w-3.5" /> RFID Tagging</TabsTrigger>
        </TabsList>

        {/* 1. E-INVOICE & E-WAY BILL */}
        <TabsContent value="einvoice" className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{einvData?.complianceNote || "Generates NIC INV-01 / E-Way Bill JSON for GST portal upload."}</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Generate NIC E-Invoice / EWB</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={submitEInvoice} className="space-y-2.5 text-xs">
                  <select
                    className="w-full h-8 rounded-md border border-slate-200 px-2 bg-white"
                    onChange={(e) => {
                      const inv = einvData?.recentInvoices?.find((x: any) => x.id === e.target.value);
                      if (!inv) return;
                      const taxable = Number(inv.subtotal) - Number(inv.discountAmount);
                      const gst = Number(inv.gstAmount);
                      setEinvForm({
                        ...einvForm,
                        invoiceNo: inv.invoiceNo,
                        buyerName: inv.customer?.name || "Walk-in Customer",
                        buyerGstin: inv.customer?.gstNumber || "",
                        taxableValue: taxable.toFixed(2),
                        cgstAmount: (gst / 2).toFixed(2),
                        sgstAmount: (gst / 2).toFixed(2),
                      });
                    }}
                  >
                    <option value="">-- Quick fill from recent invoice --</option>
                    {(einvData?.recentInvoices || []).map((inv: any) => (
                      <option key={inv.id} value={inv.id}>{inv.invoiceNo} — ₹{Number(inv.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</option>
                    ))}
                  </select>
                  <Input placeholder="Invoice No *" required value={einvForm.invoiceNo} onChange={(e) => setEinvForm({ ...einvForm, invoiceNo: e.target.value })} />
                  <Input placeholder="Buyer Name *" required value={einvForm.buyerName} onChange={(e) => setEinvForm({ ...einvForm, buyerName: e.target.value })} />
                  <Input placeholder="Buyer GSTIN (optional for B2C)" value={einvForm.buyerGstin} onChange={(e) => setEinvForm({ ...einvForm, buyerGstin: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="HSN Code" value={einvForm.hsnCode} onChange={(e) => setEinvForm({ ...einvForm, hsnCode: e.target.value })} />
                    <Input placeholder="Taxable ₹ *" type="number" step="0.01" required value={einvForm.taxableValue} onChange={(e) => setEinvForm({ ...einvForm, taxableValue: e.target.value })} />
                    <Input placeholder="CGST ₹" type="number" step="0.01" value={einvForm.cgstAmount} onChange={(e) => setEinvForm({ ...einvForm, cgstAmount: e.target.value })} />
                    <Input placeholder="SGST ₹" type="number" step="0.01" value={einvForm.sgstAmount} onChange={(e) => setEinvForm({ ...einvForm, sgstAmount: e.target.value })} />
                    <Input placeholder="IGST ₹ (inter-state)" type="number" step="0.01" value={einvForm.igstAmount} onChange={(e) => setEinvForm({ ...einvForm, igstAmount: e.target.value })} />
                    <Input placeholder="E-Way Bill No (opt)" value={einvForm.ewayBillNo} onChange={(e) => setEinvForm({ ...einvForm, ewayBillNo: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input placeholder="Transporter" value={einvForm.transporterName} onChange={(e) => setEinvForm({ ...einvForm, transporterName: e.target.value })} />
                    <Input placeholder="Vehicle No" value={einvForm.vehicleNo} onChange={(e) => setEinvForm({ ...einvForm, vehicleNo: e.target.value })} />
                    <Input placeholder="KM" type="number" value={einvForm.distanceKm} onChange={(e) => setEinvForm({ ...einvForm, distanceKm: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="IRN reference (unverified)" value={einvForm.irnNumber} onChange={(e) => setEinvForm({ ...einvForm, irnNumber: e.target.value })} />
                    <Input placeholder="Ack No (after portal)" value={einvForm.ackNumber} onChange={(e) => setEinvForm({ ...einvForm, ackNumber: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" className="w-full"><Plus className="h-3.5 w-3.5" /> Generate E-Invoice JSON</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-sm">Saved E-Invoice &amp; E-Way Bill Records</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Invoice</th><th>Buyer</th><th>HSN</th><th className="text-right">Total (₹)</th><th>Status</th><th className="text-right">Export</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(einvData?.records || []).map((r: any) => (
                      <tr key={r.id}>
                        <td className="py-2 font-mono font-semibold text-[#4F46E5]">{r.invoiceNo}</td>
                        <td>{r.buyerName} {r.buyerGstin && <span className="text-[10px] text-slate-500">({r.buyerGstin})</span>}</td>
                        <td>{r.hsnCode}</td>
                        <td className="text-right tabular-nums">₹{Number(r.totalValue).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td><Badge variant="secondary">{r.status === "SIGNED_LIVE" ? "Historical – verify" : r.status}</Badge></td>
                        <td className="text-right">
                          <Button size="sm" variant="outline" onClick={() => downloadJson(`einvoice-${r.invoiceNo}`, r.payloadJson)}>
                            <Download className="h-3 w-3" /> JSON
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {(!einvData?.records || einvData.records.length === 0) && (
                      <tr><td colSpan={6} className="py-6 text-center text-slate-400">No E-Invoice records yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. SALESPERSON TARGETS & COMMISSION */}
        <TabsContent value="targets" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Assign Target &amp; Commission Rule</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={submitTarget} className="space-y-2.5 text-xs">
                  <select
                    className="w-full h-8 rounded-md border border-slate-200 px-2 bg-white"
                    value={targetForm.userId}
                    onChange={(e) => {
                      const u = targetsData?.users?.find((x: any) => x.id === e.target.value);
                      setTargetForm({ ...targetForm, userId: e.target.value, salespersonName: u?.name || targetForm.salespersonName });
                    }}
                  >
                    <option value="">-- Select Employee (Optional) --</option>
                    {(targetsData?.users || []).map((u: any) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                    ))}
                  </select>
                  <Input placeholder="Salesperson Name *" required value={targetForm.salespersonName} onChange={(e) => setTargetForm({ ...targetForm, salespersonName: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={targetForm.periodStart} onChange={(e) => setTargetForm({ ...targetForm, periodStart: e.target.value, periodLabel: e.target.value.slice(0, 7) || targetForm.periodLabel })} />
                    <Input type="date" value={targetForm.periodEnd} onChange={(e) => setTargetForm({ ...targetForm, periodEnd: e.target.value })} />
                    <Input placeholder="Target ₹" type="number" required value={targetForm.targetAmountINR} onChange={(e) => setTargetForm({ ...targetForm, targetAmountINR: e.target.value })} />
                    <Input placeholder="Commission %" type="number" step="0.1" value={targetForm.commissionPct} onChange={(e) => setTargetForm({ ...targetForm, commissionPct: e.target.value })} />
                    <Input placeholder="Flat / Invoice ₹" type="number" value={targetForm.flatPerInvoiceINR} onChange={(e) => setTargetForm({ ...targetForm, flatPerInvoiceINR: e.target.value })} />
                    <Input placeholder="Target Bonus ₹" type="number" value={targetForm.bonusAmountINR} onChange={(e) => setTargetForm({ ...targetForm, bonusAmountINR: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" className="w-full"><Plus className="h-3.5 w-3.5" /> Save Target Plan</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-sm">Live Achievement &amp; Commission Leaderboard</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Salesperson</th><th>Period</th><th className="text-right">Target / Achieved</th><th>%</th><th className="text-right">Commission</th><th /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(targetsData?.targets || []).map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2 font-semibold">{t.salespersonName} <span className="text-[10px] text-slate-400">({t.invoiceCount} inv)</span></td>
                        <td className="text-slate-500">{t.periodLabel}</td>
                        <td className="text-right tabular-nums">₹{Number(t.achievedAmountINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / ₹{Number(t.targetAmountINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td><Badge variant={t.achievePct >= 100 ? "success" : "secondary"}>{t.achievePct}%</Badge></td>
                        <td className="text-right font-bold text-emerald-700 tabular-nums">
                          <div>₹{Number(t.totalCommissionINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          <div className="text-[9px] font-normal text-slate-500">
                            {t.commissionPct}%: ₹{Number(t.pctCommissionINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            {Number(t.flatCommissionINR) > 0 ? ` + Flat ₹${Number(t.flatCommissionINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ""}
                            {Number(t.bonusEarnedINR) > 0 ? ` + Bonus ₹${Number(t.bonusEarnedINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ""}
                          </div>
                        </td>
                        <td className="text-right">
                          <Button size="sm" variant="ghost" onClick={async () => { await fetch(`/api/enterprise/targets?id=${t.id}`, { method: "DELETE" }); await loadAll(); }}>
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 3. LOYALTY & BIRTHDAYS */}
        <TabsContent value="loyalty" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Manage Points &amp; Special Dates</CardTitle></CardHeader>
              <CardContent className="space-y-4 text-xs">
                <form onSubmit={submitPoints} className="space-y-2 border-b pb-3">
                  <select className="w-full h-8 rounded-md border px-2 bg-white" required value={ptsForm.customerId} onChange={(e) => setPtsForm({ ...ptsForm, customerId: e.target.value })}>
                    <option value="">-- Select Customer --</option>
                    {(loyaltyData?.customers || []).map((c: any) => <option key={c.id} value={c.id}>{c.name} ({c.loyaltyPoints} pts)</option>)}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select className="h-8 rounded-md border px-2 bg-white" value={ptsForm.direction} onChange={(e) => setPtsForm({ ...ptsForm, direction: e.target.value })}>
                      <option value="EARN">Earn (+)</option>
                      <option value="REDEEM">Redeem (-)</option>
                    </select>
                    <Input type="number" min="1" required value={ptsForm.points} onChange={(e) => setPtsForm({ ...ptsForm, points: e.target.value })} />
                  </div>
                  <Input placeholder="Reason" required value={ptsForm.reason} onChange={(e) => setPtsForm({ ...ptsForm, reason: e.target.value })} />
                  <Button type="submit" size="sm" className="w-full">Update Loyalty Points</Button>
                </form>

                <form onSubmit={submitDates} className="space-y-2">
                  <p className="font-semibold text-slate-700">Save Birthday / Anniversary</p>
                  <select className="w-full h-8 rounded-md border px-2 bg-white" required value={dobForm.customerId} onChange={(e) => setDobForm({ ...dobForm, customerId: e.target.value })}>
                    <option value="">-- Select Customer --</option>
                    {(loyaltyData?.customers || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-[10px] text-slate-500">Birthday</label><Input type="date" value={dobForm.birthDate} onChange={(e) => setDobForm({ ...dobForm, birthDate: e.target.value })} /></div>
                    <div><label className="text-[10px] text-slate-500">Anniversary</label><Input type="date" value={dobForm.anniversaryDate} onChange={(e) => setDobForm({ ...dobForm, anniversaryDate: e.target.value })} /></div>
                  </div>
                  <Button type="submit" size="sm" variant="outline" className="w-full">Save Dates</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-sm">Upcoming Birthdays &amp; Loyalty Balances</CardTitle>
                <CardDescription>Total outstanding loyalty points: {loyaltyData?.totalPoints ?? 0} pts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-700 mb-2">Upcoming Wishes (Next 30 Days)</p>
                  {(loyaltyData?.upcomingEvents || []).length === 0 ? (
                    <p className="text-slate-400">No upcoming birthdays or anniversaries saved in the next 30 days.</p>
                  ) : (
                    <div className="space-y-2">
                      {loyaltyData.upcomingEvents.map((ev: any, i: number) => {
                        const wa = whatsAppLink(ev.phone, `Happy ${ev.eventType} ${ev.name}! Wishing you joy & prosperity from our showroom. Enjoy a special loyalty gift on your next visit!`);
                        return (
                          <div key={i} className="flex items-center justify-between rounded-lg border p-2.5 bg-amber-50/40">
                            <div>
                              <span className="font-semibold">{ev.name}</span> — <Badge variant="gold">{ev.eventType}</Badge> in {ev.daysUntil} day(s)
                            </div>
                            {wa && (
                              <Button size="sm" variant="outline" className="h-8 w-8 p-0 border-emerald-200 hover:bg-emerald-50" asChild>
                                <a href={wa} target="_blank" rel="noreferrer" title="Send WhatsApp Wish"><WhatsAppIcon /></a>
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Customer</th><th>Phone</th><th className="text-right">Points</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(loyaltyData?.customers || []).map((c: any) => {
                      const statement = `Loyalty Statement — ${c.name}\nCurrent Points Balance: ${c.loyaltyPoints} pts\nPhone: ${c.phone}\nThank you for shopping with us!`;
                      const waStmt = whatsAppLink(c.phone, statement);
                      const smsStmt = c.phone ? `sms:${c.phone.replace(/[^\d+]/g, "")}?body=${encodeURIComponent(statement)}` : "";
                      return (
                        <tr key={c.id}>
                          <td className="py-2 font-medium">{c.name}</td>
                          <td>{c.phone}</td>
                          <td className="text-right font-bold text-[#4F46E5]">{c.loyaltyPoints} pts</td>
                          <td className="text-right space-x-1 whitespace-nowrap">
                            {waStmt && (
                              <Button size="sm" variant="outline" className="h-7 w-7 p-0 border-emerald-200 hover:bg-emerald-50" asChild>
                                <a href={waStmt} target="_blank" rel="noreferrer" title="Send Loyalty Statement on WhatsApp"><WhatsAppIcon className="h-3.5 w-3.5" /></a>
                              </Button>
                            )}
                            {smsStmt && (
                              <Button size="sm" variant="outline" className="h-7 px-2 text-[10px]" asChild>
                                <a href={smsStmt} title="Send Loyalty Statement via SMS">SMS</a>
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 4. VENDOR OUTSOURCING */}
        <TabsContent value="outsourcing" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Issue Vendor Outsource Challan</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={submitOutsource} className="space-y-2.5 text-xs">
                  <Input placeholder="Vendor Name *" required value={outForm.vendorName} onChange={(e) => setOutForm({ ...outForm, vendorName: e.target.value })} />
                  <Input placeholder="Vendor Phone" value={outForm.vendorPhone} onChange={(e) => setOutForm({ ...outForm, vendorPhone: e.target.value })} />
                  <select className="w-full h-8 rounded-md border px-2 bg-white" value={outForm.processType} onChange={(e) => setOutForm({ ...outForm, processType: e.target.value })}>
                    {["PLATING", "SETTING", "CAD", "POLISHING", "ENGRAVING", "HALLMARK_PREP"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <Input placeholder="Item Description *" required value={outForm.itemDescription} onChange={(e) => setOutForm({ ...outForm, itemDescription: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Weight Sent (g) *" type="number" step="0.001" required value={outForm.weightSentG} onChange={(e) => setOutForm({ ...outForm, weightSentG: e.target.value })} />
                    <Input placeholder="Rate / g ₹" type="number" value={outForm.ratePerG} onChange={(e) => setOutForm({ ...outForm, ratePerG: e.target.value })} />
                    <Input placeholder="Flat Charge ₹" type="number" value={outForm.flatChargeINR} onChange={(e) => setOutForm({ ...outForm, flatChargeINR: e.target.value })} />
                    <Input placeholder="Due Days" type="number" value={outForm.dueDays} onChange={(e) => setOutForm({ ...outForm, dueDays: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" className="w-full"><Plus className="h-3.5 w-3.5" /> Create Challan</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-sm">Active Outsourced Jobs</CardTitle>
                <CardDescription>Open: {outData?.summary?.openCount ?? 0} • With Vendors: {outData?.summary?.weightWithVendorsG ?? "0.0000"}g • Payable: ₹{outData?.summary?.unsettledPayableINR ?? "0.00"}</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Challan</th><th>Vendor / Work</th><th className="text-right">Sent / Rec (g)</th><th className="text-right">Loss (g)</th><th>Status</th><th className="text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(outData?.jobs || []).map((j: any) => (
                      <tr key={j.id}>
                        <td className="py-2 font-mono font-semibold text-[#4F46E5]">{j.challanNo}</td>
                        <td>{j.vendorName} <Badge variant="secondary">{j.processType}</Badge></td>
                        <td className="text-right font-mono">{j.weightSentG} / {j.weightReceivedG}</td>
                        <td className="text-right font-mono text-amber-700">{j.processLossG}</td>
                        <td><Badge variant={j.status === "SETTLED" ? "success" : "warning"}>{j.status}</Badge></td>
                        <td className="text-right space-x-1">
                          {(j.status === "SENT" || j.status === "PARTIAL") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const input = window.prompt(
                                  `Enter ACTUAL received weight (g) for ${j.challanNo} (sent ${j.weightSentG}g):`,
                                  String(j.weightSentG)
                                );
                                if (input === null) return;
                                const wt = Number(input);
                                if (Number.isNaN(wt) || wt < 0) {
                                  notifyErr("Please enter a valid received weight in grams.");
                                  return;
                                }
                                void updateOutsource(j.id, "RECEIVED", wt);
                              }}
                            >
                              Receive Weight
                            </Button>
                          )}
                          {j.status === "RECEIVED" && <Button size="sm" onClick={() => updateOutsource(j.id, "SETTLED")}>Settle</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 5. MULTI-BRANCH STOCK TRANSFERS */}
        <TabsContent value="transfers" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Add Branch &amp; Transfer Stock</CardTitle></CardHeader>
              <CardContent className="space-y-4 text-xs">
                <form onSubmit={submitBranch} className="space-y-2 border-b pb-3">
                  <p className="font-semibold text-slate-700">New Showroom / Workshop Branch</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Code (e.g. BR2)" required value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} />
                    <Input placeholder="Branch Name *" required value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" variant="outline" className="w-full"><Plus className="h-3.5 w-3.5" /> Add Branch</Button>
                </form>

                <form onSubmit={submitTransfer} className="space-y-2">
                  <p className="font-semibold text-slate-700">Dispatch Stock Transfer Challan</p>
                  <select className="w-full h-8 rounded-md border px-2 bg-white" required value={trfForm.fromBranchId} onChange={(e) => setTrfForm({ ...trfForm, fromBranchId: e.target.value })}>
                    <option value="">-- From Branch --</option>
                    {(trfData?.branches || []).map((b: any) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                  <select className="w-full h-8 rounded-md border px-2 bg-white" required value={trfForm.toBranchId} onChange={(e) => setTrfForm({ ...trfForm, toBranchId: e.target.value })}>
                    <option value="">-- To Branch --</option>
                    {(trfData?.branches || []).map((b: any) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Product Code *" required value={trfForm.productCode} onChange={(e) => setTrfForm({ ...trfForm, productCode: e.target.value })} />
                    <Input placeholder="Item Name *" required value={trfForm.itemName} onChange={(e) => setTrfForm({ ...trfForm, itemName: e.target.value })} />
                    <Input placeholder="Qty" type="number" min="1" value={trfForm.qty} onChange={(e) => setTrfForm({ ...trfForm, qty: e.target.value })} />
                    <Input placeholder="Gross Wt (g) *" type="number" step="0.001" required value={trfForm.grossWeightG} onChange={(e) => setTrfForm({ ...trfForm, grossWeightG: e.target.value })} />
                    <Input placeholder="Net Wt (g)" type="number" step="0.001" value={trfForm.netWeightG} onChange={(e) => setTrfForm({ ...trfForm, netWeightG: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" className="w-full"><ArrowLeftRight className="h-3.5 w-3.5" /> Dispatch Challan</Button>
                </form>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-sm">Inter-Branch Transfer Challans</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">Challan</th><th>Route</th><th>Item</th><th className="text-right">Wt (g)</th><th>Status</th><th className="text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(trfData?.transfers || []).map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2 font-mono font-semibold text-[#4F46E5]">{t.challanNo}</td>
                        <td>{t.fromBranch.code} → {t.toBranch.code}</td>
                        <td>{t.productCode} • {t.itemName} (x{t.qty})</td>
                        <td className="text-right font-mono">{t.grossWeightG}</td>
                        <td><Badge variant={t.status === "RECEIVED" ? "success" : "warning"}>{t.status}</Badge></td>
                        <td className="text-right space-x-1">
                          {t.status === "DISPATCHED" && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => updateTransfer(t.id, "RECEIVED")}>Receive</Button>
                              <span className="text-xs text-muted-foreground">Return/reversal required to cancel</span>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 6. RFID TAGGING & AUDIT */}
        <TabsContent value="rfid" className="space-y-4">
          {/* Plain-English 3-Step Visual Guide */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 flex items-start gap-2.5">
              <span className="h-6 w-6 shrink-0 rounded-full bg-[#4F46E5] text-white font-bold flex items-center justify-center text-[11px]">1</span>
              <div>
                <p className="font-semibold text-slate-900">Assign RFID Tag to Item</p>
                <p className="text-slate-600 text-[11px]">Pick a jewellery item below &amp; attach a unique EPC code (auto-generated or scanned from tag sticker).</p>
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 flex items-start gap-2.5">
              <span className="h-6 w-6 shrink-0 rounded-full bg-[#C9A35C] text-white font-bold flex items-center justify-center text-[11px]">2</span>
              <div>
                <p className="font-semibold text-slate-900">Scan Entire Tray / Counter</p>
                <p className="text-slate-600 text-[11px]">Wave a USB/Bluetooth UHF RFID reader — it types EPC codes straight into the audit box below.</p>
              </div>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 flex items-start gap-2.5">
              <span className="h-6 w-6 shrink-0 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-[11px]">3</span>
              <div>
                <p className="font-semibold text-slate-900">Spot Missing &amp; Extra Items</p>
                <p className="text-slate-600 text-[11px]">Click <strong>Run Counter Audit</strong> to instantly list exact Found, Missing &amp; Unknown EPC tags.</p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            {rfidData?.hardwareNote || "Works with any USB/Bluetooth HID keyboard-wedge UHF RFID reader or manual EPC entry."}
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2">
              <p className="text-emerald-800 text-[11px]">Active RFID Tags</p>
              <p className="text-lg font-bold text-emerald-700">{(rfidData?.tags || []).filter((t: any) => t.status === "ACTIVE").length}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/40 px-3 py-2">
              <p className="text-red-800 text-[11px]">Marked Missing</p>
              <p className="text-lg font-bold text-red-600">{(rfidData?.tags || []).filter((t: any) => t.status === "MISSING").length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-slate-600 text-[11px]">Sold / Retired</p>
              <p className="text-lg font-bold text-slate-700">{(rfidData?.tags || []).filter((t: any) => t.status === "SOLD" || t.status === "RETIRED").length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Step 1: Register RFID EPC Tag</CardTitle>
                <CardDescription className="text-xs">Leave EPC blank to auto-generate a unique hex code</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <form onSubmit={submitRfid} className="space-y-2 border-b pb-4">
                  <select
                    className="w-full h-8 rounded-md border px-2 bg-white"
                    onChange={(e) => {
                      const p = rfidData?.products?.find((x: any) => x.id === e.target.value);
                      if (!p) return;
                      setRfidForm({
                        ...rfidForm,
                        productCode: p.code,
                        itemName: p.name,
                        purityLabel: p.purityLabel,
                        grossWeightG: String(Number(p.grossWeightG)),
                      });
                    }}
                  >
                    <option value="">-- Quick fill from in-stock product --</option>
                    {(rfidData?.products || []).map((p: any) => (
                      <option key={p.id} value={p.id}>{p.code} — {p.name} ({Number(p.grossWeightG).toFixed(3)}g)</option>
                    ))}
                  </select>
                  <Input placeholder="EPC Hex (blank = auto-generate)" value={rfidForm.epcCode} onChange={(e) => setRfidForm({ ...rfidForm, epcCode: e.target.value })} />
                  <Input placeholder="Product Code (e.g. ORN-RNG-0001) *" required value={rfidForm.productCode} onChange={(e) => setRfidForm({ ...rfidForm, productCode: e.target.value })} />
                  <Input placeholder="Item Name (e.g. 22K Bridal Ring) *" required value={rfidForm.itemName} onChange={(e) => setRfidForm({ ...rfidForm, itemName: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Gross Wt (g)" type="number" step="0.001" value={rfidForm.grossWeightG} onChange={(e) => setRfidForm({ ...rfidForm, grossWeightG: e.target.value })} />
                    <Input placeholder="Counter / Tray (e.g. Counter 1)" value={rfidForm.counterZone} onChange={(e) => setRfidForm({ ...rfidForm, counterZone: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm" className="w-full"><Radio className="h-3.5 w-3.5" /> Assign RFID Tag</Button>
                </form>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-700">Step 2: Batch Counter Audit Scan</p>
                    {(rfidData?.tags || []).length > 0 && (
                      <button
                        type="button"
                        className="text-[10px] font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                        onClick={() => {
                          const active = (rfidData?.tags || []).filter((t: any) => t.status === "ACTIVE").map((t: any) => t.epcCode);
                          setScanInput(active.slice(0, Math.max(1, active.length - 1)).join("\n"));
                        }}
                      >
                        Load Demo Scan
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    className="w-full rounded-md border border-slate-200 p-2 font-mono text-[11px]"
                    placeholder="Scan EPCs with USB UHF reader (one per line or comma separated)..."
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                  />
                  <Button type="button" size="sm" variant="outline" className="w-full" onClick={runRfidAudit}>
                    Step 3: Run Counter Audit
                  </Button>
                  {auditResult && (
                    <div className="rounded-lg bg-slate-50 border p-2.5 space-y-1.5 text-[11px]">
                      <p>Found: <strong className="text-emerald-700">{auditResult.foundCount}</strong> • Missing: <strong className="text-red-600">{auditResult.missingCount}</strong> • Extra: <strong className="text-amber-700">{auditResult.extraCount}</strong></p>
                      {auditResult.missing?.length > 0 && (
                        <div className="text-red-700">
                          <span className="font-semibold">Missing Tags:</span>{" "}
                          {auditResult.missing.map((m: any) => `${m.productCode} (${m.epcCode})`).join(", ")}
                        </div>
                      )}
                      {auditResult.extra?.length > 0 && (
                        <div className="text-amber-800">
                          <span className="font-semibold">Unknown / Extra EPCs:</span>{" "}
                          {auditResult.extra.join(", ")}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-sm">Registered RFID Tags ({rfidData?.tags?.length ?? 0})</CardTitle></CardHeader>
              <CardContent className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr><th className="py-2">EPC Code</th><th>Product</th><th>Zone</th><th className="text-right">Wt (g)</th><th>Status</th><th className="text-right">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(rfidData?.tags || []).map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2 font-mono text-[11px] font-semibold text-[#4F46E5]">{t.epcCode}</td>
                        <td>{t.productCode} • {t.itemName}</td>
                        <td>{t.counterZone}</td>
                        <td className="text-right font-mono">{t.grossWeightG}</td>
                        <td><Badge variant={t.status === "ACTIVE" ? "success" : t.status === "MISSING" ? "destructive" : "secondary"}>{t.status}</Badge></td>
                        <td className="text-right space-x-1 whitespace-nowrap">
                          {t.status !== "ACTIVE" && (
                            <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={async () => { await fetch("/api/enterprise/rfid", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id, status: "ACTIVE" }) }); await loadAll(); }}>Activate</Button>
                          )}
                          {t.status === "ACTIVE" && (
                            <>
                              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={async () => { await fetch("/api/enterprise/rfid", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id, status: "SOLD" }) }); await loadAll(); }}>Sold</Button>
                              <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] text-red-600" onClick={async () => { await fetch("/api/enterprise/rfid", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id, status: "MISSING" }) }); await loadAll(); }}>Missing</Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(!rfidData?.tags || rfidData.tags.length === 0) && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No RFID tags registered yet. Select an in-stock product on the left and click <strong>Assign RFID Tag</strong> to start.</td></tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
