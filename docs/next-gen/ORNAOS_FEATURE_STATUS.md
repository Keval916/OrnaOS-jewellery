# OrnaOS Next-Gen 15 Intelligent Features — Status Tracker

Updated: 2026-12-27 | Branch: `main` (local, **not deployed to production**)

| # | Feature | Hub / Route | Status | Primary Files |
|---|---|---|---|---|
| **01** | Orna Profit Leakage Detector | `/bi/profit-leakage` | **Verified** (6/6 tests + typecheck) | `src/lib/bi/profit-leakage.ts`, `src/app/api/bi/profit-leakage/route.ts`, `src/app/(dashboard)/bi/profit-leakage/page.tsx` |
| **02** | Orna Gold Settlement Scanner | `/bi/suite` | **Implemented** (typecheck pending re-run) | `src/app/api/bi/settlement-scanner/route.ts`, `src/app/(dashboard)/bi/suite/page.tsx` |
| **03** | Orna Zero-Typing Purchase Entry | `/showroom/purchases` + `/smartweigh` | **Existing Foundation** | Combined workflow across OCR + SmartWeigh |
| **04** | Orna Customer Gold Protection | `/manufacturing/smart-suite` | **Implemented** | `src/app/api/manufacturing/customer-gold/route.ts`, `src/app/(dashboard)/manufacturing/smart-suite/page.tsx` |
| **05** | Orna Smart Melting Planner | `/manufacturing/smart-suite` | **Implemented** | `src/app/api/manufacturing/melting-planner/route.ts`, `src/app/(dashboard)/manufacturing/smart-suite/page.tsx` |
| **06** | Orna Dead Stock Intelligence | `/bi/suite` | **Implemented** | `src/app/api/bi/dead-stock/route.ts`, `src/app/(dashboard)/bi/suite/page.tsx` |
| **07** | Orna Jewellery DNA (Lost Tag Recovery) | `/showroom/smart-ops` | **Implemented** | `src/app/api/showroom/jewellery-dna/route.ts`, `src/app/(dashboard)/showroom/smart-ops/page.tsx` |
| **08** | Orna Digital Jewellery Hospital | `/showroom/exchange-repairs` | **Existing Foundation** | Repair intake/tracking live; image annotation canvas planned as phase enhancement |
| **09** | Orna Manufacturing Defect DNA | `/manufacturing/smart-suite` | **Implemented** | `src/app/api/manufacturing/defect-dna/route.ts`, `src/app/(dashboard)/manufacturing/smart-suite/page.tsx` |
| **10** | Orna AI Employee Training Mode | `/guide` + `/showroom/smart-ops` | **Existing Foundation** | Full 38-menu EN/ગુજ/हिं guide + calculators live |
| **11** | Orna Missing Jewellery Recreation | `/manufacturing/designs` + `/showroom/smart-ops` | **Existing Foundation** | 3D CAD (.STL) studio linked cleanly |
| **12** | Orna Business Simulator | `/bi/suite` | **Implemented** | `src/app/api/bi/business-simulator/route.ts`, `src/app/(dashboard)/bi/suite/page.tsx` |
| **13** | Orna Smart Display Planner | `/showroom/smart-ops` | **Implemented** | `src/app/api/showroom/display-planner/route.ts`, `src/app/(dashboard)/showroom/smart-ops/page.tsx` |
| **14** | Orna Business Continuity Mode | `/showroom/smart-ops` | **Implemented** | `src/app/api/owner/continuity/route.ts`, `src/app/(dashboard)/showroom/smart-ops/page.tsx` |
| **15** | OrnaOS Jewellery Business Network | `/showroom/smart-ops` | **Optional External Service** | Intentionally isolated from offline core ERP |

## Additional Verified Flagship Hubs
- **`/showroom/assistant`**: AI Budget Finder (14 categories, EN/GU/HI, strict no-wrong-category matching, 5/5 + 12/12 tests PASS), Wedding Package Builder, Universal 9-Type Scanner, AI Owner Daily Briefing (RBAC `401/403` patched).
