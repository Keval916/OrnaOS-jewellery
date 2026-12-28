"use client";

import { useEffect, useState } from "react";
import { Receipt, Printer, Undo2 } from "lucide-react";
import { invoiceWhatsAppMessage, whatsAppLink } from "@/lib/whatsapp";

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.56 1.77 6.54L3 29l6.65-1.74A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
        fill="#25D366"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.66 9.88c-.25-.56-.52-.57-.76-.58h-.65c-.23 0-.59.09-.9.43-.31.34-1.18 1.15-1.18 2.81 0 1.66 1.21 3.26 1.38 3.49.17.23 2.33 3.74 5.75 5.09 2.84 1.12 3.42.9 4.04.84.62-.06 1.99-.81 2.27-1.6.28-.79.28-1.46.2-1.6-.08-.14-.31-.23-.65-.4-.34-.17-1.99-.98-2.3-1.09-.31-.11-.53-.17-.76.17-.23.34-.87 1.09-1.07 1.32-.2.23-.39.25-.73.08-.34-.17-1.42-.52-2.71-1.67-1-.89-1.68-1.99-1.88-2.33-.2-.34-.02-.52.15-.69.15-.15.34-.39.51-.59.17-.2.23-.34.34-.56.11-.23.06-.42-.03-.59-.08-.17-.74-1.83-1.04-2.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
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
                      ₹{Number(inv.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 text-right tabular-nums">₹{Number(inv.paidAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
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
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 p-0 border-emerald-200 hover:bg-emerald-50 hover:border-emerald-300"
                            asChild
                          >
                            <a
                              href={link}
                              target="_blank"
                              rel="noreferrer"
                              title="Send invoice on WhatsApp"
                              aria-label="Send invoice on WhatsApp"
                            >
                              <WhatsAppIcon className="h-4 w-4" />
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
                  <p className="font-semibold text-red-600">₹{Number(r.refundAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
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
