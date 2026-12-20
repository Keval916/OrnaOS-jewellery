"use client";

import { BarChart3, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ManufacturingReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
          Manufacturing Costing &amp; Variance Reports
        </h1>
        <p className="text-xs text-slate-500">Download Excel spreadsheets for Job Cards, Variance, and Karigar Metal Ledgers.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Production &amp; Variance Report</CardTitle>
            <CardDescription>All job cards with issued, returned, scrap, and fine-gold variance</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <a href="/api/reports/export?type=production">
                <Download className="h-3.5 w-3.5" /> Export Production Excel (.xlsx)
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Karigar Fine-Metal Ledger</CardTitle>
            <CardDescription>Current fine-gold outstanding balances and wastage allowances</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <a href="/api/reports/export?type=karigars">
                <Download className="h-3.5 w-3.5" /> Export Karigar Excel (.xlsx)
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
