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
} from "lucide-react";
import { t, type Lang } from "@/lib/i18n/dictionaries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AiAssistantDrawer } from "@/components/ai/AiAssistantDrawer";
import { VoiceEntryModal } from "@/components/ai/VoiceEntryModal";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { WelcomeSplash } from "@/components/layout/WelcomeSplash";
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
  const [liveRates, setLiveRates] = useState<{ gold24k?: string; gold22k?: string } | null>(null);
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

  // Live gold rate ticker — accessible across ALL licensed modules
  useEffect(() => {
    fetch("/api/rates")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.latest) return;
        const r24 = data.latest.find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("24K"));
        const r22 = data.latest.find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("22K"));
        setLiveRates({
          gold24k: r24 ? Number(r24.ratePerGram).toLocaleString("en-IN") : undefined,
          gold22k: r22 ? Number(r22.ratePerGram).toLocaleString("en-IN") : undefined,
        });
      })
      .catch(() => undefined);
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
        { href: "/features", label: "Powerful Features", icon: Sparkles },
        { href: "/smartweigh", label: "SmartWeigh Tagging", icon: Scale },
        { href: "/worker", label: "Smart Worker Mode", icon: QrCode },
        { href: "/rates", label: "Gold & Silver Rates", icon: TrendingUp },
        ...(user.showVision ? [{ href: "/vision", label: "Roboflow Vision & QC", icon: Camera }] : []),
        ...(showAiAutomation ? [{ href: "/ai-center", label: t(lang, "aiCenter"), icon: Sparkles }] : []),
      ],
    },
    ...(showShowroom
      ? [
        {
          title: t(lang, "showroom"),
          items: [
            { href: "/showroom/pos", label: t(lang, "posBilling"), icon: ShoppingBag },
            { href: "/showroom/catalogue", label: t(lang, "catalogue"), icon: Gem },
            { href: "/showroom/sales", label: t(lang, "sales"), icon: Receipt },
            { href: "/showroom/purchases", label: t(lang, "purchases"), icon: FileScan },
            { href: "/showroom/exchange-repairs", label: t(lang, "exchangeRepairs"), icon: RefreshCw },
            { href: "/showroom/parties", label: t(lang, "parties"), icon: Users },
            { href: "/showroom/schemes", label: "Schemes, Memos & Vault", icon: Scale },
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
            { href: "/manufacturing/orders", label: t(lang, "productionOrders"), icon: ClipboardList },
            { href: "/manufacturing/job-cards", label: t(lang, "jobCards"), icon: QrCode },
            { href: "/manufacturing/board", label: t(lang, "productionBoard"), icon: Kanban },
            { href: "/manufacturing/karigars", label: t(lang, "karigars"), icon: Scale },
            { href: "/manufacturing/intelligence", label: "Gold & Profit Hub", icon: Calculator },
            { href: "/manufacturing/raw-materials", label: t(lang, "rawMaterials"), icon: Package },
            ...(showCadDesign ? [{ href: "/manufacturing/designs", label: "3D CAD & Designs", icon: Palette }] : []),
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
        ...(user.showAccounts
          ? [{ href: "/accounts", label: t(lang, "accounts"), icon: BookOpen }]
          : []),
        ...(user.showTally
          ? [{ href: "/tally", label: "Tally Books", icon: Calculator }]
          : []),
        ...(user.role === "OWNER" || user.role === "SUPERADMIN" ? [
          { href: "/settings", label: t(lang, "settings"), icon: Settings },
          { href: "/settings/hardware", label: "Hardware & Scales", icon: Scale },
        ] : []),
      ],
    },
  ];

  // Apply strict tab-level visibility across ALL non-SUPERADMIN roles
  const navSections = rawNavSections
    .map((sec) => ({ ...sec, items: sec.items.filter((item) => canSeeTab(item.href)) }))
    .filter((sec) => sec.items.length > 0);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200">
        <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
          <div className="h-8 w-8 shrink-0 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center">
            <Gem className="h-4 w-4 text-[#F5E1B8]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">{t(lang, "appName")}</p>
              <p className="text-[10px] text-[#967332] truncate">{user.companyName}</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          title="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {navSections.map((sec) => (
          <div key={sec.title} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {sec.title}
              </p>
            )}
            {sec.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${active
                    ? "bg-indigo-50 text-[#4F46E5]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#4F46E5]" : "text-slate-400"}`} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3 pb-6 space-y-2">
        {!collapsed && (
          <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px]">
            <p className="font-semibold text-slate-800 truncate">{user.name}</p>
            <p className="text-slate-500 flex items-center justify-between">
              <span>{user.role}</span>
              <span className="text-[#967332]">By Nexovio</span>
            </p>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full justify-start text-xs text-slate-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          {!collapsed && <span>{t(lang, "signOut")}</span>}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      <WelcomeSplash companyName={user.companyName} userName={user.name} />
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-150 ${collapsed ? "w-16" : "w-60"}`}>
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)}>
            <button
              type="button"
              className="m-3 rounded-full bg-white p-2 text-slate-700"
              onClick={() => setMobileOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-2.5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>

            {/* Global Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, "searchPlaceholder")}
                className="pl-8 h-9 text-xs bg-slate-50 border-slate-200"
              />
              {searchHits.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-40 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5">
                  {searchHits.map((hit, idx) => (
                    <Link
                      key={idx}
                      href={hit.href}
                      onClick={() => {
                        setSearchQuery("");
                        setSearchHits([]);
                      }}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50"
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
              className={`hidden xl:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                isOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? "Online" : "Offline"}
            </span>

            {/* Global Live Gold Rate Pill (visible to ALL modules) */}
            {liveRates && (liveRates.gold24k || liveRates.gold22k) && (
              <Link
                href="/rates"
                title="Open Gold & Silver Live Rates"
                className="hidden xl:flex items-center gap-1.5 rounded-lg border border-[#C9A35C]/40 bg-amber-50/70 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-amber-50 transition-colors tabular-nums"
              >
                <TrendingUp className="h-3 w-3 text-[#C9A35C]" />
                {liveRates.gold24k && <span>24K ₹{liveRates.gold24k}</span>}
                {liveRates.gold22k && <span className="text-slate-400">|</span>}
                {liveRates.gold22k && <span>22K ₹{liveRates.gold22k}</span>}
              </Link>
            )}

            {/* Command Palette Hint */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 cursor-pointer"
              title="Open Command Palette (Ctrl+K)"
            >
              <span>Ctrl+K</span>
            </button>

            {/* Language Switcher */}
            <div className="hidden sm:flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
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
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t(lang, "quickCreate")}</span>
              </Button>
              {quickOpen && (
                <div
                  className="absolute right-0 top-10 z-40 w-52 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 text-xs space-y-0.5"
                  onMouseLeave={() => setQuickOpen(false)}
                >
                  {showShowroom && (
                    <>
                      {canSeeTab("/showroom/pos") && <Link href="/showroom/pos" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        New POS Bill
                      </Link>}
                      {canSeeTab("/showroom/catalogue") && <Link href="/showroom/catalogue" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        Add Jewellery Product
                      </Link>}
                      {user.showVision && canSeeTab("/vision") && (
                        canSeeTab("/showroom/purchases") && (
                        <Link href="/showroom/purchases" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                          Scan Supplier Bill (OCR)
                        </Link>
                        )
                      )}
                    </>
                  )}
                  {showManufacturing && (
                    <>
                      {canSeeTab("/manufacturing/orders") && <Link href="/manufacturing/orders" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        New Production Order
                      </Link>}
                      {canSeeTab("/manufacturing/karigars") && <Link href="/manufacturing/karigars" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        Issue Gold to Karigar
                      </Link>}
                      {showCadDesign && canSeeTab("/manufacturing/designs") && <Link href="/manufacturing/designs" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        Open 3D CAD Studio
                      </Link>}
                      {canSeeTab("/manufacturing/intelligence") && <Link href="/manufacturing/intelligence" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                        Profit &amp; Gold Simulator
                      </Link>}
                    </>
                  )}
                  {user.showVision && canSeeTab("/vision") && (
                    <Link href="/vision" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                      Roboflow Vision &amp; QC
                    </Link>
                  )}
                  {canSeeTab("/rates") && <Link href="/rates" className="block rounded-lg px-2.5 py-2 hover:bg-slate-50">
                    Live Gold &amp; Silver Rates
                  </Link>}
                </div>
              )}
            </div>

            {/* Voice Entry */}
            {showVoice && canSeeTab("/ai-center") && (
              <Button variant="outline" size="sm" onClick={() => setVoiceOpen(true)} className="text-xs">
                <Mic className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span className="hidden md:inline">{t(lang, "voiceEntry")}</span>
              </Button>
            )}

            {/* Global AI Assistant */}
            {showAiAssistant && canSeeTab("/ai-center") && (
              <Button size="sm" onClick={() => setAiOpen(true)} className="text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#F5E1B8]" />
                <span className="hidden sm:inline">{t(lang, "askAi")}</span>
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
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
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 pt-20 p-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
              <Search className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-700">OrnaOS Quick Command Palette</span>
              <span className="ml-auto text-[10px] text-slate-400">ESC to close</span>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {navSections.flatMap((sec) =>
                sec.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setPaletteOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-700 hover:bg-indigo-50 hover:text-[#4F46E5]"
                    >
                      <Icon className="h-4 w-4 text-slate-400" />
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
