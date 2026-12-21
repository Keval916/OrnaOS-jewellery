"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ShowroomReportsPage() {
  const [summary, setSummary] = useState<{ productsCount: number; totalNetWeightG: number }>({
    productsCount: 0,
    totalNetWeightG: 0,
  });

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((p) => {
        const prods = p.products || [];
        setSummary({
          productsCount: prods.reduce((a: number, x: { stockQty: number }) => a + x.stockQty, 0),
          totalNetWeightG: prods.reduce((a: number, x: { netWeightG: string; stockQty: number }) => a + Number(x.netWeightG) * x.stockQty, 0),
        });
      });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
          Showroom Stock Reports
        </h1>
        <p className="text-xs text-slate-500">Export the stock valuation and inventory report to Excel.</p>
      </div>

      <div className="grid grid-cols-1 gap-4">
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

      </div>
    </div>
  );
}
