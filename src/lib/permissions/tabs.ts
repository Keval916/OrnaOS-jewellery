export interface AppTabDefinition {
  href: string;
  label: string;
  group: "Core & AI" | "Showroom & Sales" | "Manufacturing & Workshop" | "Administration";
}

export interface AppTabAccess {
  enableShowroom: boolean;
  enableManufacturing: boolean;
  aiEnabled: boolean;
  canUseShowroom: boolean;
  canUseManufacturing: boolean;
  canUseCadDesign: boolean;
}

// Empty means unrestricted. This reserved value represents an intentional empty selection.
export const NO_APP_TABS = "__NO_APP_TABS__";

/** Keep menu choices inside both the company's module plan and the user's grants. */
export function canAccessAppTab(href: string, access: AppTabAccess): boolean {
  if (href.startsWith("/showroom") || href === "/enterprise") {
    return access.enableShowroom && access.canUseShowroom;
  }
  if (href.startsWith("/manufacturing")) {
    return access.enableManufacturing && access.canUseManufacturing &&
      (href !== "/manufacturing/designs" || access.canUseCadDesign);
  }
  if (href === "/vision" || href === "/ai-center") return access.aiEnabled;
  return true;
}

export function filterAppTabs(tabs: AppTabDefinition[], access: AppTabAccess): AppTabDefinition[] {
  return tabs.filter((tab) => canAccessAppTab(tab.href, access));
}

export function sanitizeAppTabSelection(hrefs: string[], access: AppTabAccess): string[] {
  if (hrefs.length === 0) return [];
  if (hrefs.includes(NO_APP_TABS)) return [NO_APP_TABS];
  const available = new Set(filterAppTabs(ALL_APP_TABS, access).map((tab) => tab.href));
  const selected = Array.from(new Set(hrefs)).filter((href) => available.has(href));
  return selected.length > 0 ? selected : [NO_APP_TABS];
}

export const ALL_APP_TABS: AppTabDefinition[] = [
  // Core & AI
  { href: "/", label: "Dashboard", group: "Core & AI" },
  { href: "/features", label: "Powerful Features", group: "Core & AI" },
  { href: "/smartweigh", label: "SmartWeigh Tagging", group: "Core & AI" },
  { href: "/movement-control", label: "Movement Control", group: "Core & AI" },
  { href: "/worker", label: "Smart Worker Mode", group: "Core & AI" },
  { href: "/rates", label: "Gold & Silver Rates", group: "Core & AI" },
  { href: "/vision", label: "Roboflow Vision & QC", group: "Core & AI" },
  { href: "/ai-center", label: "AI Control Center", group: "Core & AI" },

  // Showroom & Sales
  { href: "/showroom/pos", label: "POS Billing", group: "Showroom & Sales" },
  { href: "/showroom/catalogue", label: "Product Catalogue", group: "Showroom & Sales" },
  { href: "/showroom/stone-store", label: "Stone Store", group: "Showroom & Sales" },
  { href: "/showroom/sales", label: "Sales & Returns", group: "Showroom & Sales" },
  { href: "/showroom/purchases", label: "Purchases & OCR", group: "Showroom & Sales" },
  { href: "/showroom/exchange-repairs", label: "Old Gold & Repairs", group: "Showroom & Sales" },
  { href: "/showroom/parties", label: "Customers & Suppliers", group: "Showroom & Sales" },
  { href: "/showroom/schemes", label: "Schemes, Memos & Vault", group: "Showroom & Sales" },
  { href: "/showroom/assistant", label: "Smart AI Assistant", group: "Showroom & Sales" },
  { href: "/showroom/smart-ops", label: "Smart Operations", group: "Showroom & Sales" },
  { href: "/showroom/marketing", label: "WhatsApp Marketing", group: "Showroom & Sales" },
  { href: "/enterprise", label: "Enterprise Hub", group: "Showroom & Sales" },
  { href: "/showroom/reports", label: "Showroom Reports", group: "Showroom & Sales" },

  // Manufacturing & Workshop
  { href: "/manufacturing", label: "Workshop Overview", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/orders", label: "Production Orders", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/job-cards", label: "Job Cards & Scan", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/board", label: "Production Board", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/karigars", label: "Karigars & Gold Ledger", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/intelligence", label: "Gold & Profit Hub", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/smart-suite", label: "Smart Workshop Suite", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/raw-materials", label: "Raw Materials & Scrap", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/designs", label: "3D CAD & Designs", group: "Manufacturing & Workshop" },
  { href: "/manufacturing/reports", label: "Manufacturing Reports", group: "Manufacturing & Workshop" },

  // Stone Store & Finder
  { href: "/stones", label: "Stone Store", group: "Manufacturing & Workshop" },
  { href: "/stone-finder", label: "Customer Stone Finder", group: "Showroom & Sales" },

  // Administration
  { href: "/ornabooks", label: "OrnaBooks (Tally)", group: "Administration" },
  { href: "/bi/profit-leakage", label: "Profit Leakage Detector", group: "Administration" },
  { href: "/bi/suite", label: "BI Intelligence Suite", group: "Administration" },
  { href: "/accounts", label: "Accounts & Audit", group: "Administration" },
  { href: "/dubai", label: "Dubai / UAE (AED)", group: "Administration" },
  { href: "/settings/hardware", label: "Hardware & Scales", group: "Administration" },
];

export const DEFAULT_KARIGAR_TABS = [
  "/worker",
  "/manufacturing/job-cards",
  "/manufacturing/board",
];
