"use client";

import { useMemo, useState } from "react";
import { KeyRound, Plus, Pencil, Trash2, ShieldCheck, Crown } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { expandPermissions, resolvePermissions, type BuiltInRole, type PermissionModule } from "@/lib/permissions";

export interface AccessUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  customRoleId: string | null;
  grantedPermissions: string[];
  deniedPermissions: string[];
}

export interface AccessRoleRow {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  userCount: number;
}

interface Props {
  users: AccessUser[];
  roles: AccessRoleRow[];
  catalog: PermissionModule[];
  templates: Record<string, string[]>;
  post: (body: Record<string, unknown>, okMessage: string) => Promise<boolean>;
}

const BASE_ROLES: Array<{ value: Exclude<BuiltInRole, "OWNER">; label: string }> = [
  { value: "MANAGER", label: "Manager" },
  { value: "SALESPERSON", label: "Salesperson" },
  { value: "KARIGAR", label: "Karigar / Workshop" },
  { value: "ACCOUNTANT", label: "Accountant" },
];

function keysOfModule(m: PermissionModule): string[] {
  return m.resources.flatMap((r) => r.actions.map((a) => `${m.key}.${r.key}.${a.key}`));
}

/**
 * Permission grid shared by the role editor and the per-user override editor.
 * `isOn` is the state to display, `onToggle` is called with the key and the desired new state.
 * `marker` optionally labels a key (for example "override") next to its checkbox.
 */
function PermissionGrid({
  catalog,
  isOn,
  onToggle,
  onSetMany,
  marker,
}: {
  catalog: PermissionModule[];
  isOn: (key: string) => boolean;
  onToggle: (key: string, on: boolean) => void;
  onSetMany: (keys: string[], on: boolean) => void;
  marker?: (key: string) => "granted" | "denied" | null;
}) {
  return (
    <div className="space-y-3">
      {catalog.map((m) => {
        const keys = keysOfModule(m);
        const onCount = keys.filter(isOn).length;
        return (
          <div key={m.key} className="rounded-xl border border-slate-200">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 rounded-t-xl">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  {m.label} <span className="font-normal text-slate-500">({onCount}/{keys.length})</span>
                </p>
                <p className="text-[11px] text-slate-500">{m.description}</p>
              </div>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => onSetMany(keys, true)}>All</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => onSetMany(keys, false)}>None</Button>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {m.resources.map((r) => (
                <div key={r.key} className="flex flex-col gap-1.5 px-3 py-2 md:flex-row md:items-center md:justify-between">
                  <p className="text-xs font-medium text-slate-800 md:w-56">{r.label}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {r.actions.map((a) => {
                      const key = `${m.key}.${r.key}.${a.key}`;
                      const flag = marker?.(key) ?? null;
                      return (
                        <label key={key} className="flex items-center gap-1.5 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={isOn(key)}
                            onChange={(e) => onToggle(key, e.target.checked)}
                          />
                          {a.label}
                          {flag === "granted" && <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-700">extra</span>}
                          {flag === "denied" && <span className="rounded bg-rose-100 px-1 text-[10px] text-rose-700">blocked</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AccessControlPanel({ users, roles, catalog, templates, post }: Props) {
  const roleById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);
  const owners = users.filter((u) => u.role === "OWNER");
  const staff = users.filter((u) => u.role !== "OWNER");

  // ---- role editor ----
  const [roleDraft, setRoleDraft] = useState<{
    id?: string;
    name: string;
    description: string;
    permissions: Set<string>;
  } | null>(null);

  function openNewRole() {
    setRoleDraft({ name: "", description: "", permissions: new Set() });
  }
  function openEditRole(r: AccessRoleRow) {
    setRoleDraft({ id: r.id, name: r.name, description: r.description ?? "", permissions: new Set(expandPermissions(r.permissions)) });
  }
  function startFromTemplate(templateKey: string) {
    if (!roleDraft) return;
    setRoleDraft({ ...roleDraft, permissions: new Set(expandPermissions(templates[templateKey] ?? [])) });
  }
  async function saveRole() {
    if (!roleDraft) return;
    const ok = await post(
      {
        action: roleDraft.id ? "UPDATE_ROLE" : "CREATE_ROLE",
        ...(roleDraft.id ? { roleId: roleDraft.id } : {}),
        roleData: {
          name: roleDraft.name,
          description: roleDraft.description || undefined,
          permissions: [...roleDraft.permissions].sort(),
        },
      },
      roleDraft.id ? `Updated role ${roleDraft.name}.` : `Created role ${roleDraft.name}.`,
    );
    if (ok) setRoleDraft(null);
  }
  async function deleteRole(r: AccessRoleRow) {
    if (!window.confirm(`Delete role "${r.name}"? This cannot be undone.`)) return;
    await post({ action: "DELETE_ROLE", roleId: r.id }, `Deleted role ${r.name}.`);
  }

  // ---- per-user editor ----
  const [userDraft, setUserDraft] = useState<{
    user: AccessUser;
    role: Exclude<BuiltInRole, "OWNER">;
    customRoleId: string;
    granted: Set<string>;
    denied: Set<string>;
  } | null>(null);

  function openUser(u: AccessUser) {
    setUserDraft({
      user: u,
      role: (u.role === "OWNER" ? "SALESPERSON" : u.role) as Exclude<BuiltInRole, "OWNER">,
      customRoleId: u.customRoleId ?? "",
      granted: new Set(u.grantedPermissions),
      denied: new Set(u.deniedPermissions),
    });
  }

  const userBase = useMemo(() => {
    if (!userDraft) return new Set<string>();
    const custom = userDraft.customRoleId ? roleById.get(userDraft.customRoleId) : undefined;
    return new Set(expandPermissions(custom ? custom.permissions : templates[userDraft.role] ?? []));
  }, [userDraft, roleById, templates]);

  function userEffective(key: string): boolean {
    if (!userDraft) return false;
    if (userDraft.denied.has(key)) return false;
    return userBase.has(key) || userDraft.granted.has(key);
  }
  function setUserKeys(keys: string[], on: boolean) {
    setUserDraft((d) => {
      if (!d) return d;
      const granted = new Set(d.granted);
      const denied = new Set(d.denied);
      for (const key of keys) {
        granted.delete(key);
        denied.delete(key);
        const base = userBase.has(key);
        if (on && !base) granted.add(key);
        if (!on && base) denied.add(key);
      }
      return { ...d, granted, denied };
    });
  }
  async function saveUser() {
    if (!userDraft) return;
    // Drop overrides that the chosen role already covers, so the stored list stays minimal.
    const granted = [...userDraft.granted].filter((k) => !userBase.has(k)).sort();
    const denied = [...userDraft.denied].filter((k) => userBase.has(k)).sort();
    const ok = await post(
      {
        action: "SET_USER_ACCESS",
        userId: userDraft.user.id,
        userAccess: {
          role: userDraft.role,
          customRoleId: userDraft.customRoleId || null,
          grantedPermissions: granted,
          deniedPermissions: denied,
        },
      },
      `Updated access for ${userDraft.user.email}.`,
    );
    if (ok) setUserDraft(null);
  }

  function summarize(u: AccessUser): string {
    const custom = u.customRoleId ? roleById.get(u.customRoleId) : undefined;
    const perms = resolvePermissions({
      role: u.role as BuiltInRole,
      customRolePermissions: custom?.permissions ?? null,
      grantedPermissions: u.grantedPermissions,
      deniedPermissions: u.deniedPermissions,
    });
    return `${perms.keys.size} permission(s)`;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-[#C9A35C]" /> Owner (Super Admin)
          </CardTitle>
          <CardDescription>
            Owners always have full access to Showroom, Sales, Workshop, Accounts, AI tools and Settings. Owner access cannot be restricted by roles or overrides.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-xs">
          {owners.map((o) => (
            <Badge key={o.id} variant="gold">{o.name} · {o.email}</Badge>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#4F46E5]" /> Roles
              </CardTitle>
              <CardDescription>
                Create roles such as &quot;Counter staff&quot; or &quot;Senior karigar&quot; and choose exactly what each can do in Showroom, Sales and Workshop.
              </CardDescription>
            </div>
            <Button size="sm" onClick={openNewRole}>
              <Plus className="h-3.5 w-3.5" /> New role
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {roles.length === 0 && (
            <p className="text-slate-500">No custom roles yet. Built-in roles (Manager, Salesperson, Karigar, Accountant) are used until you create one.</p>
          )}
          {roles.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
              <div>
                <p className="font-semibold text-slate-900">{r.name}</p>
                {r.description && <p className="text-slate-500">{r.description}</p>}
                <p className="pt-0.5 text-slate-500">{expandPermissions(r.permissions).length} permission(s) · {r.userCount} user(s)</p>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openEditRole(r)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => void deleteRole(r)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4F46E5]" /> Who can do what
          </CardTitle>
          <CardDescription>
            Pick a role for each employee or karigar, then fine-tune with extra or blocked permissions. Changes apply on their next click, no re-login needed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {staff.length === 0 && <p className="text-slate-500">No employees yet. Add them in the Users tab.</p>}
          {staff.map((u) => {
            const custom = u.customRoleId ? roleById.get(u.customRoleId) : undefined;
            const overrides = u.grantedPermissions.length + u.deniedPermissions.length;
            return (
              <div key={u.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    {u.name} {!u.isActive && <Badge variant="destructive">Disabled</Badge>}
                  </p>
                  <p className="text-slate-500">{u.email}</p>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    <Badge>{custom ? custom.name : BASE_ROLES.find((b) => b.value === u.role)?.label ?? u.role}</Badge>
                    {overrides > 0 && <Badge variant="secondary">{overrides} override(s)</Badge>}
                    <Badge variant="success">{summarize(u)}</Badge>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => openUser(u)}>
                  <Pencil className="h-3.5 w-3.5" /> Manage access
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Role editor */}
      <Dialog open={Boolean(roleDraft)} onOpenChange={(o) => { if (!o) setRoleDraft(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{roleDraft?.id ? "Edit role" : "New role"}</DialogTitle>
            <DialogDescription>Tick what people with this role are allowed to do.</DialogDescription>
          </DialogHeader>
          {roleDraft && (
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-slate-600">Role name</label>
                  <Input value={roleDraft.name} onChange={(e) => setRoleDraft({ ...roleDraft, name: e.target.value })} placeholder="e.g. Counter staff" />
                </div>
                <div>
                  <label className="text-slate-600">Description (optional)</label>
                  <Input value={roleDraft.description} onChange={(e) => setRoleDraft({ ...roleDraft, description: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-600">Start from</span>
                <select
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2"
                  defaultValue=""
                  onChange={(e) => { if (e.target.value) startFromTemplate(e.target.value); e.target.value = ""; }}
                >
                  <option value="">Choose a template…</option>
                  {BASE_ROLES.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
              </div>
              <PermissionGrid
                catalog={catalog}
                isOn={(k) => roleDraft.permissions.has(k)}
                onToggle={(k, on) => {
                  const next = new Set(roleDraft.permissions);
                  if (on) next.add(k); else next.delete(k);
                  setRoleDraft({ ...roleDraft, permissions: next });
                }}
                onSetMany={(keys, on) => {
                  const next = new Set(roleDraft.permissions);
                  for (const k of keys) { if (on) next.add(k); else next.delete(k); }
                  setRoleDraft({ ...roleDraft, permissions: next });
                }}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRoleDraft(null)}>Cancel</Button>
                <Button type="button" onClick={() => void saveRole()} disabled={roleDraft.name.trim().length < 2}>Save role</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Per-user editor */}
      <Dialog open={Boolean(userDraft)} onOpenChange={(o) => { if (!o) setUserDraft(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage access</DialogTitle>
            <DialogDescription>{userDraft?.user.name} · {userDraft?.user.email}</DialogDescription>
          </DialogHeader>
          {userDraft && (
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-slate-600">Base role</label>
                  <select
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    value={userDraft.role}
                    onChange={(e) => setUserDraft({ ...userDraft, role: e.target.value as Exclude<BuiltInRole, "OWNER"> })}
                  >
                    {BASE_ROLES.map((b) => (
                      <option key={b.value} value={b.value}>{b.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-600">Custom role (replaces the base role&apos;s permissions)</label>
                  <select
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    value={userDraft.customRoleId}
                    onChange={(e) => setUserDraft({ ...userDraft, customRoleId: e.target.value })}
                  >
                    <option value="">None (use base role)</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-slate-500">
                Checkboxes show what this person can actually do. Ticking something the role does not include adds an extra permission; unticking something it does include blocks it. Blocks always win.
              </p>
              <PermissionGrid
                catalog={catalog}
                isOn={userEffective}
                onToggle={(k, on) => setUserKeys([k], on)}
                onSetMany={setUserKeys}
                marker={(k) => (userDraft.denied.has(k) && userBase.has(k) ? "denied" : userDraft.granted.has(k) && !userBase.has(k) ? "granted" : null)}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setUserDraft(null)}>Cancel</Button>
                <Button type="button" onClick={() => void saveUser()}>Save access</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
