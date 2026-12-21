export type FeatureModuleScope = "SHOWROOM" | "WORKSHOP" | "SALES" | "AI" | "ADMIN" | "DESKTOP";

export interface OrnaFeatureItem {
  id: string;
  title: string;
  description: string;
  href: string;
  iconName:
    | "Box"
    | "ImagePlus"
    | "Factory"
    | "ShoppingBag"
    | "Scale"
    | "Hammer"
    | "QrCode"
    | "ClipboardList"
    | "Recycle"
    | "Mic"
    | "Sparkles"
    | "Camera"
    | "Users"
    | "BarChart3"
    | "ShieldCheck"
    | "Monitor"
    | "DatabaseBackup"
    | "Crown";
  module: FeatureModuleScope;
  modeLabel: "AI + Manual" | "Automated" | "Owner Control" | "Offline Ready";
  accent: string;
}

export const POWERFUL_FEATURES: OrnaFeatureItem[] = [
  {
    id: "ai-3d-cad",
    title: "AI-Powered 3D CAD Jewellery Design",
    description:
      "Parametric 3D jewellery mesh preview with ring, pendant, bangle & earring geometry controls, STL export, and workshop validation.",
    href: "/manufacturing/designs",
    iconName: "Box",
    module: "WORKSHOP",
    modeLabel: "AI + Manual",
    accent: "from-indigo-500 to-violet-600",
  },
  {
    id: "text-photo-to-jewellery",
    title: "Text & Photo-to-Jewellery Design",
    description:
      "Turn text briefs or uploaded jewellery photos into structured catalog records, tags, duplicate checks, and design concepts.",
    href: "/vision",
    iconName: "ImagePlus",
    module: "AI",
    modeLabel: "AI + Manual",
    accent: "from-fuchsia-500 to-purple-600",
  },
  {
    id: "manufacturing-production",
    title: "Manufacturing & Production Management",
    description:
      "End-to-end workshop operations from raw gold vault intake through stage transitions, Kanban tracking, and dispatch.",
    href: "/manufacturing",
    iconName: "Factory",
    module: "WORKSHOP",
    modeLabel: "AI + Manual",
    accent: "from-amber-500 to-orange-600",
  },
  {
    id: "showroom-pos-billing",
    title: "Showroom POS & Billing",
    description:
      "Fast keyboard and barcode POS billing with live metal rates, GST calculations, making charges, discounts, and printable PDF invoices.",
    href: "/showroom/pos",
    iconName: "ShoppingBag",
    module: "SALES",
    modeLabel: "AI + Manual",
    accent: "from-emerald-500 to-teal-600",
  },
  {
    id: "gold-tracking-metal-accounting",
    title: "Gold Tracking & Metal Accounting",
    description:
      "Append-only fine gold & silver ledger reconciling vault stock, karigar exposure, purity conversions, and automated variance checks.",
    href: "/manufacturing/intelligence",
    iconName: "Scale",
    module: "WORKSHOP",
    modeLabel: "Automated",
    accent: "from-yellow-500 to-amber-600",
  },
  {
    id: "goldsmith-karigar-management",
    title: "Goldsmith & Karigar Management",
    description:
      "Track karigar workloads, concurrent job caps, wastage allowances, issued/returned metal balances, and settlements.",
    href: "/manufacturing/karigars",
    iconName: "Hammer",
    module: "WORKSHOP",
    modeLabel: "AI + Manual",
    accent: "from-orange-500 to-red-500",
  },
  {
    id: "inventory-barcode-tracking",
    title: "Inventory & Barcode Tracking",
    description:
      "Manage showroom jewellery catalogue with gross/net/stone weights, HUID/purity details, Code128 & QR tag PDF generation.",
    href: "/showroom/catalogue",
    iconName: "QrCode",
    module: "SHOWROOM",
    modeLabel: "AI + Manual",
    accent: "from-sky-500 to-indigo-600",
  },
  {
    id: "production-planning-job-cards",
    title: "Production Planning & Job Cards",
    description:
      "Smart production orders, unique JC-YYYYMM-XXXX job cards, printable QR sheets, scan-to-complete stages, and Kanban board.",
    href: "/manufacturing/job-cards",
    iconName: "ClipboardList",
    module: "WORKSHOP",
    modeLabel: "AI + Manual",
    accent: "from-blue-500 to-indigo-600",
  },
  {
    id: "wastage-scrap-recovery",
    title: "Wastage & Scrap Recovery",
    description:
      "Log melting dust, filings, and scrap recovery against expected allowances with fine-weight reconciliation and audit logs.",
    href: "/manufacturing/raw-materials",
    iconName: "Recycle",
    module: "WORKSHOP",
    modeLabel: "Automated",
    accent: "from-teal-500 to-emerald-600",
  },
  {
    id: "multilingual-ai-voice-assistant",
    title: "Multilingual AI Voice Assistant",
    description:
      "Hands-free English, Gujarati & Hindi voice commands for karigar lookup, gold splits, issue diagnostics, and confirmed actions.",
    href: "/ai-center",
    iconName: "Mic",
    module: "AI",
    modeLabel: "AI + Manual",
    accent: "from-indigo-500 to-cyan-600",
  },
  {
    id: "ai-business-autopilot",
    title: "AI Business Autopilot",
    description:
      "11 configurable background automations, AI Issue Resolver for gold & calculation checks, pending draft approvals, and smart alerts.",
    href: "/ai-center",
    iconName: "Sparkles",
    module: "AI",
    modeLabel: "Automated",
    accent: "from-violet-500 to-indigo-600",
  },
  {
    id: "ai-quality-inspection",
    title: "AI Quality Inspection",
    description:
      "Roboflow computer vision integration for defect flagging, component detection, tray counting, plus offline visual quality checks.",
    href: "/vision",
    iconName: "Camera",
    module: "AI",
    modeLabel: "AI + Manual",
    accent: "from-rose-500 to-pink-600",
  },
  {
    id: "customer-supplier-management",
    title: "Customer & Supplier Management",
    description:
      "Unified CRM & vendor directory covering purchase history, old gold exchange, repair tracking, dues, and GST details.",
    href: "/showroom/parties",
    iconName: "Users",
    module: "SALES",
    modeLabel: "AI + Manual",
    accent: "from-cyan-500 to-blue-600",
  },
  {
    id: "intelligent-reports-analytics",
    title: "Intelligent Reports & Analytics",
    description:
      "Executive KPIs, 7-day sales trends, slow-moving stock intelligence, profit simulation, and Excel/PDF exports.",
    href: "/showroom/reports",
    iconName: "BarChart3",
    module: "SALES",
    modeLabel: "Automated",
    accent: "from-indigo-500 to-blue-600",
  },
  {
    id: "advanced-rbac",
    title: "Advanced Role-Based Access Control",
    description:
      "Super Admin (Owner) access across Showroom, Workshop & Sales modules with granular permissions for Managers, Staff, Karigars & Accountants.",
    href: "/settings",
    iconName: "ShieldCheck",
    module: "ADMIN",
    modeLabel: "Owner Control",
    accent: "from-slate-700 to-indigo-700",
  },
  {
    id: "offline-desktop-application",
    title: "Offline Desktop Application",
    description:
      "Local-first Electron + PostgreSQL desktop architecture with offline billing, local OCR/AI fallbacks, and live connectivity status.",
    href: "/settings/license",
    iconName: "Monitor",
    module: "DESKTOP",
    modeLabel: "Offline Ready",
    accent: "from-slate-600 to-slate-800",
  },
  {
    id: "data-backup-recovery",
    title: "Data Backup & Recovery",
    description:
      "One-click local PostgreSQL pg_dump backups, size/status tracking, restore guidance, and immutable audit trail history.",
    href: "/settings",
    iconName: "DatabaseBackup",
    module: "ADMIN",
    modeLabel: "Offline Ready",
    accent: "from-emerald-600 to-cyan-700",
  },
  {
    id: "complete-owner-control-center",
    title: "Complete Owner Control Center",
    description:
      "Central command for company branding, GST & variance tolerances, module toggles, user passwords, licensing, backups & audit logs.",
    href: "/settings",
    iconName: "Crown",
    module: "ADMIN",
    modeLabel: "Owner Control",
    accent: "from-amber-600 to-yellow-600",
  },
];
