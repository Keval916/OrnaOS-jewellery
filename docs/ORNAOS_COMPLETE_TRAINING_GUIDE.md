# OrnaOS — Complete Calculation & Operations Training Manual (ગુજરાતી + English)
**Company:** Nexovio Digital Solutions  
**Version:** Production 2027  
**Who should read this:** Showroom Owners, Workshop Managers, Accountants, Supervisors & Sales Staff

---

## 1. સૌથી પહેલો અને અગત્યનો નિયમ — Gross Weight vs Fine Gold (શુદ્ધ સોનું)

OrnaOS માં **બધા ledgers અને pending balances હંમેશા `Fine Gold` (24K = 100% શુદ્ધ સોનું)** માં ગણાય છે, જેથી `22K`, `18K`, `14K` અને `24K` બધું એક જ સરખા ત્રાજવે (accurate basis) સરખાવી શકાય.

### Formula:
```text
Fine Gold (g) = Gross Metal Weight (g) × Purity % ÷ 100
```

### Live Worked Examples:
| Purity | Purity % | Gross Weight | Calculation | Fine Gold (24K) |
|---|---:|---:|---|---:|
| **24K (999)** | 99.9% | 10.000 g | `10.000 × 99.9 ÷ 100` | **9.990 g** |
| **22K (916)** | 91.6% | 10.000 g | `10.000 × 91.6 ÷ 100` | **9.160 g** |
| **18K (750)** | 75.0% | 10.000 g | `10.000 × 75.0 ÷ 100` | **7.500 g** |
| **14K (585)** | 58.5% | 10.000 g | `10.000 × 58.5 ÷ 100` | **5.850 g** |

### Real Example (જેમ Karigar form માં થાય છે):
- ધારો કે **Pending Balance = `0.990 g` Fine** છે.
- જો તમે form માં **`22K (916)`** select કરીને **`0.990 g`** નાખો:
  - `0.990 × 0.916 =` **`0.9068 g` Fine**
  - બાકી વધે: `0.9904 − 0.9068 =` **`0.0836 g` (~`0.084 g` Fine)** ✅
- **જો `0.990 g` Fine પૂરેપૂરું clear કરવું હોય તો:**
  - **`24K (999)`** select કરીને **`0.990`** નાખો, **અથવા**
  - **`22K (916)`** select કરીને **`1.081 g`** નાખો (`1.081 × 0.916 = 0.990 g` fine).

---

## 2. Showroom Modules — Step-by-Step Calculation Guide

### 2.1 Live Bullion Rates (`/rates`)
- `24K (999)` rate નાખતા જ બાકીના purity rates આપોઆપ derive થાય છે (`22K = 91.6%`, `18K = 75%`, `14K = 58.5%`) અને આખા software (Catalogue, POS, Schemes, Gold Intelligence) માં live લાગુ પડે છે.

### 2.2 Product Catalogue (`/showroom/catalogue`) & Fast POS (`/showroom/pos`)
```text
Net Metal Weight (g) = Gross Weight (g) − Stone Weight (g)
Effective Weight (g) = Net Metal Weight × (1 + Wastage % ÷ 100)
Metal Value (₹)      = Effective Weight × Live Rate/g
Making Charge (₹)    = PER_GRAM (Net × rate) | FIXED (qty × amount) | PERCENTAGE (Metal × %)
Taxable Value (₹)    = Metal Value + Making Charge + Stone Charge
CGST (1.5%)          = Taxable × 1.5%
SGST (1.5%)          = Taxable × 1.5%
Grand Total (₹)      = Taxable + CGST + SGST (exact Decimal.js rounding to 2 decimals)
```

#### Worked Example (8g 22K Bangle @ ₹11,670/g, Making ₹500/g, Wastage 0%, GST 3%):
- Metal Value = `8 × 11,670` = **`₹93,360.00`**
- Making = `8 × 500` = **`₹4,000.00`**
- Taxable = `93,360 + 4,000` = **`₹97,360.00`**
- GST (3%) = `97,360 × 0.03` = **`₹2,920.80`** (`CGST ₹1,460.40 + SGST ₹1,460.40`)
- **Grand Total = `₹1,00,280.80`**

### 2.3 Custom Customer Price Rules (`/showroom/parties`)
Customer card પર optional rules set કરી શકાય છે:
- **Making Discount %** (e.g., `10%` off making)
- **Rate Adjustment (₹/g)** (e.g., `-₹50/g` VIP discount)
- **Making Override** (`PER_GRAM` / `FIXED` / `PERCENTAGE`)
- **Wastage Override %** & **GST Override %**
- આ rules **POS Billing** માં customer select કરતા જ આપોઆપ apply થાય છે.

### 2.4 Old Gold Exchange (`/showroom/exchange-repairs`)
```text
Net Purity %   = Melted Purity % − Deduction %   (max 100% strictly enforced)
Fine Gold (g)  = Gross Weight (g) × Net Purity % ÷ 100
Credit Value   = Fine Gold (g) × 24K Live Rate/g
```

### 2.5 Gold Savings Scheme `11+1` (`/showroom/schemes`)
```text
Total Paid (₹)     = Monthly Amount × Paid Installments
Remaining (₹)      = (Monthly Amount × Duration Months) − Total Paid
Bonus Amount (₹)   = Monthly Amount × Bonus Months
Maturity Value (₹) = (Monthly Amount × Duration Months) + Bonus Amount
```
- **Example:** `₹20,000/month × 11 months` (`₹2,20,000`) + `1 month bonus` (`₹20,000`) = **`₹2,40,000.00` Maturity**.

### 2.6 Rate Lock Booking & Jangad / Approval Memos (`/showroom/schemes`)
- **Rate Lock:** `Total Booked = Locked Rate/g × Booked Weight (g)`, `Balance Due = Total − Advance Paid`.
- **Jangad Memo:** Outside jewellery tracked by party, weight, purity, return due date, and `OVERDUE` alert.

### 2.7 Parties & Payments (`/showroom/parties`)
- **Customer Payment `IN`:** `Customer.balanceDue` decrements atomically inside `prisma.$transaction` + `FinancialLedger` entry + `AuditLog`.
- **Supplier Payment `OUT`:** `Supplier.balancePayable` decrements atomically + `FinancialLedger` + `AuditLog`.

---

## 3. Manufacturing / Workshop Modules — Step-by-Step Calculation Guide

*(Showroom-only Owners માટે આ બધા modules, `KARIGAR` scope, અને `3D CAD` 100% hidden/blocked રહે છે.)*

### 3.1 Karigar Directory & Metal Ledger (`/manufacturing/karigars`)
```text
Gold Issued (Fine)   = Sum of ALL IN entries (JOB_ISSUE)
Returned Ready (Fine)= Sum of ALL OUT entries (JOB_RETURN)
Dust / Scrap (Fine)  = Sum of ALL SCRAP entries
Expected Pending     = Issued − Returned − Scrap
Authoritative Bal.   = Karigar.goldBalanceFineG (updated atomically on every entry)
Diff                 = Authoritative Balance − Expected Pending
```
- **Negative Balance Blocked:** હવે કોઈપણ `OUT` entry જે `Pending Balance` ને `< 0` (minus) બનાવે, એને server **`400 Error`** થી block કરી દે છે.

### 3.2 Job Cards & Stage Transfers (`/manufacturing/job-cards` & `/manufacturing/board`)
```text
Pending Weight (g) = Issued (g) − Returned Ready (g) − Scrap Recovered (g)
Loss %             = (Issued − Returned − Scrap) ÷ Issued × 100
```
- જો `Loss % > Tolerance %` હોય → yellow/red warning flag.
- **`COMPLETED`** stage પર finished jewellery auto-stock થાય છે.

### 3.3 Raw Materials Vault (`/manufacturing/raw-materials`)
- **`unit === "GRAM"`** (e.g., 24K Bar, 22K Grain, Silver 999): **`Live Value = Stock Qty × Live Metal Rate/g`**.
- **`unit === "PIECE"` / `"CARAT"`** (e.g., Clasps, Screw Backs): **`Stock Value = Stock Qty × Avg Cost Per Unit`** (22K gold rateથી ગુણાતું નથી!).

### 3.4 Stone Store (`/stones` & `/showroom/stone-store`)
- Tracked in **Carats (`ct`)**, piece count, and **Weighted Average Cost / Carat (`Total Value ÷ Total Carats`)**.

---

## 4. OrnaBooks (Tally-Style Accounting) & Gold Intelligence

### 4.1 OrnaBooks (`/ornabooks`)
- **Double-Entry Rule:** Every approved voucher posts equal **`Debit (Dr) = Credit (Cr)`**.
- **Trial Balance:** Shows **`Balanced ✓ (Diff ₹0.00)`** when `Total Dr === Total Cr`.
- **GST Summary:** `Output GST (Sales)` vs `Input GST (Purchases)`.

### 4.2 Gold Intelligence (`/gold-intelligence`)
- **Showroom-only Owners:** Shows only **`Showroom Stock`** & **`Old Gold Exchange`**.
- **Manufacturing / Complete Owners:** Also shows **`Karigar Gold`**, **`Raw Gold Vault`**, and **`Dust & Scrap Recovery`**.

---

## 5. Diff, Shortage કે Error આવે તો ક્યાં જઈને કેવી રીતે Check & Fix કરવું?

| Symptom / Alert | શું અર્થ થાય? | ક્યાં જઈને Check કરવું | કેવી રીતે Fix કરવું |
|---|---|---|---|
| **Blinking `Check Diff` (Karigar)** | `Issued − Returned − Scrap ≠ Cached Balance` | **`/manufacturing/karigars`** → blinking badge પર **click** કરો | Popup માં 2 options: **(1) `Sync Balance from Ledger`** (1-click exact fix → `Diff: 0.0000 g`) અથવા **(2) `Go to Ledger & Highlight Fix Form`** (missing return/scrap entry નાખવા) |
| **`Cannot receive X g fine` (400 Error)** | `OUT` weight `Pending Balance` કરતાં વધારે છે | **`/manufacturing/karigars`** → `Issue / Return` tab | Error માં બતાવેલ **maximum allowed gross weight** સુધી જ entry નાખો (અથવા `24K (999)` select કરી exact fine weight નાખો) |
| **`Pending Balance` vs entered weight mismatch** | Form `Gross × Purity` માં હોય છે, Card `Fine (24K)` માં હોય છે | **`/manufacturing/karigars`** → `Purity` dropdown | `22K (916)` પર `0.990 g` = `0.9068 g fine`. Exact fine clear કરવા `24K` select કરો |
| **`SHORTAGE` (Red card on Gold Intelligence)** | `Gold Issued / Out > Gold Received (IN)` (e.g., opening stock missing) | **`/gold-intelligence`** | Opening stock / supplier purchase / return entry તપાસો; physical count confirm કરી entry post કરો |
| **Karigar `Overdue` badge** | Job Card `dueDate` વીતી ગઈ છે | **`/manufacturing/board`** અથવા **`/manufacturing/intelligence`** | Karigar સાથે follow-up કરી stage update કરો |
| **Trial Balance `Diff Found`** | Voucher Dr ≠ Cr | **`/ornabooks`** → Day Book & Checklist | Unapproved/incomplete voucher તપાસી approve/reverse કરો |
| **Low Stock Alert** | `stockQty ≤ reorderLevel` | **`/showroom/catalogue`** | Purchase / Production Order બનાવો |
| **Clean Close `BLOCKED`** | Untracked SKU, pending tray, or open obligation | **`/movement-control`** | Open obligation scan/close કરો |
| **AI Voice says `Browser Fallback`** | `GEMINI_API_KEY` missing / quota / license | Vercel Env Vars (`GEMINI_API_KEY`) | Key save કરી Redeploy કરો |

---

## 6. Real Customer ને આપતા પહેલા 5 Golden Rules
1. હંમેશા **Fresh Clean Company** બનાવો (`/superadmin`) — sample `Populate` buttons ક્યારેય real customer પર ન દબાવો.
2. **Day-1 Opening Setup:** સાચા live rates (`24K/22K/18K/14K/Silver`), opening gold/cash/stock, અને real staff roles set કરો.
3. **7–15 દિવસ Parallel Run** કરો (જૂના ચોપડા/Excel સાથે compare કરો).
4. દરેક physical handover **scale + barcode/RFID scan** સાથે જ કરો.
5. **Owner / Accountant / Superadmin** સિવાય કોઈને `/ornabooks`, `/accounts`, કે `/bi/*` access ન આપો.
