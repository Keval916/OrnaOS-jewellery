# OrnaOS — Product Requirements Document (PRD)

**Product Name:** OrnaOS  
**Vendor:** Nexovio Digital Solutions  
**Version:** 1.0.0  
**Target Market:** Jewellery Showrooms, Retail Jewellers, Jewellery Manufacturers, and Integrated Showroom + Workshop Businesses (India & Global)

---

## 1. Vision & Core Objective

OrnaOS is a simple, modern, local-first, AI-powered jewellery management platform built to replace manual registers, spreadsheets, and complex enterprise ERPs. It simplifies daily showroom billing, inventory, gold/karigar ledgers, and production tracking while automating repetitive entry using free local AI (Ollama, Whisper.cpp, Tesseract OCR).

### Non-Negotiable Principles
1. **Zero Cloud Cost & Local-First:** Runs on local Windows PCs (and Linux servers) with local PostgreSQL, local filesystem storage, local Ollama, local Whisper.cpp, and local Tesseract OCR. Zero paid APIs or external SaaS dependencies.
2. **Modular Enablement:** Two independently toggleable modules per company:
   - **Showroom Management** (`enableShowroom`)
   - **Manufacturing Management** (`enableManufacturing`)
   Companies can enable either module alone or both together.
3. **Financial & Metal Integrity:**
   - Exact decimal arithmetic (`Decimal.js` + PostgreSQL `DECIMAL(18,4)`) for all weights (grams), purities, fine-metal equivalents, and currency (INR ₹).
   - Append-only `MetalLedgerEntry` and `FinancialLedgerEntry` tables; corrections are posted as reversal/adjustment entries with audit trails.
   - Confirmation gates for sensitive actions (gold transfers, abnormal variances, financial postings, voice/OCR drafts).
4. **Honest & Grounded AI:**
   - AI assistant only queries real database records via approved backend tools—never raw SQL and never fabricated data.
   - Never infers exact weight, purity, hallmark/HUID validity, or live market rates from images or guesswork.
   - Clear fallback and "AI Disabled" mode so normal operations never depend on AI availability.

---

## 2. User Roles & Permissions

- **OWNER:** Full access across enabled modules, company branding, user/role permissions, automation settings, AI control center, backups, and ledger adjustments.
- **MANAGER:** Daily showroom & manufacturing operations, approvals for variances/transfers, reports, purchase & sales returns.
- **SALESPERSON:** Showroom POS billing, product catalogue, customer management, orders, repairs, old gold exchange, voice/image entry drafts.
- **KARIGAR / WORKSHOP_STAFF:** Production board, job card stage scanning/completion, weight verification, material requests, wastage logging.
- **ACCOUNTANT:** Financial & metal ledgers, cash/payment records, purchase entries, stock/sales/production reports, Excel/PDF exports.

---

## 3. Functional Scope

### Module A: Jewellery Showroom Management
- Dashboard (daily sales, cash/UPI/card/bank breakdown, gold rate banner, low-stock & pending order widgets)
- Product Catalogue with multi-image upload, AI image tagging, deterministic SKU/product code, Code128 barcode & QR label PDFs
- Inventory management (in-stock, reserved, sold, in-repair, stock-out alerts)
- Gold & Silver Rate Management (24K, 22K, 18K, 14K, Silver 999/925 — manually maintained with timestamped history)
- Pricing engine: `(Net Weight × Rate(Purity)) + Making Charges (per-gram / fixed / %) + Stone Charges + Wastage/VA + GST`
- Fast Keyboard-First POS Billing (barcode scan input, F-key shortcuts, split payment, old gold exchange deduction, PDF invoice)
- Sales Returns, Old Gold Exchange (with fine-metal normalization), Customer Orders, Repair & Alteration Tracking
- Purchase Entries & Supplier Management (with AI OCR invoice scanning & duplicate file hash detection)
- Customer Management & Cash/Payment Records
- Stock Reports, Sales Reports, Metal & Financial Accounts (PDF & Excel exports)

### Module B: Jewellery Manufacturing Management
- Manufacturing Dashboard (active job cards, WIP gold weight, delayed orders, karigar load)
- Raw Gold & Material Inventory (bars, alloys, loose diamonds/stones, findings)
- Design Catalogue (with optional ComfyUI local concept generator clearly marked non-CAD)
- Production Orders & Unique Job Cards (`JC-YYYYMM-XXXX`) with Barcode & QR codes
- Karigar Management & Append-Only Karigar Metal Ledger (issued, returned, scrap/wastage, fine-equivalent balance)
- Configurable Production Stages (`CASTING`, `FILING`, `STONE_SETTING`, `POLISHING`, `QUALITY_CHECK`, `COMPLETED`, customizable per company)
- Visual Production Kanban Board & Barcode/QR Stage Check-In/Completion (recording employee, timestamp, incoming/outgoing weights, next task creation)
- Wastage & Scrap Recovery + Automated Fine-Metal Variance Monitoring & Tolerance Alerts
- Finished Jewellery Inventory & Automatic Tagging/Costing upon QC Completion
- Customer & Wholesale Orders, Dispatch Records, Production Reports

### Cross-Cutting Intelligent Capabilities
1. **Centralized Multilingual AI Assistant (English / Gujarati / Hindi):** Floating drawer + full page with tool-calling against approved Prisma service functions.
2. **AI Voice Entry:** Mic button on Karigar Gold Issue, POS/Customer Order, Purchase, and Production Order forms using local `whisper.cpp` + Qwen structured extraction with confirmation preview.
3. **AI Product Image Recognition:** Local Ollama Vision model analyzes uploaded jewellery images for category, style, name, description, searchable tags, and perceptual/tag duplicate detection (without guessing weight/purity/hallmark).
4. **AI Document Scanning:** Local Tesseract OCR + Qwen extracts supplier bills/job cards with per-field confidence scores and duplicate hash detection.
5. **Smart Production Planning:** Deterministic BOM/fine-gold calculation + stock gap check + karigar workload ranking + batch & delivery date estimation + AI advisory summary.
6. **AI Inventory & Sales Intelligence:** Low-stock, slow-moving (>90d), best-sellers, replenishment, basic moving-average forecasting (explicitly states when history is insufficient), NL search, customer recommendations.
7. **Background Automation Engine:** Lightweight Node.js worker running alongside server with 11 configurable toggles, idempotent execution logs, and local PostgreSQL `pg_dump` backups.
8. **AI Control Center:** Single operational hub for recommendations, variance/delay/stock alerts, pending confirmations, automation toggles, task logs, and Ollama/Whisper/Tesseract health checks.
