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
    <div className="space-y-6 animate-soft-in">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 border-t-[3px] border-t-[#4F46E5] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/60 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[#4338CA]">
                <Sparkles className="h-3 w-3" /> Powerful Features
              </div>
              <Badge variant="success">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                {POWERFUL_FEATURES.length} Modules Live
              </Badge>
            </div>
            <h1 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              AI + Manual Jewellery Operating System
            </h1>
            <p className="mt-1 text-xs text-slate-500 max-w-2xl leading-relaxed">
              Every module across Showroom, Workshop, Sales, AI Automation, Vision QC, and Owner Control Center
              is wired directly into live workflows with full role-based governance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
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

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                  filter === f.key
                    ? "bg-[#4F46E5] text-white shadow-[0_2px_8px_rgba(79,70,229,0.28)]"
                    : "bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search features..."
              className="h-9 pl-9 text-xs bg-slate-50/70"
            />
          </div>
        </div>
      </div>

      {/* Eye-catching responsive card grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((feature) => {
          const Icon = ICON_MAP[feature.iconName];
          return (
            <Link
              key={feature.id}
              href={feature.href}
              className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_14px_rgba(15,23,42,0.025)] transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-[0_10px_28px_rgba(79,70,229,0.09)]"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${feature.accent} text-white shadow-sm transition-transform duration-150 group-hover:scale-105`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-50 text-slate-400 transition-all group-hover:bg-indigo-50 group-hover:text-[#4F46E5]">
                    <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </div>
                <div>
                  <h2 className="text-[14.5px] font-bold text-slate-900 group-hover:text-[#4F46E5] transition-colors leading-snug">
                    {feature.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 line-clamp-3">
                    {feature.description}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-4 mt-3 border-t border-slate-100">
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
            </Link>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-500">
          No features matched &ldquo;{query}&rdquo;. Clear the search filter to view all {POWERFUL_FEATURES.length} capabilities.
        </div>
      )}
    </div>
  );
}
