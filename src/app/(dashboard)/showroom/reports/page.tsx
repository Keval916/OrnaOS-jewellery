"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ShowroomReportsPage() {
  const [summary, setSummary] = useState<{
    productsCount: number;
    totalNetWeightG: number;
    invoicesCount: number;
    salesSum: number;
  }>({ productsCount: 0, totalNetWeightG: 0, invoicesCount: 0, salesSum: 0 });

  useEffect(() => {
    Promise.all([fetch("/api/products").then((r) => r.json()), fetch("/api/sales").then((r) => r.json())]).then(
      ([p, s]) => {
        const prods = p.products || [];
        const invs = s.invoices || [];
        setSummary({
          productsCount: prods.reduce((a: number, x: { stockQty: number }) => a + x.stockQty, 0),
          totalNetWeightG: prods.reduce((a: number, x: { netWeightG: string; stockQty: number }) => a + Number(x.netWeightG) * x.stockQty, 0),
          invoicesCount: invs.length,
          salesSum: invs.reduce((a: number, x: { grandTotal: string }) => a + Number(x.grandTotal), 0),
        });
      }
    );
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
          Showroom Stock &amp; Sales Reports
        </h1>
        <p className="text-xs text-slate-500">Export clean Excel spreadsheets and printable PDF tag sheets.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Stock Valuation &amp; Inventory Report</CardTitle>
            <CardDescription>
              {summary.productsCount} unit(s) in stock • {summary.totalNetWeightG.toFixed(3)} g net metal
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm">
              <a href="/api/reports/export?type=stock">
                <Download className="h-3.5 w-3.5" /> Export Stock Excel (.xlsx)
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales &amp; Collection Report</CardTitle>
            <CardDescription>
              {summary.invoicesCount} invoice(s) • ₹{summary.salesSum.toLocaleString("en-IN")} total billing
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm">
              <a href="/api/reports/export?type=sales">
                <Download className="h-3.5 w-3.5" /> Export Sales Excel (.xlsx)
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
