"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function SalesReportsPage() {
  const [summary, setSummary] = useState<{ invoicesCount: number; salesSum: number }>({
    invoicesCount: 0,
    salesSum: 0,
  });

  useEffect(() => {
    fetch("/api/sales")
      .then((r) => r.json())
      .then((s) => {
        const invs = s.invoices || [];
        setSummary({
          invoicesCount: invs.length,
          salesSum: invs.reduce((a: number, x: { grandTotal: string }) => a + Number(x.grandTotal), 0),
        });
      });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
          Sales Reports
        </h1>
        <p className="text-xs text-slate-500">Export the sales and collection report to Excel.</p>
      </div>

      <div className="grid grid-cols-1 gap-4">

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
