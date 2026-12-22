"use client";

import { useEffect, useState } from "react";
import { Receipt, Printer, Undo2, MessageCircle } from "lucide-react";
import { invoiceWhatsAppMessage, whatsAppLink } from "@/lib/whatsapp";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  soldAt: string;
  paymentMode: string;
  grandTotal: string;
  paidAmount: string;
  balanceDue: string;
  customer: { name: string; phone?: string | null } | null;
  items: Array<{ productId: string; productCode: string; productName: string }>;
}

interface ReturnRow {
  id: string;
  returnNo: string;
  refundAmount: string;
  refundMode: string;
  reason: string;
  restocked: boolean;
  returnedAt: string;
  saleInvoice: { invoiceNo: string };
}

export default function SalesAndReturnsPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [retInv, setRetInv] = useState<InvoiceRow | null>(null);
  const [retForm, setRetForm] = useState({ reason: "", refundAmount: "", refundMode: "CASH" as "CASH" | "BANK_TRANSFER" | "CREDIT_NOTE", restock: true });

  async function load() {
    const res = await fetch("/api/sales");
    if (res.ok) {
      const data = await res.json();
      setInvoices(data.invoices || []);
      setReturns(data.returns || []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!retInv) return;
    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_RETURN",
        paidAmount: 0,
        returnData: {
          saleInvoiceId: retInv.id,
          productId: retInv.items[0]?.productId,
          reason: retForm.reason,
          refundAmount: Number(retForm.refundAmount),
          refundMode: retForm.refundMode,
          restock: retForm.restock,
        },
      }),
    });
    if (res.ok) {
      setRetInv(null);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Receipt className="h-5 w-5 text-[#4F46E5]" />
          Sales Invoices &amp; Returns
        </h1>
        <p className="text-xs text-slate-500">Print PDF invoices and record verified sales returns with optional restocking.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sales Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Invoice No</th>
                  <th className="py-2">Date</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Mode</th>
                  <th className="py-2 text-right">Grand Total</th>
                  <th className="py-2 text-right">Paid</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 font-mono font-semibold text-[#4F46E5]">{inv.invoiceNo}</td>
                    <td className="py-2.5 text-slate-500">{new Date(inv.soldAt).toLocaleDateString("en-IN")}</td>
                    <td className="py-2.5">{inv.customer?.name ?? "Walk-in"}</td>
                    <td className="py-2.5">
                      <Badge variant="secondary">{inv.paymentMode}</Badge>
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">
                      ₹{Number(inv.grandTotal).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">₹{Number(inv.paidAmount).toLocaleString("en-IN")}</td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button size="sm" variant="outline" asChild>
                        <a href={`/api/sales/${inv.id}/pdf`} target="_blank" rel="noreferrer">
                          <Printer className="h-3 w-3" /> PDF
                        </a>
                      </Button>
                      {(() => {
                        const link = whatsAppLink(
                          inv.customer?.phone,
                          invoiceWhatsAppMessage({
                            customerName: inv.customer?.name,
                            invoiceNo: inv.invoiceNo,
                            grandTotal: inv.grandTotal,
                            balanceDue: inv.balanceDue,
                          }),
                        );
                        return link ? (
                          <Button size="sm" variant="outline" asChild>
                            <a href={link} target="_blank" rel="noreferrer">
                              <MessageCircle className="h-3 w-3" /> WhatsApp
                            </a>
                          </Button>
                        ) : null;
                      })()}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRetInv(inv);
                          setRetForm({ reason: "Customer size exchange", refundAmount: inv.grandTotal, refundMode: "CASH", restock: true });
                        }}
                      >
                        <Undo2 className="h-3 w-3" /> Return
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sales Returns</CardTitle>
          <CardDescription>Audited refund and restock history</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-xs">
            {returns.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="font-semibold">
                    {r.returnNo} • Ref {r.saleInvoice.invoiceNo}
                  </p>
                  <p className="text-slate-500">{r.reason}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-red-600">₹{Number(r.refundAmount).toLocaleString("en-IN")}</p>
                  <Badge variant={r.restocked ? "success" : "secondary"}>{r.restocked ? "Restocked" : "Not Restocked"}</Badge>
                </div>
              </div>
            ))}
            {returns.length === 0 && <p className="text-xs text-slate-400">No sales returns recorded.</p>}
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(retInv)} onOpenChange={() => setRetInv(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Sales Return ({retInv?.invoiceNo})</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitReturn} className="space-y-3 text-xs">
            <div>
              <label className="font-medium">Reason</label>
              <Input value={retForm.reason} onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-medium">Refund Amount (₹)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={retForm.refundAmount}
                  onChange={(e) => setRetForm({ ...retForm, refundAmount: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="font-medium">Refund Mode</label>
                <select
                  value={retForm.refundMode}
                  onChange={(e) => setRetForm({ ...retForm, refundMode: e.target.value as "CASH" | "BANK_TRANSFER" | "CREDIT_NOTE" })}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CREDIT_NOTE">Credit Note</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={retForm.restock}
                onChange={(e) => setRetForm({ ...retForm, restock: e.target.checked })}
              />
              Restock item back into showroom inventory
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRetInv(null)}>
                Cancel
              </Button>
              <Button type="submit">Confirm Return</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
