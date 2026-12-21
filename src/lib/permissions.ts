/**
 * OrnaOS permission catalogue and resolver.
 *
 * Model
 * - A permission key is `module.resource.action`, e.g. `sales.pos.create`.
 * - Modules: SHOWROOM, SALES, WORKSHOP plus shared areas (ACCOUNTS, RATES, AI).
 * - OWNER is the super admin: always has every permission and cannot be restricted.
 * - Everyone else gets: (custom role permissions, or the system template for their
 *   built-in role) + per-user grants - per-user denies. Deny always wins.
 * - Wildcards are accepted in role/override lists: `*`, `sales.*`, `sales.pos.*`.
 * - Owner-only areas (settings, access control, license, backups) are NOT in the
 *   catalogue on purpose: they can never be delegated through a role.
 */

export type BuiltInRole = "OWNER" | "MANAGER" | "SALESPERSON" | "KARIGAR" | "ACCOUNTANT";

export type PermissionModuleKey = "showroom" | "sales" | "workshop" | "accounts" | "rates" | "ai" | "hardware";

export interface PermissionResource {
  key: string;
  label: string;
  actions: { key: string; label: string }[];
}

export interface PermissionModule {
  key: PermissionModuleKey;
  label: string;
  description: string;
  resources: PermissionResource[];
}

const a = (key: string, label: string) => ({ key, label });

export const PERMISSION_CATALOG: readonly PermissionModule[] = [
  {
    key: "showroom",
    label: "Showroom",
    description: "Catalogue, stock, purchases, customers, suppliers, exchange and repairs",
    resources: [
      { key: "catalogue", label: "Jewellery catalogue & tags", actions: [a("view", "View"), a("create", "Add items"), a("edit", "Edit items"), a("delete", "Delete items"), a("print_labels", "Print labels")] },
      { key: "inventory", label: "Inventory & barcode tracking", actions: [a("view", "View stock"), a("adjust", "Adjust stock")] },
      { key: "purchases", label: "Purchases & bill scanning", actions: [a("view", "View"), a("create", "Create"), a("approve", "Approve")] },
      { key: "parties", label: "Customers & suppliers", actions: [a("view", "View"), a("create", "Create"), a("edit", "Edit"), a("delete", "Delete"), a("view_contact", "See contact details")] },
      { key: "exchange_repairs", label: "Old gold exchange & repairs", actions: [a("view", "View"), a("create", "Create"), a("edit", "Edit")] },
    ],
  },
  {
    key: "sales",
    label: "Sales",
    description: "POS billing, invoices, returns and sales reports",
    resources: [
      { key: "pos", label: "POS billing", actions: [a("view", "Open POS"), a("create", "Create bills"), a("discount", "Give discounts")] },
      { key: "invoices", label: "Invoices", actions: [a("view", "View"), a("print", "Print / PDF"), a("export", "Export"), a("void", "Void")] },
      { key: "returns", label: "Sales returns", actions: [a("view", "View"), a("create", "Create"), a("approve", "Approve")] },
      { key: "reports", label: "Sales reports", actions: [a("view", "View"), a("export", "Export")] },
    ],
  },
  {
    key: "workshop",
    label: "Workshop",
    description: "Production, job cards, karigars, metal custody, scrap, CAD and QC",
    resources: [
      { key: "orders", label: "Production orders & planning", actions: [a("view", "View"), a("create", "Create"), a("edit", "Edit"), a("approve", "Approve")] },
      { key: "job_cards", label: "Job cards & stages", actions: [a("view", "View"), a("create", "Create"), a("update_stage", "Complete stages")] },
      { key: "karigars", label: "Goldsmith / karigar management", actions: [a("view", "View"), a("create", "Create"), a("edit", "Edit"), a("view_ledger", "See metal ledger")] },
      { key: "materials", label: "Raw material vault", actions: [a("view", "View"), a("create", "Add"), a("edit", "Edit"), a("issue", "Issue to karigar")] },
      { key: "designs", label: "Designs & 3D CAD studio", actions: [a("view", "View"), a("create", "Create"), a("edit", "Edit")] },
      { key: "scrap", label: "Wastage & scrap recovery", actions: [a("view", "View"), a("record", "Record")] },
      { key: "dispatch", label: "Dispatch", actions: [a("view", "View"), a("create", "Create")] },
      { key: "gold_ledger", label: "Gold tracking & metal accounting", actions: [a("view", "View"), a("reconcile", "Reconcile")] },
      { key: "quality", label: "AI quality inspection", actions: [a("view", "View"), a("run", "Run inspections")] },
      { key: "reports", label: "Workshop reports", actions: [a("view", "View"), a("export", "Export")] },
    ],
  },
  {
    key: "accounts",
    label: "Accounts",
    description: "Financial ledger and statements",
    resources: [{ key: "ledger", label: "Financial ledger", actions: [a("view", "View"), a("export", "Export")] }],
  },
  {
    key: "rates",
    label: "Metal rates",
    description: "Gold and silver rate board",
    resources: [{ key: "board", label: "Rate board", actions: [a("view", "View"), a("update", "Update rates")] }],
  },
  {
    key: "hardware",
    label: "SmartWeigh hardware",
    description: "Weighing scales, live weight, automatic jewellery tagging, labels and purity tests",
    resources: [
      { key: "scale", label: "Scale readings", actions: [a("view", "See live weight"), a("capture", "Capture stable weight"), a("manual_weight", "Enter weight manually")] },
      { key: "tags", label: "Jewellery tagging", actions: [a("create", "Create tags"), a("print", "Print tags"), a("reprint", "Reprint tags (audited)"), a("void", "Void tags")] },
      { key: "overrides", label: "Weight corrections", actions: [a("request", "Request correction"), a("approve", "Approve correction")] },
      { key: "purity", label: "Purity test results", actions: [a("record", "Record test"), a("verify", "Verify test")] },
      { key: "devices", label: "Device setup", actions: [a("view", "View devices"), a("manage", "Add / edit devices"), a("calibrate", "Record calibration")] },
    ],
  },
  {
    key: "ai",
    label: "AI tools",
    description: "Assistant, voice, vision and automation",
    resources: [
      { key: "assistant", label: "AI assistant", actions: [a("use", "Use")] },
      { key: "voice", label: "Voice assistant", actions: [a("use", "Use")] },
      { key: "vision", label: "Vision & photo-to-design", actions: [a("use", "Use")] },
      { key: "automation", label: "Business autopilot", actions: [a("view", "View"), a("manage", "Manage rules")] },
    ],
  },
] as const;

export const ALL_PERMISSIONS: readonly string[] = PERMISSION_CATALOG.flatMap((m) =>
  m.resources.flatMap((r) => r.actions.map((ac) => `${m.key}.${r.key}.${ac.key}`)),
);

const ALL_PERMISSION_SET = new Set(ALL_PERMISSIONS);

/** Valid wildcard prefixes: `*`, `module.*`, `module.resource.*`. */
const VALID_WILDCARDS = new Set<string>([
  "*",
  ...PERMISSION_CATALOG.flatMap((m) => [`${m.key}.*`, ...m.resources.map((r) => `${m.key}.${r.key}.*`)]),
]);

export function isValidPermissionEntry(entry: string): boolean {
  return ALL_PERMISSION_SET.has(entry) || VALID_WILDCARDS.has(entry);
}

/** Drops unknown entries and duplicates. Never throws; callers decide whether to reject. */
export function sanitizePermissionList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<string>();
  for (const v of input) {
    if (typeof v === "string" && isValidPermissionEntry(v.trim())) out.add(v.trim());
  }
  return [...out].sort();
}

function matches(entry: string, key: string): boolean {
  if (entry === "*" || entry === key) return true;
  if (entry.endsWith(".*")) return key.startsWith(entry.slice(0, -1));
  return false;
}

/** Expand a list that may contain wildcards into concrete permission keys. */
export function expandPermissions(entries: readonly string[]): string[] {
  return ALL_PERMISSIONS.filter((key) => entries.some((e) => matches(e, key)));
}

/** Built-in role templates. Used when a user has no custom role assigned. */
export const SYSTEM_ROLE_TEMPLATES: Record<BuiltInRole, readonly string[]> = {
  OWNER: ["*"],
  MANAGER: ["*"],
  SALESPERSON: [
    "showroom.catalogue.view",
    "showroom.inventory.view",
    "showroom.parties.view",
    "showroom.parties.create",
    "showroom.parties.view_contact",
    "showroom.exchange_repairs.*",
    "sales.pos.*",
    "sales.invoices.view",
    "sales.invoices.print",
    "sales.returns.view",
    "sales.returns.create",
    "rates.board.view",
    "ai.assistant.use",
    "ai.voice.use",
    "hardware.scale.view",
    "hardware.scale.capture",
    "hardware.tags.create",
    "hardware.tags.print",
  ],
  KARIGAR: [
    "workshop.job_cards.view",
    "workshop.job_cards.update_stage",
    "workshop.designs.view",
    "rates.board.view",
  ],
  ACCOUNTANT: [
    "accounts.ledger.*",
    "showroom.purchases.view",
    "showroom.parties.view",
    "showroom.parties.view_contact",
    "sales.invoices.view",
    "sales.invoices.print",
    "sales.invoices.export",
    "sales.reports.*",
    "workshop.gold_ledger.view",
    "workshop.reports.*",
    "rates.board.view",
    "ai.assistant.use",
  ],
};

export interface PermissionInput {
  /** Built-in role from the User row. OWNER is always a super admin. */
  role: BuiltInRole;
  /** Permissions of the assigned custom role, if any. Replaces the built-in template. */
  customRolePermissions?: readonly string[] | null;
  grantedPermissions?: readonly string[] | null;
  deniedPermissions?: readonly string[] | null;
  /** Legacy hard switches kept for existing installs. false removes the whole area. */
  canUseShowroom?: boolean;
  canUseManufacturing?: boolean;
}

export interface ResolvedPermissions {
  isSuperAdmin: boolean;
  keys: ReadonlySet<string>;
}

export function resolvePermissions(input: PermissionInput): ResolvedPermissions {
  if (input.role === "OWNER") {
    return { isSuperAdmin: true, keys: new Set(ALL_PERMISSIONS) };
  }

  const base = input.customRolePermissions ?? SYSTEM_ROLE_TEMPLATES[input.role] ?? [];
  const allowed = new Set(expandPermissions([...base, ...(input.grantedPermissions ?? [])]));
  const denied = input.deniedPermissions ?? [];

  for (const key of [...allowed]) {
    if (denied.some((d) => matches(d, key))) allowed.delete(key);
    // Legacy per-user module switches still act as a hard off switch.
    else if (input.canUseShowroom === false && (key.startsWith("showroom.") || key.startsWith("sales."))) allowed.delete(key);
    else if (input.canUseManufacturing === false && key.startsWith("workshop.")) allowed.delete(key);
  }
  return { isSuperAdmin: false, keys: allowed };
}

export function can(perms: ResolvedPermissions | undefined | null, key: string): boolean {
  if (!perms) return false;
  return perms.isSuperAdmin || perms.keys.has(key);
}

export function canAny(perms: ResolvedPermissions | undefined | null, keys: readonly string[]): boolean {
  return keys.some((k) => can(perms, k));
}

/** True when the user holds at least one permission inside a module. Used for nav and layout gates. */
export function hasAnyInModule(perms: ResolvedPermissions | undefined | null, module: PermissionModuleKey): boolean {
  if (!perms) return false;
  if (perms.isSuperAdmin) return true;
  for (const k of perms.keys) if (k.startsWith(`${module}.`)) return true;
  return false;
}
