"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

// Mirrors LICENSE_MODULES and LICENSE_AI_FEATURES in src/lib/license.ts (kept here because that file is server-only).
const MODULE_OPTIONS = [
  "CORE",
  "SHOWROOM",
  "MANUFACTURING",
  "KARIGAR",
  "INVENTORY",
  "ACCOUNTS",
  "REPORTS",
  "CAD_DESIGN",
  "AI_ASSISTANT",
  "AI_VOICE",
  "AI_AUTOMATION",
  "AI_VISION",
] as const;

const AI_OPTIONS = [
  "AI_TEXT",
  "AI_VOICE_INPUT",
  "AI_VOICE_OUTPUT",
  "AI_AUTOMATION",
  "AI_VISION",
  "AI_CAD_GENERATION",
  "AI_ADVANCED_ANALYTICS",
] as const;

interface TenantRow {
  id: string;
  installationId: string;
  name: string;
  city: string | null;
  phone: string | null;
  gstNumber: string | null;
  enableShowroom: boolean;
  enableManufacturing: boolean;
  aiEnabled: boolean;
  manualModules: string[];
  manualAiFeatures: string[];
  userCount: number;
  createdAt: string;
  users: Array<{ id: string; name: string; email: string; role: string; isActive: boolean }>;
}

type MenuState = { modules: string[]; aiFeatures: string[] };

export default function SuperadminPage() {
  const [companies, setCompanies] = useState<TenantRow[]>([]);
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number } | null>(null);
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  // Unsaved menu ticks per company, keyed by company id.
  const [menuDrafts, setMenuDrafts] = useState<Record<string, MenuState>>({});

  const [form, setForm] = useState({
    companyName: "",
    city: "",
    phone: "",
    gstNumber: "",
    ownerName: "",
    ownerEmail: "",
    ownerPassword: "",
  });

  async function load() {
    const res = await fetch("/api/superadmin");
    if (res.status === 403 || res.status === 401) {
      setDenied(true);
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setCompanies(data.companies || []);
      setStats(data.stats || null);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  // Company-level on/off for Showroom, Manufacturing and AI. Switching one off hides that module for the whole company.
  async function toggleFlag(company: TenantRow, patch: Partial<Pick<TenantRow, "enableShowroom" | "enableManufacturing" | "aiEnabled">>) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/superadmin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId: company.id, ...patch }),
    });
    if (!res.ok) {
      setErr(`Could not update ${company.name}.`);
      return;
    }
    setMsg(`Updated ${company.name}. The owner must log out and back in to see changes.`);
    await load();
  }

  function menuFor(c: TenantRow): MenuState {
    return menuDrafts[c.id] ?? { modules: c.manualModules, aiFeatures: c.manualAiFeatures };
  }

  function toggleMenu(c: TenantRow, kind: "modules" | "aiFeatures", value: string) {
    const current = menuFor(c);
    const list = current[kind];
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    setMenuDrafts({ ...menuDrafts, [c.id]: { ...current, [kind]: next } });
  }

  async function saveMenu(c: TenantRow) {
    const menu = menuFor(c);
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/superadmin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: c.id, manualModules: menu.modules, manualAiFeatures: menu.aiFeatures }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not save menu access.");
        return;
      }
      const next = { ...menuDrafts };
      delete next[c.id];
      setMenuDrafts(next);
      setMsg(`Menu access saved for ${c.name}. The owner must log out and back in to see changes.`);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function createCustomer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/superadmin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not create customer account.");
        return;
      }
      setMsg(`Created "${form.companyName}" with Owner login: ${form.ownerEmail}. All menus are on; untick any you do not want.`);
      setForm({
        companyName: "",
        city: "",
        phone: "",
        gstNumber: "",
        ownerName: "",
        ownerEmail: "",
        ownerPassword: "",
      });
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function deleteCompany(company: TenantRow) {
    const confirmed = window.confirm(
      `Permanently delete ${company.name} and its ${company.userCount} user(s) and company data? This cannot be undone.`,
    );
    if (!confirmed) return;
    setErr("");
    setMsg("");
    setSaving(true);
    try {
      const res = await fetch("/api/superadmin", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: company.id, confirmName: company.name }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not delete company.");
        return;
      }
      setMsg(`Deleted ${company.name} and its company data.`);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (denied) {
    return (
      <Card className="max-w-lg mx-auto mt-16 border-red-200 bg-red-50/40">
        <CardContent className="p-8 text-center space-y-3">
          <Lock className="h-10 w-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">Restricted — Platform Superadmin Only</h1>
          <p className="text-xs text-slate-600">
            This control panel is reserved strictly for Nexovio Digital Solutions Platform Superadmin. Customer Owners can manage their own organization &amp; staff inside <strong>Settings</strong>.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#4F46E5]" />
          Platform Superadmin — Nexovio Control Center
        </h1>
        <p className="text-xs text-slate-500">
          Create customer companies &amp; Owner logins, and choose which menus each company can use. Customer Owners can never access or assign Superadmin privileges.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 text-xs max-w-md">
          <Card><CardContent className="p-3"><p className="text-slate-500">Total Customers</p><p className="text-lg font-bold">{stats.totalCompanies}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-slate-500">Total Users</p><p className="text-lg font-bold">{stats.totalUsers}</p></CardContent></Card>
        </div>
      )}

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" /> {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Create Customer + Owner Account */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-1.5"><Building2 className="h-4 w-4 text-[#4F46E5]" /> Create Customer &amp; Owner Account</CardTitle>
            <CardDescription className="text-xs">The Owner can then create their own Managers, Staff &amp; Karigars inside Settings.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createCustomer} className="space-y-2.5 text-xs">
              <Input placeholder="Jewellery Business Name *" required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <Input placeholder="GSTIN (Optional)" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
              <div className="border-t pt-2.5 space-y-2">
                <p className="font-semibold text-slate-700">Customer Owner Login</p>
                <Input placeholder="Owner Full Name *" required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
                <Input type="email" placeholder="Owner Email *" required value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
                <Input type="password" placeholder="Owner Password (min 8 chars) *" minLength={8} required value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} />
              </div>

              <Button type="submit" disabled={saving} className="w-full">
                <Plus className="h-3.5 w-3.5" /> {saving ? "Creating..." : "Create Customer & Owner"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Customer Companies + menu access */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-1.5"><Users className="h-4 w-4 text-[#C9A35C]" /> All Customer Companies ({companies.length})</CardTitle>
            <CardDescription className="text-xs">Metadata only — confidential customer invoices &amp; gold ledgers remain isolated.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companies.map((c) => {
              const menu = menuFor(c);
              const dirty = Boolean(menuDrafts[c.id]);
              return (
                <div key={c.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {c.city || "-"} • {c.userCount} user(s) • Owner:{" "}
                        {c.users.map((u) => `${u.email} (${u.role})`).join(", ") || "None"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      aria-label={`Delete ${c.name}`}
                      onClick={() => void deleteCompany(c)}
                      className="h-7 border-red-200 px-2 text-red-700 hover:bg-red-50 hover:text-red-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-2">
                    <span className="font-semibold text-slate-700">Modules on/off:</span>
                    <label className="flex items-center gap-1.5">
                      <Switch checked={c.enableShowroom} disabled={saving} onCheckedChange={(v) => void toggleFlag(c, { enableShowroom: v })} />
                      <span>Showroom</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <Switch checked={c.enableManufacturing} disabled={saving} onCheckedChange={(v) => void toggleFlag(c, { enableManufacturing: v })} />
                      <span>Manufacturing</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <Switch checked={c.aiEnabled} disabled={saving} onCheckedChange={(v) => void toggleFlag(c, { aiEnabled: v })} />
                      <span>AI</span>
                    </label>
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold text-slate-700">Menus this company can use</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {MODULE_OPTIONS.map((m) => (
                        <label key={m} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={menu.modules.includes(m)}
                            onChange={() => toggleMenu(c, "modules", m)}
                          />
                          <span>{m}</span>
                        </label>
                      ))}
                    </div>
                    <p className="font-semibold text-slate-700 pt-1">AI features</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {AI_OPTIONS.map((f) => (
                        <label key={f} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={menu.aiFeatures.includes(f)}
                            onChange={() => toggleMenu(c, "aiFeatures", f)}
                          />
                          <span>{f}</span>
                        </label>
                      ))}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving || !dirty}
                      onClick={() => void saveMenu(c)}
                      className="h-7 px-3"
                    >
                      Save menu access
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
