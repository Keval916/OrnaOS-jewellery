"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Factory, ClipboardList, QrCode, Kanban, Scale, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function ManufacturingDashboardPage() {
  const [orders, setOrders] = useState<Array<{ id: string; orderNo: string; title: string; quantity: number; totalGoldReqG: string; status: string; dueDate: string }>>([]);
  const [jobs, setJobs] = useState<Array<{ id: string; jobCardNo: string; currentStage: string; issuedGoldG: string; varianceFineG: string; dueDate: string; karigar: { name: string } | null }>>([]);
  const [karigars, setKarigars] = useState<Array<{ id: string; name: string; goldBalanceFineG: string }>>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/manufacturing/orders").then((r) => r.json()),
      fetch("/api/manufacturing/job-cards").then((r) => r.json()),
      fetch("/api/manufacturing/karigars").then((r) => r.json()),
    ]).then(([o, j, k]) => {
      setOrders(o.orders || []);
      setJobs(j.jobCards || []);
      setKarigars(k.karigars || []);
    });
  }, []);

  const activeJobs = jobs.filter((j) => j.currentStage !== "COMPLETED");
  const delayedJobs = activeJobs.filter((j) => new Date(j.dueDate) < new Date());
  const wipFineGold = karigars.reduce((a, k) => a + Number(k.goldBalanceFineG), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Factory className="h-5 w-5 text-[#4F46E5]" />
            Manufacturing Workshop Dashboard
          </h1>
          <p className="text-xs text-slate-500">
            Track job cards, karigar fine-gold balances, stage bottlenecks, and variance alerts.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/manufacturing/board">
              <Kanban className="h-3.5 w-3.5" /> Kanban Board
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/manufacturing/orders">
              <ClipboardList className="h-3.5 w-3.5" /> New Production Order
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500">Production Orders</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{orders.length}</p>
            <p className="text-[11px] text-slate-500">{orders.filter((o) => o.status !== "COMPLETED").length} open</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><QrCode className="h-3.5 w-3.5" /> Active Job Cards</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{activeJobs.length}</p>
            <p className="text-[11px] text-amber-600">{delayedJobs.length} overdue</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><Scale className="h-3.5 w-3.5 text-[#C9A35C]" /> Gold with Karigars</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{wipFineGold.toFixed(3)} g</p>
            <p className="text-[11px] text-slate-500">Fine gold equivalent</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5 text-red-500" /> Non-Zero Variances</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {jobs.filter((j) => Math.abs(Number(j.varianceFineG)) > 0.05).length}
            </p>
            <p className="text-[11px] text-slate-500">Check job card logs</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Active Job Cards Overview</CardTitle>
          <CardDescription>Scan barcodes on Job Cards page to complete stages</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-xs">
            {activeJobs.map((j) => (
              <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div>
                  <span className="font-mono font-semibold text-[#4F46E5]">{j.jobCardNo}</span>
                  <span className="ml-2 text-slate-600">{j.karigar?.name ?? "Unassigned"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums">{Number(j.issuedGoldG).toFixed(3)} g</span>
                  <Badge>{j.currentStage}</Badge>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/manufacturing/job-cards?code=${j.jobCardNo}`}>Scan / Update</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
