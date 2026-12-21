"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Box,
  ImagePlus,
  Factory,
  ShoppingBag,
  Scale,
  Hammer,
  QrCode,
  ClipboardList,
  Recycle,
  Mic,
  Sparkles,
  Camera,
  Users,
  BarChart3,
  ShieldCheck,
  Monitor,
  DatabaseBackup,
  Crown,
  ArrowUpRight,
  Search,
} from "lucide-react";
import { POWERFUL_FEATURES, type FeatureModuleScope, type OrnaFeatureItem } from "@/lib/features/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ICON_MAP: Record<OrnaFeatureItem["iconName"], React.ComponentType<{ className?: string }>> = {
  Box,
  ImagePlus,
  Factory,
  ShoppingBag,
  Scale,
  Hammer,
  QrCode,
  ClipboardList,
  Recycle,
  Mic,
  Sparkles,
  Camera,
  Users,
  BarChart3,
  ShieldCheck,
  Monitor,
  DatabaseBackup,
  Crown,
};

const FILTERS: Array<{ key: "ALL" | FeatureModuleScope; label: string }> = [
  { key: "ALL", label: "All 18 Features" },
  { key: "SHOWROOM", label: "Showroom" },
  { key: "WORKSHOP", label: "Workshop" },
  { key: "SALES", label: "Sales" },
  { key: "AI", label: "AI & Vision" },
  { key: "ADMIN", label: "Owner & RBAC" },
  { key: "DESKTOP", label: "Offline Desktop" },
];

export default function PowerfulFeaturesPage() {
  const [filter, setFilter] = useState<"ALL" | FeatureModuleScope>("ALL");
  const [query, setQuery] = useState("");

  const filtered = POWERFUL_FEATURES.filter((item) => {
    const matchesModule = filter === "ALL" || item.module === filter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.module.toLowerCase().includes(q);
    return matchesModule && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
              <Sparkles className="h-3.5 w-3.5" /> Powerful Features
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
              Complete AI + Manual Jewellery Operating System
            </h1>
            <p className="mt-1 text-xs text-slate-500 max-w-2xl">
              Every module across Showroom, Workshop, Sales, AI Automation, Roboflow Vision QC, and Owner Control Center
              is wired directly into live workflows with full Super Admin (Owner) governance.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button asChild size="sm" variant="outline">
              <Link href="/ai-center">
                <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" /> AI Issue Resolver
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/settings">
                <Crown className="h-3.5 w-3.5 text-[#F5E1B8]" /> Owner Control
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filter === f.key
                    ? "bg-[#4F46E5] text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search features..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Clean two-column layout with premium icons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((feature) => {
          const Icon = ICON_MAP[feature.iconName];
          return (
            <Link
              key={feature.id}
              href={feature.href}
              className="group relative flex items-start gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 transition-all hover:border-[#4F46E5]/50 hover:shadow-md"
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${feature.accent} text-white shadow-sm transition-transform group-hover:scale-105`}
              >
                <Icon className="h-6 w-6" />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 group-hover:text-[#4F46E5] transition-colors">
                    {feature.title}
                  </h2>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#4F46E5]" />
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{feature.description}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Badge variant="secondary" className="text-[10px]">
                    {feature.module}
                  </Badge>
                  <Badge
                    variant={
                      feature.modeLabel === "Owner Control"
                        ? "gold"
                        : feature.modeLabel === "Automated"
                          ? "success"
                          : "default"
                    }
                    className="text-[10px]"
                  >
                    {feature.modeLabel}
                  </Badge>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          No features matched &ldquo;{query}&rdquo;. Clear the search filter to view all 18 capabilities.
        </div>
      )}
    </div>
  );
}
