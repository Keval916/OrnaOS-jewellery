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
3. **Open in Browser**:
   [http://localhost:3000](http://localhost:3000)
4. **Clean Shutdown**:
   Double-click `stop-ornaos.bat`

## Demo Credentials (Clearly Labelled Demo Data)
- **Owner (Full Access):** `owner@ornaos.local` / `OrnaOS@2026`
- **Salesperson (Showroom):** `sales@ornaos.local` / `OrnaOS@2026`
- **Workshop Supervisor (Manufacturing):** `workshop@ornaos.local` / `OrnaOS@2026`

## Modules & Features
- **Showroom Module:** Fast keyboard/barcode POS billing, Jewellery Catalogue with AI image tagging, Code128/QR label PDFs, Gold & Silver Rate Board, Purchases + Local Tesseract OCR bill scanning, Sales & Returns, Old Gold Exchange, Customer Orders, Repairs, Customers & Suppliers, Excel & PDF reports.
- **Manufacturing Module:** Raw gold/material vault, Design Catalogue + optional Concept Studio, Production Orders with deterministic Smart Production Planning, Unique Job Cards (`JC-YYYYMM-XXXX`) with Barcode/QR scan-to-complete stages, Visual Kanban Board, Append-only Karigar Metal Ledger, Wastage & Scrap Recovery, Automated Fine-Metal Variance Alerts, Dispatch records.
- **AI Control Center & Background Worker:** Multilingual AI Assistant (English / ગુજરાતી / हिन्दी) grounded strictly in approved database tools, Gujarati/Hindi/English Voice Entry, 11 configurable background automation toggles, and local PostgreSQL `pg_dump` backups.
