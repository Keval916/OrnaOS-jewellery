"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2, Copy, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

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
  edition: string;
  userCount: number;
  createdAt: string;
  users: Array<{ id: string; name: string; email: string; role: string; isActive: boolean }>;
}

export default function SuperadminPage() {
  const [companies, setCompanies] = useState<TenantRow[]>([]);
  const [canDeleteCompanies, setCanDeleteCompanies] = useState(false);
  const [newLicenseJson, setNewLicenseJson] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number; combinedCount: number; showroomOnlyCount: number; mfgOnlyCount: number } | null>(null);
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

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
      setCanDeleteCompanies(data.canDeleteCompanies === true);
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
      if (json.company?.id && json.license) {
        setNewLicenseJson((current) => ({ ...current, [json.company.id]: JSON.stringify(json.license, null, 2) }));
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
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="gold">{c.edition}</Badge>
                      {canDeleteCompanies && (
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
                      )}
                    </div>
                    {newLicenseJson[c.id] && (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await navigator.clipboard.writeText(newLicenseJson[c.id]);
                            setMsg(`Signed license JSON for ${c.name} copied to clipboard.`);
                          }}
                          className="h-7 border-indigo-200 px-2 text-indigo-700 hover:bg-indigo-50"
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy JSON
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const blob = new Blob([newLicenseJson[c.id]], { type: "application/json" });
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement("a");
                            link.href = url;
                            link.download = `${c.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-license.json`;
                            link.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="h-7 px-2"
                        >
                          <Download className="h-3.5 w-3.5" /> .json
                        </Button>
                      </div>
                    )}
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
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
