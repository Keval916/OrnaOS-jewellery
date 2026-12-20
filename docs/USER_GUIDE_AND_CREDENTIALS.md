# OrnaOS — Complete User Guide, Module Map, Passwords & Roboflow Setup

**Product:** OrnaOS — AI-First Jewellery Business Operating System  
**Vendor:** Nexovio Digital Solutions  
**Updated:** 2026-12-20

---

## 1. How OrnaOS Works (End-to-End Flow)

OrnaOS is a modular, offline-first jewellery ERP covering **Showroom**, **Manufacturing / Workshop**, **Karigar Gold Custody**, **Live Gold & Silver Rates**, **3D Parametric CAD**, **Roboflow Computer Vision**, and **Multilingual AI Voice Agents (Gujarati / Hindi / English)**.

### Daily Workflow Summary

1. **Live Gold & Silver Rates (`/rates`)** — *Accessible to ALL modules*
   - Displayed as a live `24K | 22K` pill in the top header on every page.
   - Fetch Ahmedabad live bullion rates (`GoodReturns` + spot XAU reference) or enter rates manually.
   - Syncing automatically updates POS pricing, catalogue quotations, old gold exchange, karigar exposure valuation, and the Profit Simulator.

2. **Showroom Workflow (`/showroom/*`)**
   - **Catalogue (`/showroom/catalogue`)**: Jewellery pieces, SKU/barcode/QR tags, purity, gross/net/stone weights, HUID codes, photo uploads.
   - **POS Billing (`/showroom/pos`)**: Fast billing, making charges, GST calculation, PDF invoice export.
   - **Purchases (`/showroom/purchases`)**: Supplier bills + local Tesseract OCR scanning.
   - **Exchange & Repairs (`/showroom/exchange-repairs`)**: Old gold exchange and customer repair tickets.
   - **Parties (`/showroom/parties`)**: Customers, suppliers, balances.
   - **Sales & Reports (`/showroom/sales`, `/showroom/reports`)**: Daily sales, returns, Excel/PDF exports.

3. **Workshop / Manufacturing Workflow (`/manufacturing/*`)**
   - **Workshop Command Center (`/manufacturing`)**: Live KPIs, stage distribution chart, 24K gold exposure ribbon, and 1-click links to **3D CAD Studio**, **Gold & Profit Hub**, **Vision QC**, and **Kanban Board**.
   - **Production Orders (`/manufacturing/orders`)**: Create customer or wholesale manufacturing orders.
   - **Job Cards (`/manufacturing/job-cards`)**: QR-coded job cards with stage updates and PDF job sheets.
   - **Kanban Board (`/manufacturing/board`)**: Visual tracking across production stages (`CASTING` → `FILING` → `STONE_SETTING` → `POLISHING` → `QUALITY_CHECK` → `COMPLETED`).
   - **Karigar Directory & Metal Ledger (`/manufacturing/karigars`)**: Add/edit/filter karigars (KYC, Aadhaar, PAN, type, wastage allowance) + append-only fine-gold issue/return ledger.
   - **Gold Reconciliation & Profit Simulator (`/manufacturing/intelligence`)**:
     - Authoritative fine-gold balance by account scope (`RAW_VAULT`, `KARIGAR`, `SHOWROOM_STOCK`, `OLD_GOLD`, `SCRAP`).
     - Karigar aging report (`Current`, `1-7`, `8-15`, `16-30`, `30+` days) + **Print Karigar Statement**.
     - Deterministic **Company-Owned vs Customer-Supplied Gold** profitability simulator.
   - **3D CAD & Designs Studio (`/manufacturing/designs`)**:
     - Prompt-to-parametric 3D mesh generator (rings, mangalsutras, necklaces, bangles, jhumkas, bracelets).
     - Live **Voice-to-3D CAD Prompt** button (EN/GU/HI).
     - Live **Manufacturability Validation** (checks empty mesh, non-finite coordinates, minimum 0.8 mm casting wall thickness, prong count) before `.STL` download.
     - 2D millimeter blueprint + interactive 3D viewport + alloy-density weight estimator.
     - One-click **Save to Catalogue** and **Send to Order**.

4. **Roboflow Computer Vision & Quality Inspection (`/vision`)**
   - Supports webcam capture (`Use Webcam`) and JPG/PNG/WebP uploads (up to 10 MB).
   - Four separate vision tasks:
     - **Jewellery Classification**: `Ladies Ring`, `Gents Ring`, `Pendant`, `Earring`, `Bracelet`, `Bangle`, `Necklace`, `Chain`, `Other Jewellery`
     - **Component Detection**: `Stone`, `Prong`, `Setting`, `Clasp`, `Ring Band`, `Pendant Loop`, `Visible Component`
     - **Quality Inspection (QC)**: `Visible Scratch`, `Surface Defect`, `Missing Visible Stone`, `Damaged Prong`, `Finishing Defect`, `Possible Design Mismatch`
     - **Production Tray Counting**: `Jewellery Piece`
   - **Photo-to-Product Local Tags**: Uses local Ollama vision (or safe fallback) + SHA-256 duplicate image detection.
   - Click **Export Dataset Schema** on `/vision` to download `OrnaOS_Roboflow_Project_Schema.json` for `roboflow.com`.

5. **AI Voice Agent & OrnaAI Assistant (Header buttons)**
   - **Ask AI** drawer: natural-language queries and verified DB actions in English, ગુજરાતી, or हिन्दी (prompt-injection protected!).
   - **Voice Entry** modal: push-to-talk (Gujarati, Hindi, English, or HD Gemini/Whisper mode) handling:
     - Checking live karigar workload & free karigars
     - Issuing gold or **splitting gold** (e.g., `7g` → `3g` to Rameshbhai + `4g` credit to company account)
     - Checking **live gold rates** (`"આજનો સોનાનો ભાવ શું છે?"`)
     - Handing off **3D CAD design prompts** (`"Create 3D CAD design for 18K ladies floral ring"`)
     - Voice confirmation (`"Yes / હા"` or `"No / ના"`) before posting any authoritative transaction.

6. **AI Control Center (`/ai-center`)**
   - Monitor Ollama, Whisper.cpp, and Tesseract status.
   - Approve/reject pending AI drafts, resolve business alerts, toggle 11 background automation rules, and review execution logs.

7. **Owner Control Center (`/settings` & `/settings/license`)**
   - **Users & Passwords**: Create users, edit roles/module access (`Showroom`, `Workshop + CAD`, `Approver`, `Active/Disabled`), and securely **Reset Password** for any account.
   - **Company & Modules**: Branding, GSTIN, default GST %, variance tolerance %, Showroom/Manufacturing/AI toggles.
   - **Backups**: Create full local PostgreSQL `pg_dump` backups into `/backups`.
   - **Audit Log**: View latest 50 append-only security and business events (secrets automatically redacted).
   - **License (`/settings/license`)**: View installation ID and import Ed25519 signed offline `.json` licenses.

8. **Keyboard Shortcuts**
   - `Ctrl+K` (or `Cmd+K`): Global Command Palette to jump to any page instantly.
   - `ESC`: Close open Command Palette.

---

## 2. Current Database Users & Password Policy

For security, OrnaOS stores **only salted bcrypt hashes** in PostgreSQL. Plaintext passwords are never stored in the database or source code, and there are **no hidden default passwords or backdoors**.

### Accounts Currently Present in Your Local Database (`Shree Harshit Jwellers` — Demo Workspace)

| Name | Email | Role | Showroom | Workshop + 3D CAD | Approve Sensitive | Status |
|---|---|---|---|---|---|---|
| Ketanbhai Patel (Owner) | `owner@ornaos.local` | `OWNER` | Yes | Yes | Yes | Active |
| Priya Shah (Sales) | `sales@ornaos.local` | `SALESPERSON` | Yes | No | No | Active |
| Workshop Supervisor | `workshop@ornaos.local` | `KARIGAR` | No | Yes | No | Active |

### How to Manage or Reset Passwords Safely

1. **While signed in as Owner (`owner@ornaos.local`)**:
   - Open **Settings → Users & Passwords**.
   - Click **Reset Password** next to any staff member, enter a strong password (minimum 8 characters), and save.
   - Click **Edit** to toggle **Showroom**, **Workshop + CAD**, **Approve Sensitive**, or **Account Active**.
2. **If you forgot the Owner password on a local dev machine**:
   - Set a new password hash locally via Prisma + bcrypt (minimum 12 characters recommended):
     ```powershell
     @'
     import bcrypt from "bcryptjs";
     import { PrismaClient } from "@prisma/client";
     const p = new PrismaClient();
     const newPwd = process.env.NEW_OWNER_PASSWORD;
     if (!newPwd || newPwd.length < 12) throw new Error("Set NEW_OWNER_PASSWORD (12+ chars)");
     await p.user.update({ where: { email: "owner@ornaos.local" }, data: { passwordHash: await bcrypt.hash(newPwd, 12) } });
     await p.loginThrottle.deleteMany({});
     console.log("Owner password updated and login locks cleared.");
     await p.$disconnect();
     '@ | npx tsx -
     ```
3. **For fresh customer installations**:
   - On an empty database, navigate to `/setup` to create the first Business Owner account (enforces 12+ character password and unique `AUTH_SECRET`).
   - Demo seeding (`npm run db:seed`) only runs when explicitly enabled with `DEMO_MODE=true` and `DEMO_PASSWORD=<12+ chars>`.

---

## 3. Training & Connecting Roboflow.com

Roboflow is kept **disabled by default** so confidential customer photographs never leave your machine automatically.

To enable Roboflow.com inference:
1. Create a **private workspace** at `https://roboflow.com`.
2. Download `OrnaOS_Roboflow_Project_Schema.json` from `/vision` and create the 4 projects (`classification`, `component_detection`, `quality_inspection`, `tray_counting`).
3. Upload workshop photos captured under consistent lighting, label carefully, and split **70% train / 20% valid / 10% test grouped by design or batch ID** to prevent leakage.
4. Train a commercially permissive model (such as Apache-2.0 **RF-DETR** variants) and document precision, recall, mAP, and false negatives.
5. Configure these **server-side only** variables in `.env` (never expose them in React/client code):
   ```env
   ORNAOS_ROBOFLOW_ENABLED=1
   ROBOFLOW_API_KEY=<your-private-roboflow-key>
   ROBOFLOW_CLASSIFICATION_MODEL=<project/version>
   ROBOFLOW_COMPONENT_MODEL=<project/version>
   ROBOFLOW_QC_MODEL=<project/version>
   ROBOFLOW_COUNT_MODEL=<project/version>
   ```
6. Restart OrnaOS and test via `/vision`.

> **Important:** Computer vision never verifies metal purity, physical weight, hallmarking (HUID), or gemstone authenticity. Keep certified scale weighing and human QC approval mandatory.

---

## 4. Running Locally & Electron Desktop

- **Web Dev Mode**: `npm run dev` (starts PostgreSQL automatically via `ensure-local-postgres.mjs` and opens `http://localhost:3000`).
- **Windows Launch Script**: `start-ornaos.bat` (starts PostgreSQL, Ollama if installed, worker, and web app).
- **Electron Desktop Shell**: `electron/main.cjs` + `electron/preload.cjs` + `electron/electron-builder.yml` (hardened with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, loopback-only server binding, and IPC allowlists).
- **Automated Core Verification**: `npx tsx scripts/verify-core-logic.ts` and `npm run typecheck`.
