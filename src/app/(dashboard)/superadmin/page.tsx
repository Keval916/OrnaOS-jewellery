"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { LICENSE_AI_FEATURES, LICENSE_MODULES } from "@/lib/license-modules";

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
  edition: string;
  userCount: number;
  createdAt: string;
  users: Array<{ id: string; name: string; email: string; role: string; isActive: boolean }>;
}

export default function SuperadminPage() {
  const [companies, setCompanies] = useState<TenantRow[]>([]);
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number; combinedCount: number; showroomOnlyCount: number; mfgOnlyCount: number } | null>(null);
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [grants, setGrants] = useState<Record<string, { modules: string[]; ai: string[] }>>({});

  const [form, setForm] = useState({
    companyName: "",
    city: "",
    phone: "",
    gstNumber: "",
    edition: "COMBINED" as "COMBINED" | "SHOWROOM_ONLY" | "MANUFACTURING_ONLY",
    aiEnabled: true,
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
      setMsg(`Created "${form.companyName}" with Owner login: ${form.ownerEmail}`);
      setForm({
        companyName: "",
        city: "",
        phone: "",
        gstNumber: "",
        edition: "COMBINED",
        aiEnabled: true,
        ownerName: "",
        ownerEmail: "",
        ownerPassword: "",
      });
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleFlag(companyId: string, patch: Partial<Pick<TenantRow, "enableShowroom" | "enableManufacturing" | "aiEnabled">>) {
    const res = await fetch("/api/superadmin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, ...patch }),
    });
    if (res.ok) {
      setMsg("Updated customer edition entitlements.");
      setTimeout(() => setMsg(""), 3000);
      await load();
    }
  }

  function currentGrants(c: TenantRow) {
    return grants[c.id] ?? { modules: c.manualModules, ai: c.manualAiFeatures };
  }

  function toggleGrant(c: TenantRow, kind: "modules" | "ai", value: string) {
    const cur = currentGrants(c);
    const list = kind === "modules" ? cur.modules : cur.ai;
    const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
    setGrants({ ...grants, [c.id]: kind === "modules" ? { ...cur, modules: next } : { ...cur, ai: next } });
  }

  async function saveGrants(c: TenantRow) {
    const cur = currentGrants(c);
    const res = await fetch("/api/superadmin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId: c.id, manualModules: cur.modules, manualAiFeatures: cur.ai }),
    });
    if (res.ok) {
      setErr("");
      setMsg(`Menu access saved for ${c.name}. The customer must log out and back in.`);
      await load();
    } else {
      setErr("Could not save menu access.");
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
          Exclusive Superadmin panel: create customer companies &amp; Owner logins, manage editions &amp; AI entitlements. Customer Owners can never access or assign Superadmin privileges.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <Card><CardContent className="p-3"><p className="text-slate-500">Total Customers</p><p className="text-lg font-bold">{stats.totalCompanies}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-slate-500">Total Users</p><p className="text-lg font-bold">{stats.totalUsers}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-slate-500">Combined Ed.</p><p className="text-lg font-bold text-[#4F46E5]">{stats.combinedCount}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-slate-500">Showroom Only</p><p className="text-lg font-bold text-emerald-700">{stats.showroomOnlyCount}</p></CardContent></Card>
          <Card><CardContent className="p-3"><p className="text-slate-500">Factory Only</p><p className="text-lg font-bold text-[#967332]">{stats.mfgOnlyCount}</p></CardContent></Card>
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
              <div>
                <label className="text-slate-600 font-medium">Licensed Edition</label>
                <select
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                  value={form.edition}
                  onChange={(e) => setForm({ ...form, edition: e.target.value as typeof form.edition })}
                >
                  <option value="COMBINED">OrnaOS Complete (Showroom + Manufacturing)</option>
                  <option value="SHOWROOM_ONLY">OrnaOS Retail (Showroom Only)</option>
                  <option value="MANUFACTURING_ONLY">OrnaOS Factory (Manufacturing Only)</option>
                </select>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-2.5">
                <span className="font-medium">Enable AI Features (Voice, Vision, Alerts)</span>
                <Switch checked={form.aiEnabled} onCheckedChange={(v) => setForm({ ...form, aiEnabled: v })} />
              </div>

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

        {/* Customer Tenants Table */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-1.5"><Users className="h-4 w-4 text-[#C9A35C]" /> All Customer Companies ({companies.length})</CardTitle>
            <CardDescription className="text-xs">Metadata only — confidential customer invoices &amp; gold ledgers remain isolated.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companies.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.city || "-"} • {c.userCount} user(s) • Owner:{" "}
                      {c.users.map((u) => `${u.email} (${u.role})`).join(", ") || "None"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="gold">{c.edition}</Badge>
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
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-100">
                  <label className="flex items-center gap-1.5">
                    <Switch checked={c.enableShowroom} onCheckedChange={(v) => void toggleFlag(c.id, { enableShowroom: v })} />
                    <span>Showroom</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Switch checked={c.enableManufacturing} onCheckedChange={(v) => void toggleFlag(c.id, { enableManufacturing: v })} />
                    <span>Manufacturing</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Switch checked={c.aiEnabled} onCheckedChange={(v) => void toggleFlag(c.id, { aiEnabled: v })} />
                    <span>AI</span>
                  </label>
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <p className="font-semibold text-slate-700">Menu access (used when no signed licence key is installed)</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {LICENSE_MODULES.map((m) => (
                      <label key={m} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={currentGrants(c).modules.includes(m)} onChange={() => toggleGrant(c, "modules", m)} />
                        <span>{m}</span>
                      </label>
                    ))}
                  </div>
                  <p className="font-semibold text-slate-700">AI features</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {LICENSE_AI_FEATURES.map((f) => (
                      <label key={f} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={currentGrants(c).ai.includes(f)} onChange={() => toggleGrant(c, "ai", f)} />
                        <span>{f}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <Button type="button" size="sm" disabled={saving} onClick={() => void saveGrants(c)}>Save menu access</Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
