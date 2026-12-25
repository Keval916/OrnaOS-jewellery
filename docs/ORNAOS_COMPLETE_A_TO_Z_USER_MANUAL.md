# OrnaOS — Complete A-to-Z Software User Manual
**Powered by Nexovio Digital Solutions**

This manual explains **every single menu, button, and workflow** inside OrnaOS in simple, everyday language — from **Dashboard** (first menu) to **Hardware & Scales** (last menu). No technical knowledge is required.

> **Security Tip:** Keep your owner login password private. Never share it inside screenshots or documents.

---

## How OrnaOS Works in 60 Seconds (The Big Picture)

OrnaOS runs **two connected sides** of a jewellery business inside one app:

1. **Showroom & Sales** — Buying stock, tagging barcodes, setting daily gold rates, selling to customers (POS Billing), GST PDF invoices, WhatsApp sharing, Old Gold Exchange, Repairs, 11+1 Gold Schemes, Rate Lock, Loyalty, and Accounts.
2. **Manufacturing & Workshop** — Turning raw gold into finished jewellery using Production Orders, QR Job Cards, Karigar metal accounts, stage tracking, wastage monitoring, 3D CAD designs, and vendor outsourcing.

**Daily Flow:**
- **Morning:** Check **Gold & Silver Rates** → check **Dashboard** alerts → open **Vault Register**.
- **During the Day:** Tag new jewellery in **Product Catalogue** / **SmartWeigh** → bill customers in **POS Billing** → send PDF/WhatsApp → track workshop jobs in **Job Cards** & **Production Board**.
- **Evening:** Record shop expenses in **Accounts & Cashbook** → close **Daily Vault Register** → download Excel reports if needed.

---

# PART 1: CORE & AI MENUS

## 1. Dashboard (`/`)
**What it is for:** Your live business control screen — shows today's health at a glance.

**What you see:**
- **Live Gold & Silver Rates Bar:** Current 24K, 22K, 18K, 14K & Silver rates. Click **Update Rates** anytime.
- **Today's Sales:** Total invoice value and count for today.
- **Showroom Inventory:** Total SKU count and low-stock alert count.
- **Active Job Cards & Gold with Karigars:** Exact fine gold (`24K equivalent`) and gross gold currently issued out to karigars.
- **AI & Alerts Queue:** Combined count of active alerts (free karigars, overdue jobs, low stock) and pending AI confirmations.
- **Sales Revenue Chart:** Switch between `7 Days`, `Monthly`, `3 Months`, `6 Months`, and `Yearly`.
- **Karigar Gold Custody & Stage Pipeline Charts:** Shows which karigar holds how much gold and how many jobs sit at each workshop stage.

**How to use it:**
1. Check **Dashboard** first every morning.
2. If you see overdue job alerts or free karigars, click **Open AI Issue Resolver**.
3. Use top quick buttons (`Open POS Billing`, `3D CAD Studio`, `Production Board`, `Vision QC`) to jump straight into work.

---

## 2. Powerful Features (`/features`)
**What it is for:** A clean showcase directory of all 18 core capabilities inside OrnaOS (ideal when giving customer demos).

**How to use it:**
1. Open `/features` during a demo.
2. Walk the customer through each feature card and click into the live module directly.

---

## 3. SmartWeigh Tagging (`/smartweigh`)
**What it is for:** Weighing jewellery accurately (from a connected digital scale, manual entry, or simulated dev mode) and printing **single or multi-tag Barcode & QR labels**.

**Step-by-Step Workflow:**
1. Select the **Category** (Ring, Necklace, Bangle, etc.) and enter the **Item Name**.
2. Place the item on the connected digital scale (or enter weight in Manual Mode; use **Simulate Dev Reading** only for testing).
3. Enter **Stone / Non-Metal weight** (if any) and choose verified **Purity** (`22K (916)`, `18K (750)`, etc.).
4. OrnaOS automatically calculates **Net Metal Weight**, **Fine Gold Equivalent**, and **Estimated Valuation**.
5. Optionally enter the 6-character **HUID** hallmark code.
6. Click **Save Measurement & Generate Jewellery Tag**.
7. On the right panel, preview the **real scannable Code128 barcode + QR code**.
8. Click **Print**, **Copy**, or download `.zpl` / `.tspl` for thermal printers (Zebra/TSC).
9. **Multi-Tag Printing:** Select multiple rows in **Recent Tagged Inventory** and click **Print Selected (N)** for a 3-column tag sheet!

> **Important:** OrnaOS never fabricates a weight when a physical scale is disconnected. Hardware, Manual, and Simulated readings are always labeled separately.

---

## 4. Smart Worker Mode (`/worker`)
**What it is for:** A simplified, touch-friendly screen built specifically for **Karigars / Workshop Workers** on phones or tablets.

**What a karigar can do:**
- Scan their **QR Job Card**.
- View **only their own assigned jobs** (zero access to other karigars' gold, sales, or reports).
- Receive gold, record weight, start work, complete stages, upload photos, and check their own balance.

---

## 5. Gold & Silver Rates (`/rates`)
**What it is for:** Setting the daily metal rates used automatically across **POS Billing**, **Product Catalogue**, **Old Gold Exchange**, and **Production Order estimates**.

**Step-by-Step:**
1. Open **Gold & Silver Rates**.
2. Enter today's rate per gram for `24K (999)`, `22K (916)`, `18K (750)`, `14K (585)`, `Silver 999`, `Silver 925` (or click **Sync Ahmedabad Live** where available).
3. Save — all selling prices across the software immediately recalculate.

---

## 6. Roboflow Vision & QC (`/vision`)
**What it is for:** Checking jewellery photos using computer vision **before hallmarking or tagging**.

**Two Built-In Local Tools (work immediately, zero internet needed):**
1. **Photo-to-Product Local Tags:** Suggests product name, category, metal tone (`Yellow Gold Tone`, `Rose Gold Tone`, `White / Silver Tone`), accent gemstone colors, style tags, and runs a **SHA-256 duplicate image check**.
2. **Offline QC Pre-Check:** Runs 100% inside your browser to measure **Brightness**, **Contrast**, **Sharpness/Blur**, and **Glare %** so workers know if a photo is clear enough (`PASS` / `REVIEW`).

**Roboflow Cloud Modes:**
- Supports `Jewellery Classification`, `Component Detection`, `Quality Inspection (QC)`, and `Production Tray Counting`.
- **Honest Limit:** Photos NEVER confirm real physical weight, karat purity, HUID hallmarking, or gemstone authenticity. Always weigh and verify physically.

---

## 7. AI Control Center (`/ai-center`)
**What it is for:** Your AI automation hub, alert resolver, and approval queue.

**Tabs Inside:**
- **AI Issue Resolver:** Scans karigar balances, job card gold formulas, overdue jobs, and free karigars. Shows a **System Health Score (/100)** and lets you run safe auto-fixes or open records directly.
- **Pending & Alerts:** Shows `Pending Confirmations` (AI drafts waiting for owner approval) and `Active Business Alerts` (low stock, free karigars, overdue jobs).
- **Inventory & Sales Intelligence:** Smart suggestions for restocking and pricing.
- **Automation Settings:** Turn background rules on/off (such as karigar wastage alerts).
- **Execution Logs:** Full history of every automation run.

> **Note:** If local Ollama AI is not installed on your PC, the card shows `Offline / Fallback Active`. All core software calculations, OCR, and rule-based resolvers continue working 100%.

---

# PART 2: SHOWROOM & SALES MENUS

## 8. POS Billing (`/showroom/pos`)
**What it is for:** Creating a customer GST sales bill in **4 simple steps** using a barcode scanner, webcam, or quick click.

**4-Step Checkout Flow:**
1. **STEP 1 — Add Jewellery:** Scan barcode/QR with a USB scanner (`F2` focuses scanner), click **Camera**, or click any in-stock product card.
2. **STEP 2 — Customer & Exchange:** Choose a saved customer (or leave as Walk-in Customer). Optionally check **Apply Old Gold Exchange** and enter gross weight, purity %, and deduction % — live 24K rate deducts automatically!
3. **STEP 3 — Check Bill & GST:** Verify **Taxable Subtotal**, **CGST (1.5%) + SGST (1.5%)**, optional **Discount (₹)**, and **Grand Total**.
4. **STEP 4 — Pay & Print PDF:** Select payment mode (`UPI`, `Cash`, `Card`, `Bank Transfer`), click **Fill Full** (or enter partial payment), and click **Create Bill & Save Invoice**.

**After Saving:** Click **Print Invoice PDF** (uses your custom logo & template!) or click the **green WhatsApp icon** to send the bill straight to the customer.

---

## 9. Product Catalogue (`/showroom/catalogue`)
**What it is for:** Managing every jewellery item in your showroom — photos, weights, purity, making charges, HUID, tray location, stock quantity, and barcode/QR tags.

**3-Step Workflow:**
1. Click **+ Add Product** → upload photo (optional; works offline & on Vercel) → enter **Name**, **Category**, **Purity**, **Gross Weight**, **Stone Weight**, **Making Charges**, **Stock Qty**, and **Tray Location**.
2. Click **AI Auto-Fill Making & Price** if you want suggested making charges calculated automatically from live gold rates.
3. Click **Save Product & Generate Barcode** → product gets a unique SKU (`ORN-...`) and immediately appears in **POS Billing** and **Dashboard Inventory**.

**Actions on Each Card:** `Edit`, `Delete` (blocked if linked to existing invoices), and `Label` (view/print Code128 Barcode & QR PDF).

---

## 10. Sales & Returns (`/showroom/sales`)
**What it is for:** Viewing all completed sales invoices, printing GST PDF bills, sending bills on WhatsApp, and processing audited customer returns.

**How to use:**
- **PDF Button:** Opens the exact overlap-free GST Tax Invoice PDF with your showroom logo and chosen template.
- **WhatsApp Icon (green logo only):** Opens WhatsApp pre-filled with the customer's invoice summary & balance due.
- **Return Button:** Record a customer return/exchange with reason, refund amount, mode, and optional **Restock** checkbox.

---

## 11. Purchases & OCR (`/showroom/purchases`)
**What it is for:** Recording jewellery or raw metal purchases from suppliers.

**How to use:**
1. Upload a supplier bill photo for **Local Tesseract OCR** text extraction (or type manually).
2. Enter supplier, items, weights, total amount, and paid amount.
3. Save — payable balance automatically updates in **Accounts** and **Customers & Suppliers**.

---

## 12. Old Gold & Repairs (`/showroom/exchange-repairs`)
**What it is for:** Managing standalone **Old Gold Purchase / Exchange** vouchers and **Customer Repair Orders**.

**How to use:**
- **Old Gold:** Enter gross weight, tested purity %, melting deduction %, and rate — exact fine gold equivalent and payout value are calculated automatically.
- **Repairs:** Log item received, repair work needed, expected delivery date, and status (`RECEIVED` → `IN_REPAIR` → `READY` → `DELIVERED`).

---

## 13. Customers & Suppliers (`/showroom/parties`)
**What it is for:** Your complete customer CRM and supplier contact directory.

**How to use:**
- Add/edit customers with phone, GSTIN, PAN, city, and address.
- Track customer **Balance Due** and supplier **Payable Amount / Metal Payable**.

---

## 14. Schemes, Memos & Vault (`/showroom/schemes`)
**What it is for:** Four essential Indian jeweller workflows in one unified hub:

1. **11+1 Gold Savings Schemes:** Enroll customers in monthly instalment plans, record payments, track bonus month maturity value, and send **WhatsApp reminders**.
2. **Rate Lock & Advance Booking:** Customer pays an advance to lock today's gold rate for a fixed number of days with automatic expiry tracking.
3. **Approval / Memo Tracking:** Track jewellery given out on approval (to customers or wholesalers) with return deadline reminders (`ON_APPROVAL` → `RETURNED` / `CONVERTED_TO_SALE`).
4. **Daily Vault Register & Stock Audit:** Record daily opening/closing gold & cash counts, who opened/closed the locker, and automatic variance calculation.

---

## 15. Enterprise Hub (`/enterprise`)
**What it is for:** Six advanced multi-branch & compliance tools inside one tabbed workspace:

1. **E-Invoice / EWB:** Quick-fill from any recent invoice, calculate exact **CGST / SGST / IGST (inter-state)**, add transporter/vehicle/KM, E-Way Bill No, IRN No, and Ack No, and download **NIC INV-01 / E-Way Bill `.json`** for GST portal upload.
   - **About the GSP Notice:** *"Live IRN signing requires approved GSP credentials (`GSP_API_KEY` / `GSP_CLIENT_ID`)."* This is normal — not an error. Upload the downloaded `.json` free on `einvoice1.gst.gov.in`, then paste the returned IRN/Ack numbers back into OrnaOS if desired.
2. **Sales Targets:** Set monthly or custom-period target amounts per salesperson (auto-syncs `YYYY-MM` label), `% commission`, flat per-invoice incentive, and bonus threshold. Shows live achievement % and exact payout breakdown (`% Comm + Flat + Bonus`) from real `SaleInvoice` totals.
3. **Loyalty & Birthdays:** Earn/redeem customer loyalty points (with append-only history and **over-redemption protection** — cannot redeem more points than the customer holds), save birthdays & anniversaries, and send **1-click WhatsApp wishes** (green icon) for events in the next 30 days.
4. **Vendor Outsourcing:** Create job challans for external vendors (`PLATING`, `SETTING`, `CAD`, `POLISHING`, `ENGRAVING`, `HALLMARK_PREP`). Click **Receive Weight** to enter the **actual scale-verified received weight (`g`)** — OrnaOS calculates exact `processLossG = weightSentG - weightReceivedG` and tracks payable labour (`SENT` → `RECEIVED` → `SETTLED`).
5. **Branch Transfers:** Create multiple branches and dispatch inter-branch stock transfer challans with **Qty**, **Gross Wt**, and **Net Wt** (`DISPATCHED` → `RECEIVED` or `CANCELLED`).
6. **RFID Tagging:** Use the **Quick fill from in-stock product** dropdown (leave EPC blank to auto-generate or scan a real RFID sticker's EPC). In **Batch Counter Audit Scan**, scan tags with any USB/Bluetooth HID keyboard-wedge UHF reader and click **Run Counter Audit** to see exact **Found count**, **Missing Tags (`SKU + EPC`)**, and **Extra/Unknown EPCs**.
   - **About the RFID Hardware Notice:** *"Live multi-antenna portal reading requires connected UHF RFID reader hardware."* This is normal — plug-and-play USB/Bluetooth HID gun/pad readers work immediately with zero setup. Only automated walk-through doorway portals need dedicated multi-antenna hardware.

---

## 16. Showroom Reports (`/showroom/reports`)
**What it is for:** Downloading exact-decimal Excel (`.xlsx`) reports for your showroom & CA.

**Available Reports:**
- **Sales & Invoices Report** (with totals row)
- **Accountant GST Summary** (exact `CGST 1.5%` + `SGST 1.5%` split)
- **Stock & Weight Report** (current inventory snapshot)

Choose any preset (`Today`, `7D`, `1M`, `3M`, `6M`, `1Y`, `3Y`, `All Time`) or **custom `From` / `To` dates**.

---

# PART 3: MANUFACTURING & WORKSHOP MENUS

## 17. Workshop Overview (`/manufacturing`)
**What it is for:** Live summary dashboard of your jewellery factory — active orders, WIP gold weight, overdue job cards, and stage counts.

---

## 18. Production Orders (`/manufacturing/orders`)
**What it is for:** Planning a batch of jewellery to manufacture and automatically issuing a Job Card with gold to a Karigar.

**Step-by-Step:**
1. Enter Order Title (e.g., `25x 22K Ladies Rings`), Category, Purity, Qty, and Target Piece Weight (g).
2. Click **Smart Plan** to auto-calculate total gold needed (with allowance), live metal cost, estimated delivery date, and best available karigar.
3. Click **+ Create Order & Job Card** → creates the Order, generates the QR Job Card, and posts the gold issue to the karigar's ledger!
4. **Why can't some orders be deleted?** If a production order has job cards with **issued gold (`> 0g`)**, OrnaOS blocks deletion for safety so gold can never disappear silently from your fine-metal ledger. Return/close the issued gold first before deleting.

---

## 19. Job Cards & Scan (`/manufacturing/job-cards`)
**What it is for:** Every batch travels through the workshop with its own **QR Job Card**.

**How to use:**
- Scan the job card QR code (or search) to open it.
- Print the **Job Card PDF** for the workshop tray.
- Record **Stage Weight In / Out / Scrap** as the piece moves through `CASTING` → `FILING` → `STONE_SETTING` → `POLISHING` → `QUALITY_CHECK` → `COMPLETED`.
- *Security:* `KARIGAR` users only see **their own** assigned job cards.

---

## 20. Production Board (`/manufacturing/board`)
**What it is for:** A visual Kanban board showing every active job card grouped by stage (`CASTING`, `FILING`, `STONE_SETTING`, `POLISHING`, `QUALITY_CHECK`, `COMPLETED`).

**How to use:** Drag/move cards between stages to update workshop progress live. Owners/Supervisors see all jobs; Karigars see only their own.

---

## 21. Karigars & Gold Ledger (`/manufacturing/karigars`)
**What it is for:** Managing your goldsmiths/karigars, their specialties, wastage allowances, labour rates, and exact **fine-gold digital passbook**.

**How to use:**
- Add/edit/deactivate karigars (`KAR-001`, etc.).
- Issue gold or receive finished product/scrap with automatic purity conversion to `24K fine equivalent`.
- Monitor each karigar's **live fine gold balance** so you always know who holds how much metal.

---

## 22. Gold & Profit Hub (`/manufacturing/intelligence`)
**What it is for:** Advanced gold reconciliation, wastage variance checks, and manufacturing profit simulation using exact-decimal math.

---

## 23. Raw Materials & Scrap (`/manufacturing/raw-materials`)
**What it is for:** Tracking raw gold bars, alloys, loose stones/diamonds, scrap recovery, dust collection, and refinery balances.

---

## 24. 3D CAD & Designs (`/manufacturing/designs`)
**What it is for:** Parametric 3D jewellery design studio with interactive Three.js preview (rings, bands, pendants, earrings), dimensions, target weight, and STL export.

*Access Control:* Owners can enable or disable **3D CAD access** per employee/karigar in **Settings**.

---

## 25. Manufacturing Reports (`/manufacturing/reports`)
**What it is for:** Viewing live on-screen sheets AND downloading Excel (`.xlsx`) reports using **any custom `From` / `To` dates** or presets (`Today` to `All Time`).

**3 Live Tabbed Sheets:**
1. **Karigar Work Report:** Ranked leaderboard showing who completed the most pieces, fastest turnaround speed (`d/job`), issued/returned/scrap/variance gold, and current gold held — great for fair increment reviews!
2. **Production & Variance Sheet:** Every job card with order no, karigar, stage, qty, issued, returned, scrap, fine variance, and totals footer.
3. **Gold & Silver Metal Ledger:** Summary strip (`Entries`, `Fine IN`, `Fine OUT`, `Net Fine Balance`) + full append-only metal movement table.

---

# PART 4: ADMINISTRATION MENUS

## 26. Accounts & Cashbook (`/accounts`)
**What it is for:** Simple daily cashbook, shop expense tracking, GST summary for your CA, and activity audit log.

**3-Step Daily Flow:**
1. **Add Daily Money Entry:** Click a 1-click quick preset (`Shop Rent`, `Staff Salary`, `Electricity Bill`, `Hallmarking Fee`, `Customer Payment In`, `Tea / Misc Expense`), enter the amount, and click **Save Entry to Cashbook**.
2. **Filter & Check Totals:** In **Recent Entries (Cashbook)**, filter **Month-wise** or by **custom `From` / `To` Dates** to see **Total Money In**, **Total Money Out**, and **Net Cashflow**.
3. **Owner-Only Edit:** Owners can click **Edit** on any cashbook entry to fix category, type, amount, or note — every change is automatically recorded in **Activity Log** for full safety.
4. **Export:** Download **Money CSV**, **Gold CSV**, or jump to **Date-Wise Excel Reports**.

---

## 27. Settings & Roles (`/settings`)
**What it is for:** Owner Super Admin control center for your business profile, employee accounts, permissions, backups, and security audit logs.

**What you manage here:**
- **Users & Roles:** Add, edit, deactivate, or reset passwords for `OWNER`, `MANAGER`, `SUPERVISOR`, `SALESPERSON`, `ACCOUNTANT`, and `KARIGAR`.
- **Granular Access Control:** Toggle `Showroom`, `Manufacturing`, `3D CAD Design`, and **exact allowed sidebar tabs** per karigar so workers only see what they need.
- **Company Profile & Modules:** Company name, tagline, GSTIN, phone, address, metal variance tolerance %, default GST %, and module switches.
- **PDF Invoice Branding:** Upload your **company logo (PNG/JPG)**, pick one of the **4 template styles**, and open the **Full PDF Designer**.
- **Backups & Audit Trail:** Run manual database backups and review security logs.

---

## 28. Custom PDF Invoice Designer (`/settings/pdf-designer`)
**What it is for:** Designing the exact look of every GST tax invoice PDF with a **live full-page A4 preview**.

**What you can customize:**
- **4 Templates:** `Royal Gold`, `Modern Indigo`, `Boutique Luxe`, `Classic Minimal`.
- **Own Logo Upload & Position:** `LEFT`, `CENTER`, or `RIGHT` (always crisp, never overlaps).
- **Colors:** Custom **Primary Color** and **Accent / Gold Color** pickers.
- **Custom Text:** Invoice Title (e.g., `GST TAX INVOICE` / `CASH MEMO`), Authorized Signatory label, Footer / Terms & Conditions.
- **Show / Hide Toggles:** Logo, Outer Border Frame, Verification QR Code, Amount in Words, Total Metal Weight, Signature Lines, Tagline, and Address & GSTIN.
- Click **Save PDF Design** — every invoice printed from **POS Billing** or **Sales & Returns** uses your exact saved layout automatically!

---

## 29. Hardware & Scales (`/settings/hardware`)
**What it is for:** Connecting compatible digital weighing scales, barcode scanners, thermal label printers, and optional XRF gold-testing instruments.

**How to set up a weighing scale:**
1. Open **Hardware & Scales**.
2. Click **Add Device** → choose connection type (`RS232 Serial`, `USB-to-Serial`, `USB HID`, `Bluetooth`, `TCP/IP`, or `Simulated Dev`).
3. Configure COM port, baud rate, data bits, stop bits, parity, and stability sample count using your scale's manufacturer manual.
4. Click **Test Connection** to see raw device output and parsed weight.
5. Assign the device to a **Weighing Station** (branch & department) and log **Calibration Records**.
6. If a scale is ever disconnected, authorized staff can still use **Manual Entry** inside **SmartWeigh Tagging** — OrnaOS never invents fake weights.

---

# Role Permissions Quick Reference

| Role | What They Can Access |
|---|---|
| **OWNER** | Full access to everything: Showroom, Manufacturing, Accounts, Settings, Roles, PDF Designer, Hardware, Cashbook Editing, Reports. |
| **MANAGER** | Showroom + Manufacturing operations, reports, targets, and approvals (no Settings/Role admin). |
| **SUPERVISOR** | Workshop floor management: Production Orders, Job Cards, Production Board, Karigars. |
| **SALESPERSON** | Showroom counter: POS Billing, Catalogue, Customers, Schemes, Old Gold & Repairs. |
| **ACCOUNTANT** | Accounts & Cashbook, GST summaries, Date-wise Excel/CSV reports. |
| **KARIGAR** | Strictly least-privilege: **Only their own assigned jobs** (plus optional tabs like `3D CAD` ONLY if Owner turns them on in Settings). Never sees other karigars' gold, sales, or company reports. |

---

# Understanding Built-In Notices, Warnings & Safety Rules

Many notices inside OrnaOS are **intentional safety explanations — NOT bugs**. Share this table with customers during demos:

| Notice / Warning Seen in Software | What It Actually Means (Plain English) | What the Customer Should Do |
|---|---|---|
| **"Live IRN signing requires approved GSP credentials (`GSP_API_KEY` / `GSP_CLIENT_ID`)."** | Only India's GST Portal (NIC) or an approved paid GSP provider can legally sign a live IRN. | Download the free **NIC INV-01 `.json`** from OrnaOS and upload it directly at `einvoice1.gst.gov.in`. |
| **"Live multi-antenna portal reading requires connected UHF RFID reader hardware."** | Browsers cannot talk wirelessly to industrial doorway/ceiling RFID portals without hardware. | Any **USB/Bluetooth HID keyboard-wedge RFID reader** (or manual EPC entry) works immediately in the audit box. |
| **"Ollama Local AI: Offline / Fallback Active"** | Local AI LLM server (Ollama) is not installed on the current PC/cloud host. | Nothing is broken! All calculations, OCR (`Tesseract`), rule-based Issue Resolver, and Vision QC work normally. |
| **"Cannot delete PO-...: has job cards with issued gold."** | Gold safety rule: prevents issued gold from disappearing silently out of your fine-metal ledger. | Return/close the issued gold on its job card(s) first, then delete if still needed. |
| **"Visual photo hints only — never infers weight, purity, or authenticity."** | Camera photos cannot physically weigh gold or verify 916/22K purity or HUID hallmarks. | Use **Vision QC** for category tags, blur/lighting check & duplicate detection. Always weigh on a scale and verify purity physically. |
| **`HARDWARE_SCALE` / `MANUAL_ENTRY` / `SIMULATED_DEMO` badge in SmartWeigh** | Audit transparency: clearly labels whether a weight came from a real scale, manual typing, or dev demo mode. | Use real scale or authorized manual entry for commercial billing. Never use simulated readings on real customer bills. |
| **Insufficient loyalty points error on Redeem** | Prevents negative loyalty balances or accidental over-redemption. | Check the customer's current points balance before redeeming. |

---

# Quick FAQ

- **Why does "Production Order" block delete?** Because gold is already issued on its job card(s). Return/close the gold first so your fine-metal ledger stays 100% honest.
- **Does my company logo appear on every PDF invoice?** Yes — upload it once in **Settings → Company** (or `/settings/pdf-designer`) and click Save.
- **Can I add products with photos on both localhost and Vercel?** Yes — photo uploads automatically fall back to compact database storage on Vercel's read-only filesystem.
- **Can I filter Accounts & Cashbook month-wise or date-wise and edit mistakes?** Yes — in **Accounts → Recent Entries (Cashbook)**, use the Month picker or custom `From` / `To` dates to see exact **Total Money In**, **Total Money Out**, and **Net Cashflow**. Owners can click **Edit** on any entry (automatically saved in **Activity Log**).
- **What happens if internet goes down?** Core weighing, barcode generation, billing math, and offline QC pre-check run locally. For full offline desktop use with local PostgreSQL, install the OrnaOS Desktop / PWA app.
- **Do photos prove gold purity or weight?** No. Visual AI (`Roboflow Vision & QC`) assists with category tagging, color hints, blur/lighting checks, and duplicate detection only. Always verify weight on a scale and purity with proper testing.
