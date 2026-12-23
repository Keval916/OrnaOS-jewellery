"use client";

import { useEffect, useState } from "react";
<<<<<<< HEAD
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2, Copy, Download } from "lucide-react";
=======
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2, Copy } from "lucide-react";
>>>>>>> ffe5bf7a5c7e2b2c80dc1148f42a4f41530dd9a8
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
<<<<<<< HEAD
  const [canDeleteCompanies, setCanDeleteCompanies] = useState(false);
  const [newLicenseJson, setNewLicenseJson] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number; combinedCount: number; showroomOnlyCount: number; mfgOnlyCount: number } | null>(null);
=======
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number } | null>(null);
>>>>>>> ffe5bf7a5c7e2b2c80dc1148f42a4f41530dd9a8
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);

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

  async function copyLicenseJson(company: TenantRow) {
    setErr("");
    setMsg("");
    setCopyingId(company.id);
    try {
      const res = await fetch(`/api/superadmin/license?companyId=${encodeURIComponent(company.id)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not generate the licence.");
        return;
      }
      const text = `${JSON.stringify(json.license, null, 2)}\n`;
      try {
        await navigator.clipboard.writeText(text);
        setMsg(`Licence JSON for ${company.name} copied. Send it to the customer to install on their licence page.`);
      } catch {
        // Clipboard blocked: download the same file instead.
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = typeof json.fileName === "string" ? json.fileName : "licence.json";
        a.click();
        URL.revokeObjectURL(url);
        setMsg(`Clipboard was blocked, so the licence JSON for ${company.name} was downloaded instead.`);
      }
    } finally {
      setCopyingId(null);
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
          Create customer companies &amp; Owner logins, and copy each company&apos;s licence JSON. Customer Owners can never access or assign Superadmin privileges.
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
<<<<<<< HEAD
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
=======
                  <div className="flex items-start gap-2">
                    <div className="flex flex-col items-end gap-1.5">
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
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saving || copyingId === c.id}
                        aria-label={`Copy licence JSON for ${c.name}`}
                        onClick={() => void copyLicenseJson(c)}
                        className="h-7 px-2"
                      >
                        <Copy className="h-3.5 w-3.5" /> {copyingId === c.id ? "Generating..." : "Copy JSON"}
                      </Button>
                    </div>
>>>>>>> ffe5bf7a5c7e2b2c80dc1148f42a4f41530dd9a8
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
