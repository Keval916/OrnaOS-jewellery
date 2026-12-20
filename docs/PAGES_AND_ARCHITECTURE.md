# OrnaOS — Page Structure & Modular Architecture

## 1. Modular Directory Layout

```text
src/
├── app/
│   ├── (auth)/login/                  # Auth.js login page
│   ├── (dashboard)/
│   │   ├── page.tsx                   # Executive / Module-aware Dashboard
│   │   ├── ai-center/                 # AI Control Center (status, alerts, automations, pending approvals)
│   │   ├── showroom/
│   │   │   ├── pos/                   # Fast keyboard/barcode POS billing
│   │   │   ├── catalogue/             # Product catalogue + AI image tagging + barcode/QR labels
│   │   │   ├── rates/                 # Gold & silver rate board + history
│   │   │   ├── sales/                 # Sales invoices, sales returns, PDF receipts
│   │   │   ├── purchases/             # Purchase entries + AI OCR invoice scanner
│   │   │   ├── exchange-repairs/      # Old gold exchange, customer orders, repairs
│   │   │   ├── parties/               # Customers & Suppliers + payment ledgers
│   │   │   └── reports/               # Stock, sales, financial & metal reports (PDF/Excel)
│   │   ├── manufacturing/
│   │   │   ├── page.tsx               # Manufacturing dashboard + Smart Production Planner
│   │   │   ├── orders/                # Production orders + Wholesale/Customer orders + Dispatch
│   │   │   ├── job-cards/             # Job cards + printable QR/Barcode + stage scanner
│   │   │   ├── board/                 # Visual Production Kanban Board + variance alerts
│   │   │   ├── karigars/              # Karigars + Append-only Karigar Metal Ledger
│   │   │   ├── raw-materials/         # Raw gold, alloy, stones, scrap recovery
│   │   │   ├── designs/               # Design catalogue + optional ComfyUI Concept Studio
│   │   │   └── reports/               # Costing, variance, karigar & production reports
│   │   ├── accounts/                  # Cash/bank payments, metal accounts & audit log
│   │   └── settings/                  # Company branding, modules, users, roles, stages, backups
│   └── api/                           # REST & tool-backed endpoints (Zod-validated)
├── components/
│   ├── layout/                        # Collapsible sidebar, topbar, global search, quick-create, i18n switcher
│   ├── ai/                            # Global AI Assistant drawer, Voice Mic modal, OCR modal
│   ├── printing/                      # Barcode/QR tag preview & print sheet components
│   └── ui/                            # shadcn/ui components
├── lib/
│   ├── prisma.ts                      # Prisma client singleton
│   ├── auth.ts                        # Auth.js config + RBAC + company isolation helpers
│   ├── decimal.ts                     # Exact Decimal.js math & fine-metal normalization
│   ├── i18n/                          # English, Gujarati (gu), Hindi (hi) dictionaries
│   ├── ai/
│   │   ├── ollama.ts                  # Ollama text/vision client with safe availability check
│   │   ├── tools.ts                   # Approved read/draft backend tools (no raw SQL)
│   │   ├── whisper.ts                 # Local whisper.cpp runner
│   │   ├── ocr.ts                     # Local Tesseract OCR + extraction parser
│   │   └── intelligence.ts            # Deterministic inventory/sales/variance/planning engines
│   ├── worker/                        # Background automation scheduler + backup runner
│   ├── pdf/                           # PDFKit invoices, job cards, barcode labels, reports
│   └── excel/                         # ExcelJS report generators
└── prisma/
    ├── schema.prisma                  # Multi-company PostgreSQL schema
    └── seed.ts                        # Clearly labelled demonstration data
```

## 2. Design System Tokens
- **Primary Background:** `#FFFFFF`
- **Surface / Cards:** `#F8FAFC` / `#F3F4F6`
- **Primary Accent:** Indigo `#4F46E5`
- **Luxury Jewellery Accent:** Subtle Gold `#C9A35C`
- **Typography:** Inter / Geist sans-serif + tabular-nums for weights and currency (`₹`).
- **Localization:** Runtime language switcher (`EN` | `ગુજરાતી` | `हिन्दी`) persisted in user preferences.
