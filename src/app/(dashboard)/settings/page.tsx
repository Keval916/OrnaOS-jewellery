"use client";

import { useEffect, useState } from "react";
import { Settings, Database, Users, ShieldCheck, KeyRound } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export default function SettingsPage() {
  const [company, setCompany] = useState<{
    name: string;
    tagline: string;
    gstNumber: string;
    phone: string;
    address: string;
    enableShowroom: boolean;
    enableManufacturing: boolean;
    aiEnabled: boolean;
    varianceTolerancePct: string;
    defaultGstPct: string;
  } | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string; role: string; canUseShowroom: boolean; canUseManufacturing: boolean }>>([]);
  const [backups, setBackups] = useState<Array<{ id: string; fileName: string; sizeBytes: string; status: string; createdAt: string }>>([]);
  const [msg, setMsg] = useState("");
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "SALESPERSON", canUseShowroom: true, canUseManufacturing: false });

  async function load() {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const d = await res.json();
      setCompany(d.company);
      setUsers(d.users || []);
      setBackups(d.backups || []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveCompany() {
    if (!company) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_COMPANY",
        name: company.name,
        tagline: company.tagline || "",
        gstNumber: company.gstNumber || "",
        phone: company.phone || "",
        address: company.address || "",
        enableShowroom: company.enableShowroom,
        enableManufacturing: company.enableManufacturing,
        aiEnabled: company.aiEnabled,
        varianceTolerancePct: Number(company.varianceTolerancePct),
        defaultGstPct: Number(company.defaultGstPct),
      }),
    });
    if (res.ok) {
      setMsg("Saved company branding & module settings.");
      await load();
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_USER", user: newUser }),
    });
    if (res.ok) {
      setNewUser({ name: "", email: "", password: "", role: "SALESPERSON", canUseShowroom: true, canUseManufacturing: false });
      setMsg("Added new user account.");
      await load();
    }
  }

  async function runBackupNow() {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RUN_BACKUP" }),
    });
    if (res.ok) {
      setMsg("Database backup saved locally in /backups.");
      await load();
    }
  }

  if (!company) return <div className="p-6 text-xs text-slate-500">Loading settings...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="h-5 w-5 text-[#4F46E5]" />
          Company Branding, Modules, Users &amp; Local Backups
        </h1>
        <p className="text-xs text-slate-500">
          Enable Showroom and Manufacturing modules independently or together. Configure users and local backups.
        </p>
        <Link href="/settings/license" className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-[#4F46E5] hover:underline">
          <KeyRound className="h-4 w-4" /> Manage license
        </Link>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Company Profile &amp; Module Permissions</CardTitle>
            <CardDescription>Nexovio OrnaOS multi-module configuration</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <Input placeholder="Company Name" value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} />
            <Input placeholder="Tagline" value={company.tagline || ""} onChange={(e) => setCompany({ ...company, tagline: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="GSTIN" value={company.gstNumber || ""} onChange={(e) => setCompany({ ...company, gstNumber: e.target.value })} />
              <Input placeholder="Phone" value={company.phone || ""} onChange={(e) => setCompany({ ...company, phone: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-600">Metal Variance Tolerance (%)</label>
                <Input type="number" step="0.1" value={company.varianceTolerancePct} onChange={(e) => setCompany({ ...company, varianceTolerancePct: e.target.value })} />
              </div>
              <div>
                <label className="text-slate-600">Default GST (%)</label>
                <Input type="number" step="0.1" value={company.defaultGstPct} onChange={(e) => setCompany({ ...company, defaultGstPct: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">Showroom Management Module</span>
                <Switch checked={company.enableShowroom} onCheckedChange={(v) => setCompany({ ...company, enableShowroom: v })} />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium">Manufacturing Management Module</span>
                <Switch checked={company.enableManufacturing} onCheckedChange={(v) => setCompany({ ...company, enableManufacturing: v })} />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium">Local AI Assistant &amp; Tagging</span>
                <Switch checked={company.aiEnabled} onCheckedChange={(v) => setCompany({ ...company, aiEnabled: v })} />
              </div>
            </div>

            <Button onClick={saveCompany}>Save Company Settings</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5"><Database className="h-4 w-4 text-[#4F46E5]" /> Local Database Backups</CardTitle>
            <CardDescription>Creates local pg_dump / snapshot files in /backups</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <Button onClick={runBackupNow}>Create Backup Now</Button>
            <div className="space-y-2">
              {backups.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-mono font-semibold">{b.fileName}</p>
                    <p className="text-slate-500">{new Date(b.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                  <Badge variant="success">{b.status}</Badge>
                </div>
              ))}
              {backups.length === 0 && <p className="text-slate-400">No backups created yet.</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5"><Users className="h-4 w-4 text-[#4F46E5]" /> Users &amp; Role Permissions</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <form onSubmit={createUser} className="space-y-2 rounded-lg border border-slate-200 p-3">
            <p className="font-semibold">Add User</p>
            <Input placeholder="Name *" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
            <Input placeholder="Email *" type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
            <Input placeholder="Password (min 6)" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
            <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
              <option value="MANAGER">Manager</option>
              <option value="SALESPERSON">Salesperson</option>
              <option value="KARIGAR">Karigar / Workshop</option>
              <option value="ACCOUNTANT">Accountant</option>
            </select>
            <Button type="submit" className="w-full">Create User</Button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#4F46E5]" /> {u.name}
                  </p>
                  <p className="text-slate-500">{u.email}</p>
                </div>
                <Badge>{u.role}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
