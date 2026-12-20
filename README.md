# OrnaOS — AI-Powered Jewellery Management Software

Developed by **Nexovio Digital Solutions**

OrnaOS is a local-first, zero-cloud-cost jewellery showroom and manufacturing management application built with Next.js App Router, PostgreSQL, Prisma ORM, and local AI (Ollama + Whisper.cpp + Tesseract OCR).

## Quick Start (Windows)

1. **First-time setup** (if not already initialized):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1
   ```
2. **Start OrnaOS** (starts local PostgreSQL, Ollama, Background Automation Worker, and Web UI):
   Double-click `start-ornaos.bat`
3. **First launch:**
   Open [http://localhost:3000/setup](http://localhost:3000/setup) and create the business owner account. Setup is available only while the database has no company or user records. Configure a unique `AUTH_SECRET` in `.env` first; the setup script generates one for new installs.
4. **Open in Browser**:
   [http://localhost:3000](http://localhost:3000)
5. **Clean Shutdown**:
   Double-click `stop-ornaos.bat`

## Demo Mode

Demo data is not seeded during normal setup. For an isolated demo installation only, set a unique `DEMO_PASSWORD` of at least 12 characters and run `scripts\setup-local.ps1 -Demo`. Demo quick-login is shown only in that explicit demo build. Never enable demo mode on a customer database.

## Commercial License Issuance

Internal key generation, signing instructions, payload fields, installation binding and offline enforcement limitations are documented in [docs/LICENSE_ISSUANCE.md](docs/LICENSE_ISSUANCE.md). Never distribute or commit the Ed25519 private signing key.

## Modules & Features
- **Showroom Module:** Fast keyboard/barcode POS billing, Jewellery Catalogue with AI image tagging, Code128/QR label PDFs, Gold & Silver Rate Board, Purchases + Local Tesseract OCR bill scanning, Sales & Returns, Old Gold Exchange, Customer Orders, Repairs, Customers & Suppliers, Excel & PDF reports.
- **Manufacturing Module:** Raw gold/material vault, Design Catalogue + optional Concept Studio, Production Orders with deterministic Smart Production Planning, Unique Job Cards (`JC-YYYYMM-XXXX`) with Barcode/QR scan-to-complete stages, Visual Kanban Board, Append-only Karigar Metal Ledger, Wastage & Scrap Recovery, Automated Fine-Metal Variance Alerts, Dispatch records.
- **AI Control Center & Background Worker:** Multilingual AI Assistant (English / ગુજરાતી / हिन्दी) grounded strictly in approved database tools, Gujarati/Hindi/English Voice Entry, 11 configurable background automation toggles, and local PostgreSQL `pg_dump` backups.
