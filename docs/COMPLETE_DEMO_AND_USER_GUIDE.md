# OrnaOS — Complete Customer Demo & Step-by-Step User Guide

Developed by **Nexovio Digital Solutions**
Live URL (local dev): `http://localhost:3001`

---

## 1. Quick Overview — How OrnaOS Works
OrnaOS is a **modular, offline-first, AI-assisted Jewellery Business Operating System** covering:
- **Showroom & Sales Module:** Fast POS billing, barcode/camera scanning, catalogue, live gold/silver rates, old gold exchange, repairs, customers/suppliers, PDF invoices & Excel reports.
- **Manufacturing & Workshop Module:** Raw material vault, design catalogue + 3D CAD studio, production orders (Add / Edit / Delete), QR job cards, Kanban production board, karigar directory (Add / Edit / Delete) & fine-metal ledger, wastage & scrap recovery.
- **Orna SmartWeigh:** Weighing scale connectivity (RS232/USB serial/Simulated Dev Scale), exact-decimal weight validation, automatic jewellery tagging, ZPL/TSPL thermal label payloads, calibration logs & XRF purity records.
- **Smart Worker Mode (`/worker`):** Touch-friendly 12-button kiosk for karigars & workshop staff.
- **AI Control Center & Watchdog (`/ai-center`):** Multilingual AI Assistant (English / Gujarati / Hindi), AI Issue Resolver (gold drift, formula drift, overdue jobs, free karigars, invoice/weight checks), 11 background automations.
- **Roboflow Computer Vision & QC Studio (`/vision`):** Live Serverless `rfdetr-base` (`coco/36`) inspection, webcam capture, Photo-to-Product tagging & offline canvas QC pre-check.
- **Owner Control Center (`/settings`):** Super Admin access matrix across all 3 modules, employee Add/Edit/Delete/Password Reset, offline licensing, local PostgreSQL backups & immutable audit logs.

---

## 2. Roles & Permissions (Super Admin Control)
Manage everything in **Settings → Users & Passwords** or **Settings → Super Admin Module Access Matrix**:

| Role | Typical Access |
|---|---|
| **OWNER (Super Admin)** | Full control over ALL modules, employees, karigars, settings, backups, licensing & AI auto-fixes |
| **MANAGER** | Showroom + Workshop operations, hardware devices, approvals |
| **SUPERVISOR** | Workshop floor supervision, job cards, karigars & stage tracking |
| **SALESPERSON** | Showroom POS billing, catalogue, customers, exchanges & orders |
| **KARIGAR** | Smart Worker Mode (`/worker`), assigned job cards & weight/gold entries |
| **ACCOUNTANT** | Accounts, reports, GST/invoice audits & reconciliation |

> **Owner actions:** Go to **`/settings`** → Add Staff, Edit role/permissions, Reset Password (bcrypt hashed), Toggle Showroom/Workshop/Approval switches live, or Delete/Deactivate employees.

---

## 3. Step-by-Step Customer Demo Script (15 Minutes)

### Step 1: Executive Dashboard (`/`) & Powerful Features (`/features`)
1. Open `http://localhost:3001` — point out **Today's Sales**, **Inventory**, **Active Job Cards**, **Gold with Karigars**, **Live 24K/22K Rates**, and the **2-Column Powerful Features** grid (all 18 features with icons).
2. Click **`/features`** to show module filtering (`Showroom`, `Workshop`, `Sales`, `AI & Vision`, `Owner & RBAC`, `Offline Desktop`).

### Step 2: Live Gold & Silver Rates (`/rates`)
1. Show configured rates (`24K (999)`, `22K (916)`, etc.).
2. Click **Sync Ahmedabad Live** or update manually — rates immediately flow into POS, Catalogue, and Karigar exposure.

### Step 3: Showroom Catalogue & Barcode Tagging (`/showroom/catalogue`)
1. Open **`/showroom/catalogue`** → view seeded items:
   - `ORN-RNG-0001` — 22K Bridal Floral Ring (`3.200g`)
   - `ORN-BNG-0002` — 22K CNC Patla Bangle (`18.000g net`)
   - `ORN-EAR-0003` — 22K Classic Jhumka Pair (`8.200g net`)
2. Click **Add Product** to show the AI Image Tagging modal and live GST-inclusive selling price (formatted to 2 decimal places).

### Step 4: Fast POS Billing & Barcode Scanning (`/showroom/pos`)
1. Press **`F2`** to focus the barcode scanner box.
2. **USB Barcode Scanner:** Plug in any USB HID scanner and scan a tag — it automatically fills the box and adds the piece to the bill!
3. **Webcam Barcode/QR Scanner:** Click **`Camera Scan`** next to `Add` to scan directly with a laptop/phone camera (Chrome/Edge `BarcodeDetector` supported).
4. **Manual Quick-Test:** Type `ORN-RNG-0001` and press `Enter`, or click any item card on the left.
5. Toggle **Apply Old Gold Exchange Deduction**, choose payment mode (`UPI` / `CASH` / `CARD`), click **Complete Sale & Post Ledgers**, and open the printable **PDF Invoice**.

### Step 5: Orna SmartWeigh — Digital Scale & Automatic Tagging (`/smartweigh` & `/settings/hardware`)
1. Open **`/settings/hardware`** to show:
   - Pre-configured **Station `WS-01`** and **`Counter 1 Simulated Scale (SIM-600G)`**
   - **Protocol Tester** tab — test raw frames like `ST,GS,+12.450 g` or `OL,GS,+999.999 g`
   - **Calibration** tab — `CAL-TEST-001` (`PASS`, `0.0000g` deviation)
   - **Connecting a physical scale later:** Plug in your RS232/USB-to-Serial scale, click **Add Hardware Device**, enter COM port (`COM3`), baud rate (`9600` or `2400` from the scale manual), resolution, and tolerance.
2. Open **`/smartweigh`**:
   - Click **Simulate Dev Reading** (clearly flagged `SIMULATED_DEMO` — never pretends to be hardware!).
   - Enter stone weight, purity (`22K (916)`), optional HUID, and click **Save Measurement & Generate Jewellery Tag**.
   - Inspect the live **ZPL / TSPL thermal printer command payload** on the right, and test **Reprint** (increments reprint count in the audit log without duplicating stock!).

### Step 6: Karigar Directory, Tab-Aware AI Voice & Metal Ledger (`/manufacturing/karigars`)
1. On the **`Karigar List`** tab:
   - Notice the top button says **`AI Voice Add Karigar`**!
   - Click it and run: *"Add karigar Sureshbhai Soni phone 9825099887 specialty Bangles"* — OrnaAI adds the karigar directly and refreshes the table.
   - Show the **Edit** (pencil) and **Delete** (trash) icons on every karigar row.
2. Switch to the **`Issue / Return & Metal Ledger`** tab:
   - Notice the top button automatically switches to **`AI Voice Gold Issue`**!
   - Issue/return gold and verify the exact fine-gold calculation.

### Step 7: Production Orders (Add / Edit / Delete) & Job Cards (`/manufacturing/orders` & `/manufacturing/job-cards`)
1. Open **`/manufacturing/orders`** — see seeded order `PO-202612-0001` (`5x 22K Ladies Rings Batch`).
2. Click the **Edit (pencil)** icon to update title, priority, status, or due date, or the **Delete (trash)** icon to remove.
3. Click **Smart Production Plan Preview** to show deterministic gold requirements and karigar capacity ranking.
4. Open **`/manufacturing/board`** (Kanban) and **`/manufacturing/job-cards`** to see `JC-202612-0001` (3 days overdue) and `JC-202612-0002` (active in Setting).

### Step 8: Smart Worker Mode (`/worker`)
- Open **`/worker`** to show the touch-friendly 12-button kiosk (Scan Job Card, My Assigned Jobs, Record Weight, Receive/Return Gold, Start/Complete Work, Partial Completion, Upload Photo, My Labour, My Gold Balance, Speak to Orna AI).

### Step 9: AI Control Center & Proactive Workshop Watchdog (`/ai-center`)
1. Open **`/ai-center` → `AI Issue Resolver`**.
2. Show that AI automatically caught:
   - **`Overdue Job Card: JC-202612-0001 (3d late)`**
   - **`Free Karigar Available`** (`Dineshbhai Prajapati`, `Sureshbhai Makwana`, etc.)
   - Plus any gold balance drift, formula drift, weight mismatch, or invoice GST errors.
3. Click **`Auto-Resolve All Safe Issues`** to show audit-logged safe fixes and health score updates.

### Step 10: Roboflow Computer Vision & Quality Inspection (`/vision`)
1. Confirm top-right badge shows **`Roboflow Cloud: Authorized`** (powered by `https://serverless.roboflow.com` → `coco/36` with Bearer token auth).
2. Upload any jewellery photo or click **Use Webcam**:
   - **Run Roboflow Vision Check** (live cloud inference)
   - **Photo-to-Product Local Tags**
   - **Offline QC Pre-Check** (local brightness/contrast/sharpness check — zero data leaves device!)

---

## 4. Troubleshooting Quick Reference (If Anyone Gets Stuck)

| Issue | Fix |
|---|---|
| `npm run dev` says `DATABASE_URL is missing` | Verify `.env` has `KEY=VALUE` lines (no PowerShell script inside `.env`) |
| `Roboflow Cloud: Disabled` badge on `/vision` | Go to **Settings → Company & Modules** and turn **ON** `AI Features`, then refresh |
| Barcode scanner doesn't type into POS | Click inside the barcode box or press **`F2`**; USB scanners must be in Keyboard Wedge (HID) mode with Enter suffix |
| Scale not sending weight | Check COM port & baud rate in `/settings/hardware` and test a raw frame in **Protocol Tester** |
| Password forgotten for a staff user | Owner goes to **`/settings` → Users & Passwords → Reset Password** |
