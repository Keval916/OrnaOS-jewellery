"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Sparkles,
  ShoppingBag,
  Gem,
  TrendingUp,
  Receipt,
  FileScan,
  RefreshCw,
  Users,
  BarChart3,
  Factory,
  ClipboardList,
  QrCode,
  Kanban,
  Scale,
  Package,
  Palette,
  BookOpen,
  Settings,
  Search,
  Plus,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  X,
  Camera,
  Calculator,
  Wifi,
  WifiOff,
  ShieldCheck,
  Globe,
} from "lucide-react";
import { t, type Lang } from "@/lib/i18n/dictionaries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AiAssistantDrawer } from "@/components/ai/AiAssistantDrawer";
import { VoiceEntryModal } from "@/components/ai/VoiceEntryModal";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { WelcomeSplash } from "@/components/layout/WelcomeSplash";
import { GlobalCustomSelect } from "@/components/ui/GlobalCustomSelect";
import { GlobalLanguageTranslator } from "@/components/i18n/GlobalLanguageTranslator";
import { GlobalCurrencyFormatter } from "@/components/region/GlobalCurrencyFormatter";
import { AutoRegionDetector } from "@/components/region/AutoRegionDetector";
import { ALL_APP_TABS, DEFAULT_KARIGAR_TABS } from "@/lib/permissions/tabs";

export interface ShellUser {
  id: string;
  name?: string | null;
  email?: string | null;
  companyName: string;
  role: string;
  preferredLanguage: Lang;
  aiEnabled: boolean;
  showShowroom: boolean;
  showManufacturing: boolean;
  showCadDesign: boolean;
  allowedTabs: string[];
  showReports: boolean;
  showAccounts: boolean;
  showTally: boolean;
  region?: "IN" | "AE";
  currency?: "INR" | "AED";
  taxLabel?: string;
  showAiAssistant: boolean;
  showAiAutomation: boolean;
  showVoice: boolean;
  showVision: boolean;
}

interface SearchHit {
  type: string;
  label: string;
  sublabel: string;
  href: string;
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [lang, setLang] = useState<Lang>(user.preferredLanguage || "en");
  const [aiOpen, setAiOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [liveRates, setLiveRates] = useState<{ gold24k?: string; gold22k?: string; gold21k?: string } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Automatic live gold rate ticker & broadcaster — updates every 60s without manual sync
  useEffect(() => {
    let active = true;
    const syncLiveRates = () => {
      fetch("/api/rates")
        .then((r) => {
          if (r.status === 401) {
            void signOut({ callbackUrl: "/login?reason=trial_expired" });
            return null;
          }
          return r.ok ? r.json() : null;
        })
        .then((data) => {
          if (!active || !data?.latest) return;
          const r24 = data.latest.find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("24K"));
          const r22 = data.latest.find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("22K"));
          const r21 = data.latest.find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("21K"));
          const fmt = (v: string) =>
            user.currency === "AED"
              ? Number(v).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : Number(v).toLocaleString("en-IN");
          setLiveRates({
            gold24k: r24 ? fmt(r24.ratePerGram) : undefined,
            gold22k: r22 ? fmt(r22.ratePerGram) : undefined,
            gold21k: r21 ? fmt(r21.ratePerGram) : undefined,
          });
          window.dispatchEvent(new CustomEvent("ornaos:rates-updated", { detail: { latest: data.latest, ratesMap: data.ratesMap } }));
        })
        .catch(() => undefined);
    };
    syncLiveRates();
    const timer = setInterval(syncLiveRates, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Global keyboard shortcut (Ctrl+K / Cmd+K) for Command Palette
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchHits(data.hits || []);
        }
      } catch {
        // Ignore transient
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function changeLanguage(nextLang: Lang) {
    setLang(nextLang);
    await fetch("/api/settings/language", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: nextLang }),
    }).catch(() => undefined);
    router.refresh();
  }

  const isKarigar = user.role === "KARIGAR";
  const isSuperadmin = user.role === "SUPERADMIN";
  const showShowroom = user.showShowroom;
  const showManufacturing = user.showManufacturing;
  const showCadDesign = user.showCadDesign;
  const showReports = user.showReports;
  const showAiAssistant = user.showAiAssistant;
  const showAiAutomation = user.showAiAutomation;
  const showVoice = user.showVoice;

  // Strict zero-trust sidebar filtering:
  // Any non-SUPERADMIN with explicit allowedTabs ONLY sees those exact tabs.
  const restrictTabs = !isSuperadmin && Array.isArray(user.allowedTabs) && user.allowedTabs.length > 0
    ? new Set(user.allowedTabs)
    : null;
  const canSeeTab = (href: string) => {
    if (isSuperadmin) return true;
    if (href === "/settings" && user.role === "OWNER") return true;
    if (href === "/settings/pdf-designer" && user.role === "OWNER") return true;
    if (href === "/settings/hardware" && user.role === "OWNER") return true;
    if (href === "/settings/migration" && user.role === "OWNER") return true;
    if (href === "/gold-intelligence" && user.role === "OWNER") return true;
    if (restrictTabs) return restrictTabs.has(href);
    return true;
  };

  // Strict least-privilege navigation for KARIGAR accounts:
  // If Owner configured explicit allowedTabs, show ONLY those exact tabs.
  // Otherwise fall back to minimal My Work defaults (+ optional 3D CAD toggle).
  const customKarigarTabs = isKarigar && user.allowedTabs && user.allowedTabs.length > 0
    ? user.allowedTabs
    : null;

  const rawNavSections = isKarigar
    ? customKarigarTabs
      ? [
        {
          title: "My Allowed Tabs",
          items: ALL_APP_TABS.filter((tab) => customKarigarTabs.includes(tab.href)).map((tab) => ({
            href: tab.href,
            label: tab.label,
            icon: tab.href.includes("job-cards")
              ? ClipboardList
              : tab.href.includes("board")
                ? Kanban
                : tab.href.includes("designs")
                  ? Palette
                  : tab.href.includes("smartweigh") || tab.href.includes("hardware")
                    ? Scale
                    : tab.href.includes("worker")
                      ? QrCode
                      : tab.href.includes("vision")
                        ? Camera
                        : tab.href.includes("ai-center")
                          ? Sparkles
                          : tab.href.includes("pos")
                            ? ShoppingBag
                            : LayoutDashboard,
          })),
        },
      ]
      : [
        {
          title: "My Work",
          items: [
            ...DEFAULT_KARIGAR_TABS.map((href) => ({
              href,
              label:
                href === "/worker"
                  ? "Smart Worker Mode"
                  : href === "/manufacturing/job-cards"
                    ? t(lang, "jobCards")
                    : t(lang, "productionBoard"),
              icon:
                href === "/worker"
                  ? QrCode
                  : href === "/manufacturing/job-cards"
                    ? ClipboardList
                    : Kanban,
            })),
            ...(showCadDesign ? [{ href: "/manufacturing/designs", label: "3D CAD & Designs", icon: Palette }] : []),
          ],
        },
      ]
    : [
      {
        title: "Core",
        items: [
          { href: "/", label: t(lang, "dashboard"), icon: LayoutDashboard },
          { href: "/rates", label: "Gold & Silver Rates", icon: TrendingUp },
          { href: "/smartweigh", label: "SmartWeigh Tagging", icon: Scale },
          { href: "/movement-control", label: "Movement Control", icon: ShieldCheck },
          { href: "/gold-intelligence", label: "Gold Intelligence", icon: ShieldCheck },
          ...(showManufacturing ? [{ href: "/worker", label: "Smart Worker Mode", icon: QrCode }] : []),
          ...(user.showVision ? [{ href: "/vision", label: "Roboflow Vision & QC", icon: Camera }] : []),
          ...(showAiAutomation ? [{ href: "/ai-center", label: t(lang, "aiCenter"), icon: Sparkles }] : []),
          { href: "/features", label: "Powerful Features", icon: Sparkles },
        ],
      },
      ...(showShowroom
        ? [
          {
            title: t(lang, "showroom"),
            items: [
              { href: "/showroom/parties", label: t(lang, "parties"), icon: Users },
              { href: "/showroom/stone-store", label: "Stone Store", icon: Gem },
              { href: "/showroom/catalogue", label: t(lang, "catalogue"), icon: Gem },
              { href: "/showroom/purchases", label: t(lang, "purchases"), icon: FileScan },
              { href: "/showroom/pos", label: t(lang, "posBilling"), icon: ShoppingBag },
              { href: "/showroom/sales", label: t(lang, "sales"), icon: Receipt },
              { href: "/showroom/exchange-repairs", label: t(lang, "exchangeRepairs"), icon: RefreshCw },
              { href: "/showroom/schemes", label: "Schemes, Memos & Vault", icon: Scale },
              { href: "/showroom/assistant", label: "Smart AI Assistant", icon: Sparkles },
              { href: "/showroom/smart-ops", label: "Smart Operations", icon: ShieldCheck },
              { href: "/showroom/marketing", label: "WhatsApp Marketing", icon: Sparkles },
              { href: "/enterprise", label: "Enterprise Hub", icon: TrendingUp },
              ...(showReports ? [{ href: "/showroom/reports", label: t(lang, "showroomReports"), icon: BarChart3 }] : []),
            ],
          },
        ]
        : []),
      ...(showManufacturing
        ? [
          {
            title: t(lang, "manufacturing"),
            items: [
              { href: "/manufacturing", label: t(lang, "mfgDashboard"), icon: Factory },
              { href: "/manufacturing/raw-materials", label: t(lang, "rawMaterials"), icon: Package },
              ...(!showShowroom ? [{ href: "/stones", label: "Stone Store", icon: Gem }] : []),
              ...(showCadDesign ? [{ href: "/manufacturing/designs", label: "3D CAD & Designs", icon: Palette }] : []),
              { href: "/manufacturing/orders", label: t(lang, "productionOrders"), icon: ClipboardList },
              { href: "/manufacturing/karigars", label: t(lang, "karigars"), icon: Scale },
              { href: "/manufacturing/job-cards", label: t(lang, "jobCards"), icon: QrCode },
              { href: "/manufacturing/board", label: t(lang, "productionBoard"), icon: Kanban },
              { href: "/manufacturing/intelligence", label: "Gold & Profit Hub", icon: Calculator },
              { href: "/manufacturing/smart-suite", label: "Smart Workshop Suite", icon: Sparkles },
              ...(showReports ? [{ href: "/manufacturing/reports", label: t(lang, "mfgReports"), icon: BarChart3 }] : []),
            ],
          },
        ]
        : []),
      {
        title: "Administration",
        items: [
          ...(user.role === "SUPERADMIN"
            ? [{ href: "/superadmin", label: "Platform Superadmin", icon: ShieldCheck }]
            : []),
          ...[
            { href: "/ornabooks", label: "OrnaBooks (Tally)", icon: BookOpen },
            { href: "/bi/profit-leakage", label: "Profit Leakage Detector", icon: BarChart3 },
            { href: "/bi/suite", label: "BI Intelligence Suite", icon: TrendingUp },
            { href: "/accounts", label: t(lang, "accounts"), icon: Receipt },
          ].filter((item) => user.showAccounts || (restrictTabs?.has(item.href) ?? false)),
          ...(user.showTally
            ? [{ href: "/tally", label: "Tally Books", icon: Calculator }]
            : []),
          ...(user.role === "OWNER" || user.role === "SUPERADMIN" ? [
            { href: "/dubai", label: "Dubai / UAE (AED)", icon: Globe },
            { href: "/settings/hardware", label: "Hardware & Scales", icon: Scale },
            { href: "/settings/migration", label: "Smart Migration", icon: Package },
            { href: "/settings", label: t(lang, "settings"), icon: Settings },
          ] : []),
        ],
      },
    ];

  // Apply strict tab-level visibility across ALL non-SUPERADMIN roles
  const navSections = rawNavSections
    .map((sec) => ({ ...sec, items: sec.items.filter((item) => canSeeTab(item.href)) }))
    .filter((sec) => sec.items.length > 0);

  // Longest-match active resolution guarantees ONLY ONE sidebar item is ever highlighted
  // (e.g. /settings/migration highlights "Smart Migration" only, NOT "Settings & Backups";
  // /manufacturing/orders highlights "Production Orders" only, NOT "Workshop Overview").
  const activeNavHref =
    navSections
      .flatMap((sec) => sec.items.map((item) => item.href))
      .filter((href) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/")))
      .sort((a, b) => b.length - a.length)[0] ?? null;

  const SidebarContent = (
    <div className="flex flex-col bg-white/95 backdrop-blur-sm border-slate-200/75 border-r shadow-[1px_0_16px_rgba(15,23,42,0.03)] h-full">
      <div className="flex justify-between items-center px-3.5 py-3.5 border-slate-200/60 border-b">
        <Link href="/" className="flex items-center gap-2.5 overflow-hidden group">
          <div className="flex justify-center items-center bg-gradient-to-br from-[#5B52F2] to-[#4338CA] rounded-xl w-9 h-9 text-white shadow-[0_2px_10px_rgba(79,70,229,0.28)] shrink-0 transition-transform group-hover:scale-105">
            <Gem className="w-4 h-4 text-[#F5E1B8]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-bold text-slate-900 text-sm tracking-[-0.015em] truncate">{t(lang, "appName")}</p>
              <p className="text-[#967332] text-[10px] font-medium truncate">{user.companyName}</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex hover:bg-slate-100 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          title="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 space-y-5 px-2.5 py-3.5 overflow-y-auto">
        {navSections.map((sec) => (
          <div key={sec.title} className="space-y-0.5">
            {!collapsed && (
              <p className="px-2.5 pb-1 font-bold text-[10px] text-slate-400 uppercase tracking-[0.08em]">
                {sec.title}
              </p>
            )}
            {sec.items.map((item) => {
              const Icon = item.icon;
              const active = item.href === activeNavHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] transition-all duration-150 ${active
                    ? "bg-gradient-to-r from-indigo-50 to-indigo-50/40 text-[#4F46E5] font-semibold border border-indigo-200/70 shadow-[0_1px_2px_rgba(79,70,229,0.06)]"
                    : "text-slate-600 font-medium border border-transparent hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 transition-colors ${active ? "text-[#4F46E5]" : "text-slate-400"}`} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="space-y-2 p-3 pb-5 border-slate-200/60 border-t bg-slate-50/40">
        {!collapsed && (
          <div className="bg-white border border-slate-200/80 px-3 py-2.5 rounded-xl text-[11px] shadow-[0_1px_2px_rgba(15,23,42,0.025)]">
            <p className="font-bold text-slate-900 truncate">{user.name}</p>
            <p className="flex justify-between items-center text-slate-500 mt-0.5">
              <span className="font-medium">{user.role}</span>
              <span className="text-[#967332] font-semibold">By Nexovio</span>
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
            void signOut({ callbackUrl: "/login" });
          }}
          className="justify-start w-full text-slate-600 hover:text-red-600 hover:bg-red-50/70 text-xs rounded-xl"
        >
          <LogOut className="w-3.5 h-3.5" />
          {!collapsed && <span>{t(lang, "signOut")}</span>}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex bg-transparent min-h-screen">
      <WelcomeSplash companyName={user.companyName} userName={user.name} />
      <GlobalCustomSelect />
      <GlobalLanguageTranslator lang={lang} />
      <GlobalCurrencyFormatter currency={user.currency === "AED" ? "AED" : "INR"} />
      <AutoRegionDetector currentRegion={user.region === "AE" ? "AE" : "IN"} role={user.role} />
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? "w-16" : "w-62"}`}>
        <div className="top-0 sticky h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden z-50 fixed inset-0 flex">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)}>
            <button
              type="button"
              className="bg-white m-3 p-2 rounded-full text-slate-700 shadow-lg"
              onClick={() => setMobileOpen(false)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-col flex-1 min-w-0">
        <header className="top-0 z-30 sticky flex justify-between items-center gap-3 bg-white/85 backdrop-blur-md px-4 lg:px-6 py-2.5 border-slate-200/70 border-b shadow-[0_1px_8px_rgba(15,23,42,0.025)] no-print">
          <div className="flex flex-1 items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="w-4 h-4" />
            </Button>

            {/* Global Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="top-2.5 left-3 absolute w-4 h-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, "searchPlaceholder")}
                className="bg-slate-50/80 pl-9 border-slate-200/80 rounded-xl h-9 text-xs"
              />
              {searchHits.length > 0 && (
                <div className="top-10 right-0 left-0 z-40 absolute bg-white shadow-lg py-1.5 border border-slate-200 rounded-xl">
                  {searchHits.map((hit, idx) => (
                    <Link
                      key={idx}
                      href={hit.href}
                      onClick={() => {
                        setSearchQuery("");
                        setSearchHits([]);
                      }}
                      className="flex justify-between items-center hover:bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{hit.label}</p>
                        <p className="text-[11px] text-slate-500">{hit.sublabel}</p>
                      </div>
                      <Badge variant="secondary">{hit.type}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Chrome / Edge Installable Web App (PWA) Button */}
            <PwaInstallButton />

            {/* Online / Offline Indicator */}
            <span
              title={isOnline ? "Online — Live rate & optional cloud AI available" : "Offline — Local database & manual workflows active"}
              className={`hidden xl:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${isOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? "Online" : "Offline"}
            </span>

            {/* Global Live Gold Rate Pill (visible to ALL modules) */}
            {liveRates && (liveRates.gold24k || liveRates.gold22k || liveRates.gold21k) && (
              <Link
                href={user.region === "AE" ? "/dubai" : "/rates"}
                title={user.region === "AE" ? "Open Dubai / UAE Live AED Rates" : "Open Gold & Silver Live Rates"}
                className="hidden xl:flex items-center gap-1.5 bg-amber-50/70 hover:bg-amber-50 px-2.5 py-1 border border-[#C9A35C]/40 rounded-lg font-medium tabular-nums text-[11px] text-slate-800 transition-colors"
              >
                <TrendingUp className="w-3 h-3 text-[#C9A35C]" />
                {liveRates.gold24k && <span>24K {user.currency === "AED" ? `AED ${liveRates.gold24k}` : `₹${liveRates.gold24k}`}</span>}
                {liveRates.gold22k && <span className="text-slate-400">|</span>}
                {liveRates.gold22k && <span>22K {user.currency === "AED" ? `AED ${liveRates.gold22k}` : `₹${liveRates.gold22k}`}</span>}
                {user.region === "AE" && liveRates.gold21k && (
                  <>
                    <span className="text-slate-400">|</span>
                    <span className="font-semibold text-[#967332]">21K AED {liveRates.gold21k}</span>
                  </>
                )}
              </Link>
            )}

            {/* Command Palette Hint */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden lg:inline-flex items-center gap-1 bg-slate-50 hover:bg-slate-100 px-2 py-1 border border-slate-200 rounded-lg text-[11px] text-slate-500 cursor-pointer"
              title="Open Command Palette (Ctrl+K)"
            >
              <span>Ctrl+K</span>
            </button>

            {/* Language Switcher */}
            <div className="hidden sm:flex items-center bg-slate-50 p-0.5 border border-slate-200 rounded-lg text-[11px]">
              {(["en", "gu", "hi"] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLanguage(code)}
                  className={`rounded-md px-2 py-1 font-medium cursor-pointer ${lang === code ? "bg-white text-[#4F46E5] shadow-2xs" : "text-slate-500 hover:text-slate-800"
                    }`}
                >
                  {code === "en" ? "EN" : code === "gu" ? "ગુજ" : "हिं"}
                </button>
              ))}
            </div>

            {/* Quick Create */}
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuickOpen((o) => !o)}
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{t(lang, "quickCreate")}</span>
              </Button>
              {quickOpen && (
                <div
                  className="top-10 right-0 z-40 absolute space-y-0.5 bg-white shadow-lg p-1.5 border border-slate-200 rounded-xl w-52 text-xs"
                  onMouseLeave={() => setQuickOpen(false)}
                >
                  {showShowroom && (
                    <>
                      {canSeeTab("/showroom/pos") && <Link href="/showroom/pos" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        New POS Bill
                      </Link>}
                      {canSeeTab("/showroom/catalogue") && <Link href="/showroom/catalogue" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        Add Jewellery Product
                      </Link>}
                      {user.showVision && canSeeTab("/vision") && (
                        canSeeTab("/showroom/purchases") && (
                          <Link href="/showroom/purchases" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                            Scan Supplier Bill (OCR)
                          </Link>
                        )
                      )}
                    </>
                  )}
                  {showManufacturing && (
                    <>
                      {canSeeTab("/manufacturing/orders") && <Link href="/manufacturing/orders" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        New Production Order
                      </Link>}
                      {canSeeTab("/manufacturing/karigars") && <Link href="/manufacturing/karigars" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        Issue Gold to Karigar
                      </Link>}
                      {showCadDesign && canSeeTab("/manufacturing/designs") && <Link href="/manufacturing/designs" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        Open 3D CAD Studio
                      </Link>}
                      {canSeeTab("/manufacturing/intelligence") && <Link href="/manufacturing/intelligence" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                        Profit &amp; Gold Simulator
                      </Link>}
                    </>
                  )}
                  {user.showVision && canSeeTab("/vision") && (
                    <Link href="/vision" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                      Roboflow Vision &amp; QC
                    </Link>
                  )}
                  {canSeeTab("/rates") && <Link href="/rates" className="block hover:bg-slate-50 px-2.5 py-2 rounded-lg">
                    Live Gold &amp; Silver Rates
                  </Link>}
                </div>
              )}
            </div>

            {/* Voice Entry */}
            {showVoice && canSeeTab("/ai-center") && (
              <Button variant="outline" size="sm" onClick={() => setVoiceOpen(true)} className="text-xs">
                <Mic className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span className="hidden md:inline">{t(lang, "voiceEntry")}</span>
              </Button>
            )}

            {/* Global AI Assistant */}
            {showAiAssistant && canSeeTab("/ai-center") && (
              <Button size="sm" onClick={() => setAiOpen(true)} className="text-xs">
                <Sparkles className="w-3.5 h-3.5 text-[#F5E1B8]" />
                <span className="hidden sm:inline">{t(lang, "askAi")}</span>
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 mx-auto p-4 md:p-6 w-full max-w-[1440px]">{children}</main>
      </div>

      {showAiAssistant && canSeeTab("/ai-center") && <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} aiEnabled={user.aiEnabled} />}
      {showVoice && canSeeTab("/ai-center") && (
        <VoiceEntryModal
          open={voiceOpen}
          onOpenChange={setVoiceOpen}
          onConfirmed={() => router.refresh()}
        />
      )}

      {/* Global Ctrl+K Command Palette */}
      {paletteOpen && (
        <div
          className="z-50 fixed inset-0 flex justify-center items-start bg-slate-900/40 p-4 pt-20"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="bg-white shadow-2xl border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-slate-200 border-b">
              <Search className="w-4 h-4 text-slate-400" />
              <span className="font-semibold text-slate-700 text-xs">OrnaOS Quick Command Palette</span>
              <span className="ml-auto text-[10px] text-slate-400">ESC to close</span>
            </div>
            <div className="space-y-1 p-2 max-h-80 overflow-y-auto">
              {navSections.flatMap((sec) =>
                sec.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setPaletteOpen(false)}
                      className="flex items-center gap-2.5 hover:bg-indigo-50 px-3 py-2 rounded-lg text-slate-700 hover:text-[#4F46E5] text-xs"
                    >
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span className="font-medium">{item.label}</span>
                      <span className="ml-auto text-[10px] text-slate-400">{sec.title}</span>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
