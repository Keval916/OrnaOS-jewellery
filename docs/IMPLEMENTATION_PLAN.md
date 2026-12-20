# OrnaOS — 7-Phase Implementation Plan

## Phase 1: Application Foundation, Auth, Database & UI Design
- Setup local PostgreSQL 17, Prisma ORM schema, Decimal.js utilities, Auth.js credentials authentication, RBAC middleware, and company module gating (`enableShowroom`, `enableManufacturing`).
- Build white/light-grey SaaS shell (`#4F46E5` Indigo primary, `#C9A35C` subtle gold accent), collapsible sidebar, global search, quick-create menu, EN/GU/HI language switcher, and executive dashboard.

## Phase 2: Product Catalogue, Inventory, Barcode Tagging & Gold Ledger
- Product catalogue with local multi-image uploads, automatic product code generation (`ORN-CAT-XXXX`), Code128 barcode & QR label generation + PDF print sheets.
- Live gold/silver rate board with purity pricing calculator.
- Append-only metal & financial ledger engine with idempotency protection.

## Phase 3: Showroom POS, Purchases, Sales & Customers
- Keyboard-first POS billing (barcode scan auto-add, F-key shortcuts, split payments, old gold exchange deduction, PDF invoice).
- Purchases, Suppliers, Customers, Sales Returns, Customer Orders, Repair & Alteration tracking, Cash/Payment records, Stock & Sales reports (PDFKit + ExcelJS).

## Phase 4: Manufacturing Orders, Job Cards, Karigars & Production Tracking
- Raw material inventory, Design catalogue, Karigar master & append-only Karigar Metal Ledger.
- Configurable production stages, Production Orders, unique Job Cards (`JC-YYYYMM-XXXX`) with Barcode/QR.
- Visual Kanban board + scan-to-complete stage tracking (employee, timestamp, incoming/outgoing weights, automatic next stage & finished product transfer).
- Scrap recovery, fine-metal variance monitoring & tolerance alerts, dispatch records, manufacturing reports.

## Phase 5: Local AI Assistant, Voice Entry, Image Tagging & Document Scanning
- Ollama integration (lightweight Qwen text + local vision model) with strict tool-calling (never raw SQL, never invented data) in EN/GU/HI.
- Local `whisper.cpp` speech-to-structured-form extraction with confirmation modal.
- AI jewellery image recognition (category, design style, name, description, tags, duplicate hint; no weight/purity/hallmark guessing).
- Local Tesseract OCR + AI invoice extraction with field confidence scores & SHA-256 duplicate bill checks.
- Optional ComfyUI local design concept generator (non-CAD disclaimer).

## Phase 6: Background Automation, Smart Recommendations & Reports
- Node.js background worker with 11 configurable toggles, idempotent `AutomationLog`, and `pg_dump` local backups.
- Smart Production Planning engine (deterministic BOM/shortage/karigar load + AI interpretation).
- AI Inventory & Sales Intelligence (low-stock, slow-moving 90d, best-sellers, replenishment, forecasting with data-sufficiency checks).
- Centralized AI Control Center page.

## Phase 7: Testing, Backup & Local Installation Packaging
- Type-check, build verification, database seed verification, API & UI Playwright/HTTP end-to-end verification across Showroom, Manufacturing, AI, and Automation flows.
- Windows `setup-local.ps1`, `start-ornaos.bat`, `stop-ornaos.bat` and Linux `start-ornaos.sh` scripts.
