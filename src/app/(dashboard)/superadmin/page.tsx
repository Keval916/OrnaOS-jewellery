"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Building2, Plus, CheckCircle2, AlertTriangle, Users, Lock, Trash2, Copy, Download, Database } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ALL_APP_TABS, filterAppTabs, NO_APP_TABS } from "@/lib/permissions/tabs";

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
  enableTally: boolean;
  edition: string;
  userCount: number;
  createdAt: string;
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    allowedTabs: string[];
    canUseShowroom: boolean;
    canUseManufacturing: boolean;
    canUseCadDesign: boolean;
  }>;
}

interface BackupAccessRequestRow {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
  company: { id: string; name: string };
  requestedBy: { id: string; name: string; email: string };
}

function getOwnerAvailableTabs(company: TenantRow, owner?: TenantRow["users"][number]) {
  return filterAppTabs(ALL_APP_TABS, {
    enableShowroom: company.enableShowroom,
    enableManufacturing: company.enableManufacturing,
    aiEnabled: company.aiEnabled,
    canUseShowroom: owner?.canUseShowroom ?? company.enableShowroom,
    canUseManufacturing: owner?.canUseManufacturing ?? company.enableManufacturing,
    canUseCadDesign: owner?.canUseCadDesign ?? company.enableManufacturing,
  });
}

export default function SuperadminPage() {
  const [companies, setCompanies] = useState<TenantRow[]>([]);
  const [backupRequests, setBackupRequests] = useState<BackupAccessRequestRow[]>([]);
  const [canDeleteCompanies, setCanDeleteCompanies] = useState(false);
  const [stats, setStats] = useState<{ totalCompanies: number; totalUsers: number; combinedCount: number; showroomOnlyCount: number; mfgOnlyCount: number } | null>(null);
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [editingOwner, setEditingOwner] = useState<{ id: string; name: string; allowedTabs: string[] } | null>(null);
  const [savingMenus, setSavingMenus] = useState(false);
  const [targetCompanyId, setTargetCompanyId] = useState<string>("");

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
      const loadedCompanies: TenantRow[] = data.companies || [];
      setCompanies(loadedCompanies);
      setTargetCompanyId((prev) => {
        if (prev && loadedCompanies.some((c) => c.id === prev)) return prev;
        const firstOwner = loadedCompanies.find((c) => c.users.some((u) => u.role === "OWNER"));
        return firstOwner?.id || loadedCompanies[0]?.id || "";
      });
      setBackupRequests(data.backupAccessRequests || []);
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

  async function toggleCompanyEntitlement(company: TenantRow, patch: Partial<Pick<TenantRow, "enableShowroom" | "enableManufacturing" | "aiEnabled" | "enableTally">>) {
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/superadmin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: company.id, ...patch }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not update customer access.");
        return;
      }
      setMsg(`Updated module access for ${company.name}.`);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function decideBackupRequest(request: BackupAccessRequestRow, decision: "APPROVED" | "DENIED") {
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/superadmin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backupAccessRequestId: request.id, decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not review the backup request.");
        return;
      }
      setMsg(`${decision === "APPROVED" ? "Approved" : "Denied"} the backup request for ${request.company.name}.`);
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

  async function downloadLicenseJson(company: TenantRow) {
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
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = typeof json.fileName === "string" ? json.fileName : "owner-license.json";
      link.click();
      URL.revokeObjectURL(url);
      setMsg(`Signed Owner license for ${company.name} downloaded.`);
    } finally {
      setCopyingId(null);
    }
  }

  async function saveOwnerMenus() {
    if (!editingOwner) return;
    setSavingMenus(true);
    setErr("");
    try {
      const res = await fetch("/api/superadmin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: editingOwner.id, allowedTabs: editingOwner.allowedTabs }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not save Owner menu access.");
        return;
      }
      setMsg(`Saved menu access for ${editingOwner.name}.`);
      setEditingOwner(null);
      await load();
    } finally {
      setSavingMenus(false);
    }
  }

  if (denied) {
    return (
      <Card className="bg-red-50/40 mx-auto mt-16 border-red-200 max-w-lg">
        <CardContent className="space-y-3 p-8 text-center">
          <Lock className="mx-auto w-10 h-10 text-red-600" />
          <h1 className="font-bold text-slate-900 text-lg">Restricted — Platform Superadmin Only</h1>
          <p className="text-slate-600 text-xs">
            This control panel is reserved strictly for Nexovio Digital Solutions Platform Superadmin. Customer Owners can manage their own organization &amp; staff inside <strong>Settings</strong>.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-bold text-slate-900 text-xl">
          <ShieldCheck className="w-5 h-5 text-[#4F46E5]" />
          Platform Superadmin — Nexovio Control Center
        </h1>
        <p className="text-slate-500 text-xs">
          Create customer companies &amp; Owner logins, and copy each company&apos;s licence JSON. Customer Owners can never access or assign Superadmin privileges.
        </p>
      </div>

      {stats && (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="gap-3 grid grid-cols-2 max-w-md flex-1">
            <Card><CardContent className="p-3"><p className="text-slate-500">Total Customers</p><p className="font-bold text-lg">{stats.totalCompanies}</p></CardContent></Card>
            <Card><CardContent className="p-3"><p className="text-slate-500">Total Users</p><p className="font-bold text-lg">{stats.totalUsers}</p></CardContent></Card>
          </div>
          {companies.length > 0 && (
            <div className="flex flex-col gap-1 min-w-[230px]">
              <label className="font-semibold text-[11px] text-slate-600">Target Company to Populate</label>
              <select
                value={targetCompanyId}
                onChange={(e) => setTargetCompanyId(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#4F46E5] focus:outline-none"
              >
                {companies.map((c) => {
                  const ownerEmail = c.users.find((u) => u.role === "OWNER")?.email || c.users[0]?.email || "No user";
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name} ({ownerEmail})
                    </option>
                  );
                })}
              </select>
            </div>
          )}
          <Button
            type="button"
            disabled={saving || !targetCompanyId}
            onClick={async () => {
              const target = companies.find((c) => c.id === targetCompanyId);
              if (!window.confirm(`Populate realistic Gujarati customers, 35 Bengali karigars, 30 job cards, 35 POS sales, RFID tags, stones & purchases into "${target?.name || "selected company"}"?`)) return;
              setSaving(true);
              setErr("");
              setMsg("");
              try {
                const res = await fetch("/api/superadmin/populate-sample", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ companyId: targetCompanyId }),
                });
                const j = await res.json().catch(() => ({}));
                if (res.ok && j.summary) {
                  setMsg(`Live data populated for "${j.companyName || target?.name}"! Customers: ${j.summary.customers} | Karigars: ${j.summary.karigars} | Job Cards: ${j.summary.jobCards} | Sales: ${j.summary.sales} | Products: ${j.summary.products} | Stones: ${j.summary.stones} | RFID: ${j.summary.rfidTags}`);
                  await load();
                } else {
                  setErr(j.error || "Failed to populate live data.");
                }
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Populating..." : "Populate Live Operations Data"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving || !targetCompanyId}
            onClick={async () => {
              const target = companies.find((c) => c.id === targetCompanyId);
              if (!window.confirm(`Populate ALL remaining tabs (Schemes, Rate Locks, Jangad Memos, Old Gold, Repairs, Customer Orders, Returns, Raw Materials, 3D CAD, Branches, Transfers, Outsource, Vault Register, Vouchers) into "${target?.name || "selected company"}"?`)) return;
              setSaving(true);
              setErr("");
              setMsg("");
              try {
                const res = await fetch("/api/superadmin/populate-extra", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ companyId: targetCompanyId }),
                });
                const j = await res.json().catch(() => ({}));
                if (res.ok) {
                  setMsg(j.summary || `All remaining tabs populated for "${target?.name}"!`);
                  await load();
                } else {
                  setErr(j.error || "Failed to populate remaining tabs.");
                }
              } finally {
                setSaving(false);
              }
            }}
          >
            Populate All Remaining Tabs
          </Button>
        </div>
      )}

      {msg && (
        <div className="flex items-center gap-2 bg-emerald-50 px-3 py-2 border border-emerald-200 rounded-lg text-emerald-800 text-xs">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}
      {err && (
        <div className="flex items-center gap-2 bg-red-50 px-3 py-2 border border-red-200 rounded-lg text-red-700 text-xs">
          <AlertTriangle className="w-4 h-4" /> {err}
        </div>
      )}

      {backupRequests.length > 0 && (
        <Card className="border-amber-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm"><Database className="w-4 h-4 text-[#C9A35C]" /> Company Backup Access Requests ({backupRequests.length})</CardTitle>
            <CardDescription className="text-xs">Owners need approval before they can create and download a company-only database archive.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {backupRequests.map((request) => (
              <div key={request.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 p-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold text-slate-900">{request.company.name} · {request.requestedBy.name} ({request.requestedBy.email})</p>
                  <p className="whitespace-pre-wrap text-slate-700">{request.reason}</p>
                  <p className="text-[11px] text-slate-500">Requested {new Date(request.createdAt).toLocaleString("en-IN")}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" disabled={saving} onClick={() => void decideBackupRequest(request, "APPROVED")}>Approve</Button>
                  <Button size="sm" variant="outline" disabled={saving} className="border-red-200 text-red-700 hover:bg-red-50" onClick={() => void decideBackupRequest(request, "DENIED")}>Deny</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="gap-4 grid grid-cols-1 lg:grid-cols-12">
        {/* Create Customer + Owner Account */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm"><Building2 className="w-4 h-4 text-[#4F46E5]" /> Create Customer &amp; Owner Account</CardTitle>
            <CardDescription className="text-xs">The Owner can then create their own Managers, Staff &amp; Karigars inside Settings.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createCustomer} className="space-y-2.5 text-xs">
              <Input placeholder="Jewellery Business Name *" required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              <div className="gap-2 grid grid-cols-2">
                <Input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <Input placeholder="GSTIN (Optional)" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
              <div className="space-y-2 pt-2.5 border-t">
                <p className="font-semibold text-slate-700">Customer Owner Login</p>
                <Input placeholder="Owner Full Name *" required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
                <Input type="email" placeholder="Owner Email *" required value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
                <Input type="password" placeholder="Owner Password (min 8 chars) *" minLength={8} required value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} />
              </div>

              <Button type="submit" disabled={saving} className="w-full">
                <Plus className="w-3.5 h-3.5" /> {saving ? "Creating..." : "Create Customer & Owner"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Customer Tenants Table */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm"><Users className="w-4 h-4 text-[#C9A35C]" /> All Customer Companies ({companies.length})</CardTitle>
            <CardDescription className="text-xs">Metadata only — confidential customer invoices &amp; gold ledgers remain isolated.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companies.map((c) => (
              <div key={c.id} className="space-y-2 p-3 border border-slate-200 rounded-lg">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.city || "-"} • {c.userCount} user(s) • Owner:{" "}
                      {c.users.map((u) => `${u.email} (${u.role})`).join(", ") || "None"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-slate-600" aria-label={`Module access for ${c.name}`}>
                      <label className="inline-flex items-center gap-1.5">
                        <Switch checked={c.enableShowroom} disabled={saving} onCheckedChange={(enabled) => void toggleCompanyEntitlement(c, { enableShowroom: enabled })} />
                        Showroom
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <Switch checked={c.enableManufacturing} disabled={saving} onCheckedChange={(enabled) => void toggleCompanyEntitlement(c, { enableManufacturing: enabled })} />
                        Manufacturing
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <Switch checked={c.aiEnabled} disabled={saving} onCheckedChange={(enabled) => void toggleCompanyEntitlement(c, { aiEnabled: enabled })} />
                        AI
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <Switch checked={c.enableTally} disabled={saving} onCheckedChange={(enabled) => void toggleCompanyEntitlement(c, { enableTally: enabled })} />
                        Tally books
                      </label>
                    </div>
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
                          className="hover:bg-red-50 px-2 border-red-200 h-7 text-red-700 hover:text-red-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      {c.users.some((user) => user.role === "OWNER") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving || savingMenus}
                          onClick={() => {
                            const owner = c.users.find((user) => user.role === "OWNER");
                            if (owner) setEditingOwner({ id: owner.id, name: owner.name, allowedTabs: owner.allowedTabs ?? [] });
                          }}
                          className="px-2 h-7"
                        >
                          Edit Owner Menus
                        </Button>
                      )}
                      {c.users.some((user) => user.role === "OWNER") && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={saving || copyingId === c.id}
                            aria-label={`Copy signed Owner license for ${c.name}`}
                            onClick={() => void copyLicenseJson(c)}
                            className="px-2 h-7"
                          >
                            <Copy className="w-3.5 h-3.5" /> {copyingId === c.id ? "Generating..." : "Copy Owner License"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={saving || copyingId === c.id}
                            aria-label={`Download signed Owner license for ${c.name}`}
                            onClick={() => void downloadLicenseJson(c)}
                            className="px-2 h-7"
                          >
                            <Download className="w-3.5 h-3.5" /> Download .json
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {editingOwner && c.users.some((user) => user.id === editingOwner.id) && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">Sidebar menus for {editingOwner.name}</p>
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingOwner({ ...editingOwner, allowedTabs: [] })}>Clear restrictions</Button>
                    </div>
                    <p className="text-[11px] text-slate-500">Select the exact menus this Owner can see. An empty selection allows role defaults.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {getOwnerAvailableTabs(c, c.users.find((user) => user.id === editingOwner.id)).map((tab) => (
                        <label key={tab.href} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!editingOwner.allowedTabs.includes(NO_APP_TABS) && (editingOwner.allowedTabs.length === 0 || editingOwner.allowedTabs.includes(tab.href))}
                            onChange={(event) => {
                              const available = getOwnerAvailableTabs(c, c.users.find((user) => user.id === editingOwner.id)).map((item) => item.href);
                              const current = editingOwner.allowedTabs.length === 0
                                ? available
                                : editingOwner.allowedTabs.filter((href) => available.includes(href));
                              const next = event.target.checked
                                ? [...new Set([...current, tab.href])]
                                : current.filter((href) => href !== tab.href);
                              setEditingOwner({
                                ...editingOwner,
                                allowedTabs: next.length > 0 ? next : [NO_APP_TABS],
                              });
                            }}
                          />
                          <span>{tab.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingOwner(null)}>Cancel</Button>
                      <Button type="button" size="sm" disabled={savingMenus} onClick={() => void saveOwnerMenus()}>{savingMenus ? "Saving..." : "Save menus"}</Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
