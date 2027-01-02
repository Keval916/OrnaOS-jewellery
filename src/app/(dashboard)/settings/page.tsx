"use client";

import { useEffect, useState } from "react";
import { Settings, Database, Users, ShieldCheck, KeyRound, History, Pencil, Lock, AlertTriangle, Download } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ALL_APP_TABS, filterAppTabs, NO_APP_TABS } from "@/lib/permissions/tabs";

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: string;
  canUseShowroom: boolean;
  canUseManufacturing: boolean;
  canUseCadDesign: boolean;
  allowedTabs?: string[];
  canApproveSensitive: boolean;
  isActive: boolean;
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
  user: { name: string; email: string } | null;
}

interface BackupAccessRequest {
  id: string;
  reason: string;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  consumedAt: string | null;
  createdAt: string;
}

function formatBytes(raw: string): string {
  const n = Number(raw || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SettingsPage() {
  const [company, setCompany] = useState<{
    name: string;
    tagline: string;
    gstNumber: string;
    phone: string;
    address: string;
    logoPath?: string | null;
    pdfTemplate?: string;
    enableShowroom: boolean;
    enableManufacturing: boolean;
    aiEnabled: boolean;
    varianceTolerancePct: string;
    defaultGstPct: string;
  } | null>(null);
  const [actor, setActor] = useState<{
    id: string;
    role: string;
    canUseShowroom: boolean;
    canUseManufacturing: boolean;
    canUseCadDesign: boolean;
    allowedTabs?: string[];
  }>({ id: "", role: "OWNER", canUseShowroom: true, canUseManufacturing: true, canUseCadDesign: true, allowedTabs: [] });
  const isSuperadmin = actor.role === "SUPERADMIN";
  const actorTabs = actor.allowedTabs ?? [];
  const actorHasMfgTabs = actorTabs.length === 0 || actorTabs.some((t) => t.startsWith("/manufacturing") && t !== "/manufacturing/designs");
  const actorHasCadTab = actorTabs.length === 0 || actorTabs.includes("/manufacturing/designs");
  const canGrantShowroom = isSuperadmin || Boolean(company?.enableShowroom && actor.canUseShowroom);
  const canGrantManufacturing = isSuperadmin || Boolean(company?.enableManufacturing && actor.canUseManufacturing && actorHasMfgTabs);
  const canGrantCad = isSuperadmin || Boolean(company?.enableManufacturing && actor.canUseManufacturing && actor.canUseCadDesign && actorHasCadTab);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [backups, setBackups] = useState<Array<{ id: string; fileName: string; sizeBytes: string; status: string; createdAt: string; downloadable?: boolean }>>([]);
  const [backupAccessRequests, setBackupAccessRequests] = useState<BackupAccessRequest[]>([]);
  const [requestBackupOpen, setRequestBackupOpen] = useState(false);
  const [backupReason, setBackupReason] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [msg, setMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [loadErr, setLoadErr] = useState("");

  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "SALESPERSON",
    canUseShowroom: true,
    canUseManufacturing: false,
    canUseCadDesign: false,
    canApproveSensitive: false,
  });

  const [editUser, setEditUser] = useState<ManagedUser | null>(null);
  const availableEditTabs = editUser
    ? filterAppTabs(ALL_APP_TABS, {
        enableShowroom: isSuperadmin || company?.enableShowroom === true,
        enableManufacturing: isSuperadmin || company?.enableManufacturing === true,
        aiEnabled: isSuperadmin || company?.aiEnabled === true,
        canUseShowroom: isSuperadmin || editUser.canUseShowroom,
        canUseManufacturing: isSuperadmin || editUser.canUseManufacturing,
        canUseCadDesign: isSuperadmin || editUser.canUseCadDesign,
      })
    : [];
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [otpState, setOtpState] = useState({
    currentPassword: "",
    otp: "",
    newPassword: "",
    sent: false,
    previewCode: "",
    status: "",
    error: "",
    busy: false,
  });

  async function load() {
    setLoadErr("");
    try {
      const res = await fetch("/api/settings");
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.company) {
        if (d.actor) setActor(d.actor);
      setCompany(d.company);
        setUsers(d.users || []);
        setBackups(d.backups || []);
        setBackupAccessRequests(d.backupAccessRequests || []);
        setAuditLogs(d.auditLogs || []);
      } else {
        setLoadErr(typeof d.error === "string" ? d.error : `Failed to load settings (HTTP ${res.status}).`);
      }
    } catch {
      setLoadErr("Unable to reach /api/settings. Make sure the server is running.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function postJson(body: Record<string, unknown>, okMessage: string) {
    setMsg("");
    setErrMsg("");
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrMsg(typeof data.error === "string" ? data.error : `Action failed (HTTP ${res.status}). Please try again.`);
      return false;
    }
    setMsg(okMessage);
    await load();
    return true;
  }

  async function saveCompany() {
    if (!company) return;
    await postJson(
      {
        action: "UPDATE_COMPANY",
        name: company.name,
        tagline: company.tagline || "",
        gstNumber: company.gstNumber || "",
        phone: company.phone || "",
        address: company.address || "",
        ...(actor.role === "OWNER"
          ? { logoPath: company.logoPath ?? null, pdfTemplate: company.pdfTemplate || "ROYAL_GOLD" }
          : {}),
        ...(isSuperadmin
          ? {
              enableShowroom: company.enableShowroom,
              enableManufacturing: company.enableManufacturing,
              aiEnabled: company.aiEnabled,
            }
          : {}),
        varianceTolerancePct: Number(company.varianceTolerancePct),
        defaultGstPct: Number(company.defaultGstPct),
      },
      "Saved company profile and module settings."
    );
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    const ok = await postJson(
      { action: "CREATE_USER", user: newUser },
      `Created user account ${newUser.email}.`
    );
    if (ok) {
      setNewUser({
        name: "",
        email: "",
        password: "",
        role: "SALESPERSON",
        canUseShowroom: true,
        canUseManufacturing: false,
        canUseCadDesign: false,
        canApproveSensitive: false,
      });
    }
  }

  async function saveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    const ok = await postJson(
      {
        action: "UPDATE_USER",
        userId: editUser.id,
        userPatch: {
          name: editUser.name,
          role: editUser.role,
          canUseShowroom: editUser.canUseShowroom,
          canUseManufacturing: editUser.canUseManufacturing,
          canUseCadDesign: editUser.canUseCadDesign,
          ...(editUser.role !== "OWNER" && editUser.role !== "SUPERADMIN" ? { allowedTabs: editUser.allowedTabs ?? [] } : {}),
          canApproveSensitive: editUser.canApproveSensitive,
          isActive: editUser.isActive,
        },
      },
      `Updated permissions for ${editUser.email}.`
    );
    if (ok) setEditUser(null);
  }

  async function submitResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    const ok = await postJson(
      { action: "RESET_PASSWORD", userId: resetTarget.id, newPassword: resetPassword },
      `Password reset successfully for ${resetTarget.email}.`
    );
    if (ok) {
      setResetTarget(null);
      setResetPassword("");
    }
  }

  async function runBackupNow() {
    await postJson({ action: "RUN_BACKUP" }, "Company-only backup created. Use Download to save the archive.");
  }

  async function requestBackupAccess(e: React.FormEvent) {
    e.preventDefault();
    setBackupBusy(true);
    try {
      const ok = await postJson({ action: "REQUEST_BACKUP_ACCESS", reason: backupReason }, "Backup access request sent to Platform Superadmin.");
      if (ok) {
        setBackupReason("");
        setRequestBackupOpen(false);
      }
    } finally {
      setBackupBusy(false);
    }
  }

  async function downloadBackup(backup: (typeof backups)[number]) {
    setErrMsg("");
    try {
      const res = await fetch(`/api/settings/backups/${encodeURIComponent(backup.id)}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setErrMsg(typeof data.error === "string" ? data.error : `Could not download backup (HTTP ${res.status}).`);
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = backup.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErrMsg("Unable to download the backup. Check your connection and try again.");
    }
  }

  if (loadErr) {
    return (
      <div className="p-6 max-w-lg space-y-3">
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{loadErr}</span>
        </div>
        <Button size="sm" onClick={() => void load()}>Retry Loading Settings</Button>
      </div>
    );
  }
  if (!company) return <div className="p-6 text-xs text-slate-500">Loading Owner Control Center...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#4F46E5]" />
            Owner Control Center
          </h1>
          <p className="text-xs text-slate-500">
            Manage company profile, modules, users &amp; password resets, offline licensing, local backups, and audit history.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/settings/license">
            <KeyRound className="h-3.5 w-3.5 text-[#C9A35C]" /> Manage License
          </Link>
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>
      )}
      {errMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users &amp; Passwords ({users.length})</TabsTrigger>
          <TabsTrigger value="matrix">{isSuperadmin ? "Superadmin Access Matrix" : "Module Access Matrix"}</TabsTrigger>
          <TabsTrigger value="company">{isSuperadmin ? "Company & Modules" : "Company Profile"}</TabsTrigger>
          <TabsTrigger value="backups">Backups ({backups.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit Log ({auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="matrix">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
                {isSuperadmin ? "Superadmin Module Access Matrix" : "Module Access Matrix"}
              </CardTitle>
              <CardDescription>
                View and manage each account’s assigned modules. Company-level module access also applies to every account in this company.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 pr-4">Staff Member</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 text-center">Showroom &amp; Sales Module</th>
                    <th className="py-2.5 text-center">Workshop Module</th>
                    <th className="py-2.5 text-center">3D CAD Access</th>
                    <th className="py-2.5 text-center">Approve Sensitive / Auto-Fix</th>
                    <th className="py-2.5 text-center">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isOwner = u.role === "OWNER";
                    const isPlatformSuperadmin = u.role === "SUPERADMIN";
                    const showroomGranted = isPlatformSuperadmin || Boolean(company.enableShowroom && u.canUseShowroom);
                    const workshopGranted = isPlatformSuperadmin || Boolean(company.enableManufacturing && u.canUseManufacturing);
                    const cadGranted = isPlatformSuperadmin || Boolean(company.enableManufacturing && u.canUseManufacturing && u.canUseCadDesign);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900">{u.name}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={isOwner ? "gold" : "secondary"}>
                            {u.role}
                          </Badge>
                        </td>
                        <td className="py-3 text-center">
                          <Switch
                            checked={showroomGranted}
                            disabled={isOwner || isPlatformSuperadmin || !company.enableShowroom}
                            onCheckedChange={(v) =>
                              void postJson(
                                { action: "UPDATE_USER", userId: u.id, userPatch: { canUseShowroom: v } },
                                `${v ? "Granted" : "Revoked"} Showroom/Sales access for ${u.name}.`
                              )
                            }
                          />
                        </td>
                        <td className="py-3 text-center">
                          <Switch
                            checked={workshopGranted}
                            disabled={isOwner || isPlatformSuperadmin || !company.enableManufacturing}
                            onCheckedChange={(v) =>
                              void postJson(
                                { action: "UPDATE_USER", userId: u.id, userPatch: { canUseManufacturing: v } },
                                `${v ? "Granted" : "Revoked"} Workshop access for ${u.name}.`
                              )
                            }
                          />
                        </td>
                        <td className="py-3 text-center">
                          <Switch
                            checked={cadGranted}
                            disabled={isOwner || isPlatformSuperadmin || !company.enableManufacturing || !u.canUseManufacturing}
                            onCheckedChange={(v) =>
                              void postJson(
                                { action: "UPDATE_USER", userId: u.id, userPatch: { canUseCadDesign: v } },
                                `${v ? "Granted" : "Revoked"} 3D CAD Design access for ${u.name}.`
                              )
                            }
                          />
                        </td>
                        <td className="py-3 text-center">
                          <Switch
                            checked={isPlatformSuperadmin || u.canApproveSensitive}
                            disabled={isOwner || isPlatformSuperadmin}
                            onCheckedChange={(v) =>
                              void postJson(
                                { action: "UPDATE_USER", userId: u.id, userPatch: { canApproveSensitive: v } },
                                `${v ? "Granted" : "Revoked"} Sensitive Approval rights for ${u.name}.`
                              )
                            }
                          />
                        </td>
                        <td className="py-3 text-center">
                          <Switch
                            checked={u.isActive}
                            disabled={isOwner || isPlatformSuperadmin}
                            onCheckedChange={(v) =>
                              void postJson(
                                { action: "UPDATE_USER", userId: u.id, userPatch: { isActive: v } },
                                `${v ? "Activated" : "Deactivated"} account for ${u.name}.`
                              )
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mt-4 rounded-lg border border-indigo-200/70 bg-indigo-50/40 p-3 text-[11px] text-slate-700">
                <b>Note:</b> Showroom &amp; Sales access grants POS billing, catalogue, customers/suppliers, exchanges &amp; reports.
                Workshop &amp; 3D CAD access grants manufacturing orders, job cards, karigar metal ledger, raw materials, wastage recovery &amp; 3D CAD studio.
                All changes take effect immediately and are recorded in the Audit Log.
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Users className="h-4 w-4 text-[#4F46E5]" /> Users, Permissions &amp; Password Reset</CardTitle>
              <CardDescription>Passwords are stored as salted bcrypt (cost 12) hashes. Owners can reset any user password securely without plaintext storage.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <form onSubmit={createUser} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                <p className="font-semibold text-slate-900">Add New Staff Account</p>
                <Input placeholder="Full Name *" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
                <Input placeholder="Email *" type="email" autoComplete="off" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
                <Input placeholder="Password (min 8 chars) *" type="password" autoComplete="new-password" minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
                <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                  {isSuperadmin && <option value="OWNER">Owner (Customer Admin)</option>}
                  <option value="MANAGER">Manager</option>
                  {canGrantManufacturing && <option value="SUPERVISOR">Supervisor (Workshop)</option>}
                  {canGrantShowroom && <option value="SALESPERSON">Salesperson</option>}
                  {canGrantManufacturing && <option value="KARIGAR">Karigar / Workshop</option>}
                  <option value="ACCOUNTANT">Accountant</option>
                </select>
                <div className="space-y-1.5 pt-1">
                  {canGrantShowroom && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={newUser.canUseShowroom} onChange={(e) => setNewUser({ ...newUser, canUseShowroom: e.target.checked })} />
                      Showroom Access
                    </label>
                  )}
                  {canGrantManufacturing && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={newUser.canUseManufacturing} onChange={(e) => setNewUser({ ...newUser, canUseManufacturing: e.target.checked })} />
                      Manufacturing / Workshop Access
                    </label>
                  )}
                  {canGrantCad && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={newUser.canUseCadDesign} onChange={(e) => setNewUser({ ...newUser, canUseCadDesign: e.target.checked })} />
                      3D CAD Design Access
                    </label>
                  )}
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={newUser.canApproveSensitive} onChange={(e) => setNewUser({ ...newUser, canApproveSensitive: e.target.checked })} />
                    Approve Sensitive Actions
                  </label>
                </div>
                <Button type="submit" className="w-full">Create User</Button>
              </form>

              <div className="lg:col-span-2 space-y-2.5">
                {users.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                    {(() => {
                      const isPlatformSuperadmin = u.role === "SUPERADMIN";
                      const ownerTabs = u.role === "OWNER" ? u.allowedTabs ?? [] : [];
                      const hasOwnerMenuRestriction = ownerTabs.length > 0;
                      const companyHasShowroom = isPlatformSuperadmin || (company?.enableShowroom ?? true);
                      const companyHasManufacturing = isPlatformSuperadmin || (company?.enableManufacturing ?? true);
                      const ownerHasShowroom = hasOwnerMenuRestriction
                        ? companyHasShowroom && u.canUseShowroom && ownerTabs.some((href) => href.startsWith("/showroom"))
                        : companyHasShowroom && u.canUseShowroom;
                      const ownerHasWorkshop = hasOwnerMenuRestriction
                        ? companyHasManufacturing && u.canUseManufacturing && ownerTabs.some((href) => href.startsWith("/manufacturing") && href !== "/manufacturing/designs")
                        : companyHasManufacturing && u.canUseManufacturing;
                      const ownerHasCad = hasOwnerMenuRestriction
                        ? companyHasManufacturing && u.canUseManufacturing && u.canUseCadDesign && ownerTabs.includes("/manufacturing/designs")
                        : companyHasManufacturing && u.canUseManufacturing && u.canUseCadDesign;
                      const ownerHasAi = isPlatformSuperadmin || (Boolean(company?.aiEnabled) && (!hasOwnerMenuRestriction || ownerTabs.includes("/ai-center") || ownerTabs.includes("/vision")));
                      return (
                        <>
                    <div className="space-y-0.5">
                      <p className="font-semibold flex items-center gap-1.5 text-slate-900">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#4F46E5]" /> {u.name}
                        {!u.isActive && <Badge variant="destructive">Disabled</Badge>}
                      </p>
                      <p className="text-slate-500">{u.email}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        <Badge variant={u.role === "SUPERADMIN" ? "gold" : "default"}>
                          {u.role === "SUPERADMIN" ? "SUPERADMIN (YOU)" : u.role}
                        </Badge>
                        {(isPlatformSuperadmin || ownerHasShowroom) && <Badge variant="gold">Showroom</Badge>}
                        {(isPlatformSuperadmin || ownerHasWorkshop) && <Badge variant="secondary">Workshop</Badge>}
                        {(isPlatformSuperadmin || ownerHasCad) && <Badge variant="secondary">3D CAD</Badge>}
                        {u.role === "OWNER" && ownerHasAi && <Badge variant="secondary">AI</Badge>}
                        {(isPlatformSuperadmin || (u.role !== "OWNER" && u.canApproveSensitive)) && <Badge variant="success">Approver</Badge>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {u.id !== actor.id && u.role !== "SUPERADMIN" && (isSuperadmin || (actor.role === "OWNER" && u.role !== "OWNER")) && (
                        <Button size="sm" variant="outline" onClick={() => setEditUser(u)}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => { setResetTarget(u); setResetPassword(""); }}>
                        <Lock className="h-3.5 w-3.5" /> Reset Password
                      </Button>
                      {u.id !== actor.id && u.role !== "SUPERADMIN" && (isSuperadmin || u.role !== "OWNER") && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => {
                            if (window.confirm(`Delete or deactivate ${u.name} (${u.email})?`)) {
                              void postJson({ action: "DELETE_USER", userId: u.id }, `Removed user ${u.email}.`);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                        </>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Company Profile &amp; Module Switches</CardTitle>
              <CardDescription>Nexovio OrnaOS modular configuration (license entitlements remain enforced server-side)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs max-w-2xl">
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
              {isSuperadmin && (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Showroom Management Module</span>
                    <Switch checked={company.enableShowroom} onCheckedChange={(v) => setCompany({ ...company, enableShowroom: v })} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Manufacturing &amp; 3D CAD Module</span>
                    <Switch checked={company.enableManufacturing} onCheckedChange={(v) => setCompany({ ...company, enableManufacturing: v })} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">AI Features (Assistant / Voice / Vision)</span>
                    <Switch checked={company.aiEnabled} onCheckedChange={(v) => setCompany({ ...company, aiEnabled: v })} />
                  </div>
                </div>
              )}
              {actor.role === "OWNER" ? (
              <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">PDF Invoice Design &amp; Company Logo</p>
                    <p className="text-[11px] text-slate-500">Your uploaded logo automatically appears on every generated GST PDF invoice.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {company.logoPath ? (
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={company.logoPath} alt="Company Logo" className="h-10 w-10 rounded border border-slate-200 bg-white object-contain p-0.5" />
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          onClick={() => setCompany({ ...company, logoPath: null })}
                        >
                          Remove
                        </Button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">No logo uploaded</span>
                    )}
                    <label className="cursor-pointer inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                      Upload Logo (PNG/JPG)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const img = new Image();
                            img.onload = () => {
                              const canvas = document.createElement("canvas");
                              const max = 280;
                              const scale = Math.min(1, max / Math.max(img.width, img.height));
                              canvas.width = Math.max(1, Math.round(img.width * scale));
                              canvas.height = Math.max(1, Math.round(img.height * scale));
                              const ctx = canvas.getContext("2d");
                              if (!ctx) return;
                              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                              setCompany({ ...company, logoPath: canvas.toDataURL("image/png") });
                            };
                            img.src = String(reader.result || "");
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate-700 mb-1.5">Choose PDF Invoice Template Style</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: "ROYAL_GOLD", name: "Royal Gold", desc: "Ivory & Champagne", swatch: "bg-[#FFFBF2] border-[#C9A35C] text-[#78350F]" },
                      { id: "MODERN_INDIGO", name: "Modern Indigo", desc: "Crisp Indigo Banner", swatch: "bg-[#4F46E5] border-[#4F46E5] text-white" },
                      { id: "BOUTIQUE_LUXE", name: "Boutique Luxe", desc: "Obsidian & Gold", swatch: "bg-[#0F172A] border-[#C9A35C] text-[#F5E1B8]" },
                      { id: "CLASSIC_MINIMAL", name: "Classic Minimal", desc: "Ink-Saving Clean", swatch: "bg-white border-slate-400 text-slate-900" },
                    ].map((tpl) => {
                      const active = (company.pdfTemplate || "ROYAL_GOLD") === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setCompany({ ...company, pdfTemplate: tpl.id })}
                          className={`rounded-lg border-2 p-2 text-left transition-all cursor-pointer ${
                            active ? "border-[#4F46E5] ring-2 ring-indigo-200 bg-white" : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className={`h-6 w-full rounded border mb-1.5 flex items-center px-1.5 text-[9px] font-bold ${tpl.swatch}`}>
                            {tpl.name}
                          </div>
                          <p className="text-[10px] font-semibold text-slate-800">{tpl.name}</p>
                          <p className="text-[9px] text-slate-500">{tpl.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex justify-end">
                    <Button size="sm" variant="outline" asChild>
                      <a href="/settings/pdf-designer">Open Full PDF Designer &amp; Live A4 Preview →</a>
                    </Button>
                  </div>
                </div>
              </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  <strong>PDF Invoice Design &amp; Company Logo:</strong> Locked — only the Company Owner can edit PDF branding and logo settings.
                </div>
              )}

              <Button onClick={saveCompany}>Save Company Settings</Button>
            </CardContent>
          </Card>

          {/* Active Sessions & "Sign Out All Devices" */}
          <Card className="mt-4 max-w-2xl border-indigo-200 bg-indigo-50/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <ShieldCheck className="h-4 w-4 text-[#4F46E5]" /> Active Sessions &amp; Sign Out All Devices
              </CardTitle>
              <CardDescription className="text-xs">
                Instantly revoke every login session across all phones, browsers, and desktop `.exe` apps for your account.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900">Your Account Session Protection</p>
                <p className="text-[11px] text-slate-500">Uses DB-verified `tokenVersion` — clicking below signs out every old device immediately.</p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={async () => {
                  if (!window.confirm("Sign out all active devices for your account? You will need to log in again.")) return;
                  const res = await fetch("/api/account/sessions", { method: "POST" });
                  if (res.ok) {
                    setMsg("Signed out all devices! Please sign in again.");
                    setTimeout(() => { window.location.href = "/login"; }, 1200);
                  }
                }}
              >
                Sign Out All Devices
              </Button>
            </CardContent>
          </Card>

          {/* Self-Service Private Password Change with 6-Digit OTP */}
          <Card className="mt-4 max-w-2xl border-emerald-200 bg-emerald-50/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <Lock className="h-4 w-4 text-emerald-700" /> My Account Security — Change Password (OTP Verified)
              </CardTitle>
              <CardDescription className="text-xs">
                Received an initial password from Platform Superadmin? Change it privately here with a 6-digit OTP so only <strong>you</strong> know your password.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {otpState.status && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                  {otpState.status}
                  {otpState.previewCode && (
                    <span className="ml-2 rounded bg-white border border-emerald-300 px-2 py-0.5 font-mono font-bold text-sm tracking-widest">
                      {otpState.previewCode}
                    </span>
                  )}
                </div>
              )}
              {otpState.error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">{otpState.error}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  type="password"
                  placeholder="Current Password *"
                  value={otpState.currentPassword}
                  onChange={(e) => setOtpState({ ...otpState, currentPassword: e.target.value })}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={otpState.busy || !otpState.currentPassword}
                  onClick={async () => {
                    setOtpState((s) => ({ ...s, busy: true, error: "", status: "", previewCode: "" }));
                    const res = await fetch("/api/account/password-otp", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "REQUEST_OTP", currentPassword: otpState.currentPassword }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (res.ok) {
                      setOtpState((s) => ({
                        ...s,
                        busy: false,
                        sent: true,
                        status: d.message || "OTP generated.",
                        previewCode: d.verificationCode || "",
                      }));
                    } else {
                      setOtpState((s) => ({ ...s, busy: false, error: d.error || "Could not send OTP." }));
                    }
                  }}
                >
                  Send 6-Digit OTP
                </Button>
              </div>
              {otpState.sent && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <Input
                    placeholder="6-Digit OTP *"
                    maxLength={6}
                    value={otpState.otp}
                    onChange={(e) => setOtpState({ ...otpState, otp: e.target.value.replace(/\D/g, "") })}
                    className="font-mono tracking-widest"
                  />
                  <Input
                    type="password"
                    placeholder="New Password (min 8) *"
                    minLength={8}
                    value={otpState.newPassword}
                    onChange={(e) => setOtpState({ ...otpState, newPassword: e.target.value })}
                  />
                  <Button
                    type="button"
                    disabled={otpState.busy || otpState.otp.length !== 6 || otpState.newPassword.length < 8}
                    onClick={async () => {
                      setOtpState((s) => ({ ...s, busy: true, error: "", status: "" }));
                      const res = await fetch("/api/account/password-otp", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "CONFIRM_CHANGE",
                          currentPassword: otpState.currentPassword,
                          otp: otpState.otp,
                          newPassword: otpState.newPassword,
                        }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (res.ok) {
                        setOtpState({
                          currentPassword: "",
                          otp: "",
                          newPassword: "",
                          sent: false,
                          previewCode: "",
                          status: d.message || "Password updated privately!",
                          error: "",
                          busy: false,
                        });
                      } else {
                        setOtpState((s) => ({ ...s, busy: false, error: d.error || "Could not update password." }));
                      }
                    }}
                  >
                    Confirm &amp; Change Password
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="backups">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Database className="h-4 w-4 text-[#4F46E5]" /> Company Database Backups</CardTitle>
              <CardDescription>Archives contain this company&apos;s records only. Password hashes and licence records are excluded; Owner downloads require Superadmin approval.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {isSuperadmin ? (
                <Button disabled={backupBusy} onClick={runBackupNow}>Create Company Backup</Button>
              ) : (() => {
                const pendingRequest = backupAccessRequests.find((request) => request.status === "PENDING");
                const approvedRequest = backupAccessRequests.find((request) => request.status === "APPROVED");
                if (approvedRequest) return <Button disabled={backupBusy} onClick={runBackupNow}>Create Approved Backup</Button>;
                if (pendingRequest) return <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800">
                  Backup request submitted on {new Date(pendingRequest.createdAt).toLocaleString("en-IN")}. Waiting for Platform Superadmin review.
                </div>;
                return <Button disabled={backupBusy} onClick={() => setRequestBackupOpen(true)}>Request Backup Access</Button>;
              })()}
              {!isSuperadmin && backupAccessRequests[0]?.status === "DENIED" && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
                  Latest request was denied{backupAccessRequests[0].reviewNote ? `: ${backupAccessRequests[0].reviewNote}` : "."} You can submit a new request with a reason.
                </div>
              )}
              <div className="space-y-2">
                {backups.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-mono font-semibold">{b.fileName}</p>
                      <p className="text-slate-500">
                        {new Date(b.createdAt).toLocaleString("en-IN")} • {formatBytes(b.sizeBytes)}
                      </p>
                      {!b.downloadable && <p className="mt-1 text-amber-700">{isSuperadmin ? "This legacy backup has no tenant-safe downloadable archive." : "Download is available only for a backup created after Superadmin approval."}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="success">{b.status}</Badge>
                      {b.downloadable && <Button size="sm" variant="outline" onClick={() => void downloadBackup(b)}><Download className="h-3.5 w-3.5" /> Download</Button>}
                    </div>
                  </div>
                ))}
                {backups.length === 0 && <p className="text-slate-400">No backups created yet.</p>}
              </div>
              {!isSuperadmin && backupAccessRequests.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="font-semibold text-slate-700">Latest access request: {backupAccessRequests[0].status}</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">{backupAccessRequests[0].reason}</p>
                  {backupAccessRequests[0].reviewNote && <p className="mt-1 text-slate-500">Superadmin note: {backupAccessRequests[0].reviewNote}</p>}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><History className="h-4 w-4 text-[#4F46E5]" /> Append-Only Security &amp; Activity Audit Log</CardTitle>
              <CardDescription>Latest 50 company events (secrets automatically redacted)</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">Time</th>
                      <th className="py-2">User</th>
                      <th className="py-2">Action</th>
                      <th className="py-2">Entity</th>
                      <th className="py-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 text-slate-500 whitespace-nowrap">{new Date(a.createdAt).toLocaleString("en-IN")}</td>
                        <td className="py-2 font-medium">{a.user?.name ?? "System"}</td>
                        <td className="py-2 font-mono text-[11px] text-[#4F46E5]">{a.action}</td>
                        <td className="py-2 text-slate-600">{a.entityType}</td>
                        <td className="py-2 text-slate-700">{a.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={requestBackupOpen} onOpenChange={setRequestBackupOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Request Company Backup Access</DialogTitle>
            <DialogDescription>Platform Superadmin approval is required before an archive can be created. The archive will contain only your company&apos;s records.</DialogDescription>
          </DialogHeader>
          <form onSubmit={requestBackupAccess} className="space-y-3">
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              Reason for the backup
              <textarea
                className="min-h-28 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                minLength={10}
                maxLength={1000}
                required
                value={backupReason}
                onChange={(event) => setBackupReason(event.target.value)}
                placeholder="Explain why you need a backup and how it will be used."
              />
              <span className="block text-[11px] font-normal text-slate-500">10 to 1000 characters ({backupReason.trim().length}/1000)</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRequestBackupOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={backupBusy || backupReason.trim().length < 10}>{backupBusy ? "Submitting..." : "Send Request"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={Boolean(editUser)} onOpenChange={() => setEditUser(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit User Permissions</DialogTitle>
            <DialogDescription>{editUser?.email}</DialogDescription>
          </DialogHeader>
          {editUser && (
            <form onSubmit={saveUserEdit} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600">Name</label>
                <Input value={editUser.name} onChange={(e) => setEditUser({ ...editUser, name: e.target.value })} required />
              </div>
              <div>
                <label className="text-slate-600">Role</label>
                <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={editUser.role} onChange={(e) => setEditUser({ ...editUser, role: e.target.value })}>
                  {(isSuperadmin || editUser.role === "OWNER") && <option value="OWNER">Owner (Customer Admin)</option>}
                  <option value="MANAGER">Manager</option>
                  {canGrantManufacturing && <option value="SUPERVISOR">Supervisor (Workshop)</option>}
                  {canGrantShowroom && <option value="SALESPERSON">Salesperson</option>}
                  {canGrantManufacturing && <option value="KARIGAR">Karigar / Workshop</option>}
                  <option value="ACCOUNTANT">Accountant</option>
                </select>
              </div>
              <div className="space-y-1.5">
                {canGrantShowroom && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={editUser.canUseShowroom} onChange={(e) => setEditUser({ ...editUser, canUseShowroom: e.target.checked })} />
                    Showroom Access
                  </label>
                )}
                {canGrantManufacturing && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={editUser.canUseManufacturing} onChange={(e) => setEditUser({ ...editUser, canUseManufacturing: e.target.checked })} />
                    Manufacturing / Workshop Access
                  </label>
                )}
                {canGrantCad && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={editUser.canUseCadDesign} onChange={(e) => setEditUser({ ...editUser, canUseCadDesign: e.target.checked })} />
                    3D CAD Design Access
                  </label>
                )}
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={editUser.canApproveSensitive} onChange={(e) => setEditUser({ ...editUser, canApproveSensitive: e.target.checked })} />
                  Approve Sensitive Actions
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={editUser.isActive} onChange={(e) => setEditUser({ ...editUser, isActive: e.target.checked })} />
                  Account Active
                </label>
              </div>

              {editUser.role !== "OWNER" && editUser.role !== "SUPERADMIN" && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-800">Sidebar menu access</p>
                      <p className="text-[11px] text-slate-500">Choose menus for this employee. The Owner cannot change their own menu access.</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditUser({ ...editUser, allowedTabs: [] })}>All menus</Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {availableEditTabs.map((tab) => {
                        const allowedTabs = editUser.allowedTabs ?? [];
                        const checked = !allowedTabs.includes(NO_APP_TABS) && (allowedTabs.length === 0 || allowedTabs.includes(tab.href));
                        return (
                          <label key={tab.href} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                const availableHrefs = availableEditTabs.map((item) => item.href);
                                const current = allowedTabs.length === 0
                                  ? availableHrefs
                                  : allowedTabs.filter((href) => availableHrefs.includes(href));
                                const next = event.target.checked
                                  ? [...new Set([...current, tab.href])]
                                  : current.filter((href) => href !== tab.href);
                                setEditUser({ ...editUser, allowedTabs: next.length > 0 ? next : [NO_APP_TABS] });
                              }}
                            />
                            <span className="truncate text-[11px]">{tab.label}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
                <Button type="submit">Save Permissions</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Reset Password Modal */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={() => setResetTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>Set a new strong password (min 8 chars) for <b>{resetTarget?.email}</b>.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitResetPassword} className="space-y-3 text-xs">
            <Input
              type="password"
              minLength={8}
              placeholder="New password (min 8 characters)"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
              <Button type="submit">Reset Password</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
