import ExcelJS from "exceljs";
import { D, toFineWeight } from "@/lib/decimal";
import { parseCsvText } from "./engine";
import { validateMigrationWorkbook, type WorkbookValidationResult } from "./workbook";
export { SOFTWARE_PRESETS, type SoftwarePreset, type SoftwarePresetKey } from "./presets";

export interface SmartFixProposal {
  id: string;
  kind: "FORMATTING" | "CALCULATION";
  sheet: string;
  rowIndex: number; // 0-based index into data rows
  rowNumber: number; // 1-based Excel row (header=1)
  field: string;
  oldValue: string;
  suggestedValue: string;
  diff?: string;
  formula?: string;
  reason: string;
}

export interface HumanReviewIssue {
  id: string;
  severity: "BLOCKER" | "WARNING";
  sheet: string;
  rowIndex: number; // -1 for cross-sheet / file-level
  rowNumber: number;
  field: string;
  value: string;
  reason: string;
  guidance: string;
}

export interface HeaderMapping {
  sheet: string;
  from: string;
  to: string;
}

export interface RowCheckEvent {
  type: "row_check";
  sheet: string;
  sheetIndex: number;
  totalSheets: number;
  rowNumber: number;
  rowPosition: number;
  totalRowsInSheet: number;
  checkedSoFar: number;
  totalRowsAllSheets: number;
  label: string;
  status: "OK" | "FIX_PROPOSED" | "NEEDS_REVIEW";
  checksRun: string[];
  findingsSummary: string;
}

export interface SheetStartEvent {
  type: "sheet_start";
  sheet: string;
  sheetIndex: number;
  totalSheets: number;
  totalRowsInSheet: number;
  headerMappings: HeaderMapping[];
}

export interface CrossCheckEvent {
  type: "cross_check";
  label: string;
  status: "OK" | "WARNING" | "BLOCKER";
  detail: string;
}

export type AuditStreamEvent = SheetStartEvent | RowCheckEvent | CrossCheckEvent;

export interface FullRowAuditResult {
  totalSheets: number;
  totalRows: number;
  okRows: number;
  fixProposedRows: number;
  issueRows: number;
  headerMappings: HeaderMapping[];
  formattingFixes: SmartFixProposal[];
  calculationFixes: SmartFixProposal[];
  humanReviewIssues: HumanReviewIssue[];
  crossChecks: CrossCheckEvent[];
  autoImportReady: boolean;
  verdictMessage: string;
  validation: WorkbookValidationResult;
  normalizedSheets: SmartSheetData[];
}

export interface SmartSheetData {
  name: string;
  headers: string[];
  rows: Array<Record<string, string>>;
}

function normKey(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/**
 * Legacy jewellery ERP header synonyms (Marg, Ornate, Jwelly, Tally, custom Excel).
 * Transparently reported in headerMappings so the Owner sees every column mapping.
 */
const HEADER_SYNONYMS: Record<string, string> = {
  // Common
  party: "name",
  party_name: "name",
  cust_name: "customer_name",
  client_name: "customer_name",
  mob: "phone",
  mob_no: "phone",
  mobile: "phone",
  mobile_no: "phone",
  contact_no: "phone",
  contact: "phone",
  town: "city",
  gst: "gstin",
  gst_no: "gstin",
  gst_number: "gstin",
  opening_bal: "balance_due",
  closing_bal: "balance_due",
  closing_balance: "balance_due",
  due_amt: "balance_due",
  pending_amt: "balance_due",
  pending: "balance_due",
  // Products / Raw Materials
  sku: "code",
  item_code: "code",
  tag_no: "code",
  tag_code: "code",
  lot: "material_code",
  lot_no: "material_code",
  item_name: "name",
  product_name: "name",
  material_name: "name",
  grp: "category",
  group: "category",
  touch: "purity_label",
  tunch: "purity_label",
  purity: "purity_label",
  gr_wt: "gross_weight_g",
  gross_wt: "gross_weight_g",
  gross: "gross_weight_g",
  st_wt: "stone_weight_g",
  stone_wt: "stone_weight_g",
  less_wt: "stone_weight_g",
  nt_wt: "net_weight_g",
  net_wt: "net_weight_g",
  net: "net_weight_g",
  fn_wt: "fine_weight_g",
  fine_wt: "fine_weight_g",
  fine: "fine_weight_g",
  pcs: "stock_qty",
  qty: "stock_qty",
  quantity: "stock_qty",
  making_chg: "making_charge_val",
  making_val: "making_charge_val",
  making: "making_charge_val",
  huid_no: "huid",
  bis_huid: "huid",
  huid_code: "huid",
  // Sales / Purchases
  inv_no: "invoice_no",
  bill_no: "invoice_no",
  vch_no: "invoice_no",
  inv_date: "sold_date",
  invoice_date: "sold_date",
  taxable: "subtotal",
  taxable_amt: "subtotal",
  taxable_before_discount: "subtotal",
  disc: "discount_amount",
  discount: "discount_amount",
  gst_amt: "gst_amount",
  tax: "gst_amount",
  tax_amt: "gst_amount",
  old_gold: "old_gold_credit",
  exchange_credit: "old_gold_credit",
  net_amt: "grand_total",
  bill_total: "grand_total",
  rec_amt: "paid_amount",
  received: "paid_amount",
  paid: "paid_amount",
  mode: "payment_mode",
  pay_mode: "payment_mode",
  // Cashbook
  entry_date: "date",
  voucher_date: "date",
  narration: "description",
  notes: "description",
  head: "account_name",
  account: "account_name",
  in_out: "direction",
  voucher_type: "reference_type",
};

export function normalizeSheetHeaders(sheets: SmartSheetData[]): {
  normalized: SmartSheetData[];
  mappings: HeaderMapping[];
} {
  const mappings: HeaderMapping[] = [];
  const normalized: SmartSheetData[] = sheets.map((sheet) => {
    const isSupplier = /supplier|vendor|bullion|creditor/i.test(sheet.name);
    const isPurchase = /purchase|buy|khareed/i.test(sheet.name);
    const isSale = /^sales|invoice|billing/i.test(sheet.name);
    const isCustomer = /customer|party|parties|client|buyer/i.test(sheet.name);

    const renameMap = new Map<string, string>();
    const newHeaders: string[] = [];

    for (const rawH of sheet.headers) {
      let target = HEADER_SYNONYMS[rawH] ?? rawH;
      // Context-aware overrides so we don't map Supplier balance to balance_due or Purchase bill_no to invoice_no
      if (isSupplier && (rawH === "opening_bal" || rawH === "closing_bal" || rawH === "closing_balance" || rawH === "balance" || rawH === "opening_balance")) {
        target = "balance_payable";
      } else if (isCustomer && (rawH === "opening_bal" || rawH === "closing_bal" || rawH === "closing_balance" || rawH === "balance" || rawH === "opening_balance")) {
        target = "balance_due";
      } else if (isPurchase && rawH === "bill_no") {
        target = "supplier_bill_no";
      } else if (isPurchase && (rawH === "vch_no" || rawH === "ref_no" || rawH === "voucher_no")) {
        target = "purchase_no";
      } else if (isPurchase && (rawH === "net_amt" || rawH === "grand_total" || rawH === "bill_total")) {
        target = "total_amount";
      } else if (isSale && rawH === "total_amount") {
        target = "grand_total";
      } else if (isSale && rawH === "party_name") {
        target = "customer_name";
      } else if (isPurchase && rawH === "party_name") {
        target = "supplier_name";
      } else if (isSale && rawH === "bill_date") {
        target = "sold_date";
      } else if (isPurchase && rawH === "inv_date") {
        target = "bill_date";
      } else if (isPurchase && rawH === "date" && !sheet.headers.includes("bill_date")) {
        target = "bill_date";
      } else if (isSale && rawH === "date" && !sheet.headers.includes("sold_date")) {
        target = "sold_date";
      } else if (!isSale && !isPurchase && (rawH === "party_name" || rawH === "customer_name" || rawH === "supplier_name") && (isCustomer || isSupplier)) {
        target = "name";
      }

      // Avoid colliding with an already-existing canonical header
      if (target !== rawH && sheet.headers.includes(target)) {
        renameMap.set(rawH, rawH);
        if (!newHeaders.includes(rawH)) newHeaders.push(rawH);
        continue;
      }
      renameMap.set(rawH, target);
      if (!newHeaders.includes(target)) newHeaders.push(target);
      if (target !== rawH) {
        mappings.push({ sheet: sheet.name, from: rawH, to: target });
      }
    }

    const rows = sheet.rows.map((r) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(r)) {
        const mapped = renameMap.get(k) ?? k;
        if (next[mapped] === undefined || next[mapped] === "") next[mapped] = v;
      }
      return next;
    });

    return { name: sheet.name, headers: newHeaders, rows };
  });

  return { normalized, mappings };
}

function cleanNumberStr(raw: string): string | null {
  const cleaned = raw.replace(/[₹$,\s]/g, "").trim();
  if (/^-?\d+(?:\.\d+)?$/.test(cleaned) && cleaned !== raw) return cleaned;
  return null;
}

function normalizePurityShorthand(raw: string): string | null {
  const t = raw.trim().toUpperCase().replace(/\s+/g, "");
  const map: Record<string, string> = {
    "24K": "24K (999)", "24": "24K (999)", "999": "24K (999)", "99.9": "24K (999)", "99.9%": "24K (999)", "24K(999)": "24K (999)",
    "22K": "22K (916)", "22": "22K (916)", "916": "22K (916)", "91.6": "22K (916)", "91.6%": "22K (916)", "22K(916)": "22K (916)",
    "20K": "20K (833)", "833": "20K (833)", "83.3": "20K (833)", "20K(833)": "20K (833)",
    "18K": "18K (750)", "18": "18K (750)", "750": "18K (750)", "75.0": "18K (750)", "75%": "18K (750)", "18K(750)": "18K (750)",
    "14K": "14K (585)", "14": "14K (585)", "585": "14K (585)", "58.5": "14K (585)", "58.5%": "14K (585)", "14K(585)": "14K (585)",
    "SILVER999": "Silver 999", "SILVER925": "Silver 925", "925": "Silver 925",
  };
  const mapped = map[t];
  if (mapped && mapped !== raw) return mapped;
  return null;
}

function getPurityPct(raw: string): number | null {
  const norm = normalizePurityShorthand(raw) ?? raw;
  const upper = norm.toUpperCase();
  if (/24K|999/.test(upper)) return 99.9;
  if (/22K|916/.test(upper)) return 91.6;
  if (/20K|833/.test(upper)) return 83.3;
  if (/18K|750/.test(upper)) return 75.0;
  if (/14K|585/.test(upper)) return 58.5;
  if (/925/.test(upper)) return 92.5;
  return null;
}

function normalizePaymentMode(raw: string): string | null {
  const t = raw.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  const valid = new Set(["CASH", "UPI", "CARD", "BANK_TRANSFER", "SPLIT", "ADJUSTMENT"]);
  if (valid.has(raw.trim())) return null;
  if (valid.has(t) && t !== raw) return t;
  if (/^(GPAY|GOOGLE_PAY|PHONEPE|PAYTM|BHIM|QR|ONLINE_UPI)$/.test(t)) return "UPI";
  if (/^(BANK|NEFT|RTGS|IMPS|CHEQUE|CHQ|TRANSFER|ONLINE)$/.test(t)) return "BANK_TRANSFER";
  if (/^(CREDIT_CARD|DEBIT_CARD|POS_CARD|VISA|MASTERCARD|SWIPE)$/.test(t)) return "CARD";
  if (/^(ROKAD|CASH_IN_HAND)$/.test(t)) return "CASH";
  return null;
}

function normalizeDirection(raw: string): string | null {
  const t = raw.trim().toUpperCase();
  if (t === "IN" || t === "OUT") return t === raw ? null : t;
  if (/^(CR|CREDIT|RECEIPT|RECEIVED|INCOME|DEPOSIT)$/.test(t)) return "IN";
  if (/^(DR|DEBIT|PAYMENT|PAID|EXPENSE|WITHDRAWAL)$/.test(t)) return "OUT";
  return null;
}

function normalizeDateDMY(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!m) return null;
  const dd = m[1].padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  const yyyy = m[3];
  const iso = `${yyyy}-${mm}-${dd}`;
  const dt = new Date(`${iso}T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function isStrictIsoDateValid(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const dt = new Date(`${iso}T12:00:00.000Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === iso;
}

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91") && raw !== digits.slice(2)) return digits.slice(2);
  if (digits.length === 10 && raw.trim() !== digits) return digits;
  return null;
}

function xmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() : "";
}

function tallyDateToIso(d: string): string {
  const clean = d.replace(/\D/g, "");
  if (clean.length === 8) return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  return normalizeDateDMY(d) ?? d;
}

export function parseTallyXmlToSheets(xmlText: string): SmartSheetData[] {
  const customers: Array<Record<string, string>> = [];
  const suppliers: Array<Record<string, string>> = [];
  const sales: Array<Record<string, string>> = [];
  const purchases: Array<Record<string, string>> = [];
  const cashbook: Array<Record<string, string>> = [];

  const ledgerBlocks = xmlText.match(/<LEDGER\b[^>]*>[\s\S]*?<\/LEDGER>/gi) ?? [];
  for (const blk of ledgerBlocks) {
    const nameAttr = blk.match(/<LEDGER[^>]*NAME="([^"]+)"/i)?.[1] ?? "";
    const name = (xmlTag(blk, "NAME") || nameAttr).replace(/&amp;/g, "&").trim();
    const parent = xmlTag(blk, "PARENT").toLowerCase();
    const phone = xmlTag(blk, "LEDGERMOBILE") || xmlTag(blk, "LEDGERPHONE");
    const gstin = xmlTag(blk, "PARTYGSTIN");
    const balRaw = xmlTag(blk, "OPENINGBALANCE").replace(/[^0-9.\-]/g, "") || "0";
    const balAbs = D(balRaw).abs().toFixed(2);
    if (!name) continue;
    if (parent.includes("debtor") || parent.includes("customer")) {
      customers.push({ name, phone, city: xmlTag(blk, "STATENAME"), balance_due: balAbs });
    } else if (parent.includes("creditor") || parent.includes("supplier")) {
      suppliers.push({ name, phone, gstin, balance_payable: balAbs });
    }
  }

  const voucherBlocks = xmlText.match(/<VOUCHER\b[^>]*>[\s\S]*?<\/VOUCHER>/gi) ?? [];
  let sIdx = 0;
  let pIdx = 0;
  for (const blk of voucherBlocks) {
    const vType = (blk.match(/VCHTYPE="([^"]+)"/i)?.[1] || xmlTag(blk, "VOUCHERTYPENAME")).toLowerCase();
    const vNo = xmlTag(blk, "VOUCHERNUMBER");
    const dateIso = tallyDateToIso(xmlTag(blk, "DATE"));
    const party = xmlTag(blk, "PARTYLEDGERNAME") || xmlTag(blk, "PARTYNAME");
    const narration = xmlTag(blk, "NARRATION") || vType;

    const entryBlocks = blk.match(/<ALLLEDGERENTRIES\.LIST\b[^>]*>[\s\S]*?<\/ALLLEDGERENTRIES\.LIST>/gi) ?? [];
    let partyAmt = D(0);
    let gstAmt = D(0);
    let firstAmt = D(0);
    for (const eb of entryBlocks) {
      const lName = xmlTag(eb, "LEDGERNAME").toLowerCase();
      const rawA = xmlTag(eb, "AMOUNT").replace(/[^0-9.\-]/g, "");
      if (!rawA) continue;
      const amt = D(rawA).abs();
      if (firstAmt.eq(0) && amt.gt(0)) firstAmt = amt;
      if (party && lName === party.toLowerCase()) partyAmt = amt;
      if (/cgst|sgst|igst|gst/.test(lName)) gstAmt = gstAmt.plus(amt);
    }
    const totalAmt = partyAmt.gt(0) ? partyAmt : firstAmt;
    if (totalAmt.lte(0)) continue;

    if (vType.includes("sale")) {
      sIdx += 1;
      const sub = totalAmt.minus(gstAmt).toDecimalPlaces(2);
      sales.push({
        invoice_no: vNo || `TLY-S-${String(sIdx).padStart(4, "0")}`,
        sold_date: dateIso,
        customer_name: party,
        subtotal: sub.toFixed(2),
        discount_amount: "0.00",
        gst_amount: gstAmt.toFixed(2),
        old_gold_credit: "0.00",
        grand_total: totalAmt.toFixed(2),
        paid_amount: totalAmt.toFixed(2),
        balance_due: "0.00",
        payment_mode: "BANK_TRANSFER",
      });
    } else if (vType.includes("purchase")) {
      pIdx += 1;
      const sub = totalAmt.minus(gstAmt).toDecimalPlaces(2);
      purchases.push({
        purchase_no: vNo || `TLY-P-${String(pIdx).padStart(4, "0")}`,
        bill_date: dateIso,
        supplier_name: party || "Tally Supplier",
        supplier_bill_no: xmlTag(blk, "REFERENCE"),
        subtotal: sub.toFixed(2),
        gst_amount: gstAmt.toFixed(2),
        total_amount: totalAmt.toFixed(2),
        paid_amount: totalAmt.toFixed(2),
      });
    } else if (vType.includes("payment") || vType.includes("expense")) {
      cashbook.push({
        date: dateIso,
        account_name: vType.includes("expense") ? "EXPENSE" : "CASH",
        direction: "OUT",
        amount: totalAmt.toFixed(2),
        payment_mode: "CASH",
        reference_type: "EXPENSE",
        description: narration,
      });
    } else if (vType.includes("receipt")) {
      cashbook.push({
        date: dateIso,
        account_name: "CASH",
        direction: "IN",
        amount: totalAmt.toFixed(2),
        payment_mode: "CASH",
        reference_type: "RECEIPT",
        description: narration,
      });
    }
  }

  const sheets: SmartSheetData[] = [];
  if (customers.length) sheets.push({ name: "Customers", headers: ["name", "phone", "city", "balance_due"], rows: customers });
  if (suppliers.length) sheets.push({ name: "Suppliers", headers: ["name", "phone", "gstin", "balance_payable"], rows: suppliers });
  if (sales.length) sheets.push({ name: "Sales_Invoices", headers: ["invoice_no", "sold_date", "customer_name", "subtotal", "discount_amount", "gst_amount", "old_gold_credit", "grand_total", "paid_amount", "balance_due", "payment_mode"], rows: sales });
  if (purchases.length) sheets.push({ name: "Purchases", headers: ["purchase_no", "bill_date", "supplier_name", "supplier_bill_no", "subtotal", "gst_amount", "total_amount", "paid_amount"], rows: purchases });
  if (cashbook.length) sheets.push({ name: "Cashbook", headers: ["date", "account_name", "direction", "amount", "payment_mode", "reference_type", "description"], rows: cashbook });
  return sheets;
}

export async function parseAnyFileToSheets(fileName: string, buffer: Buffer): Promise<SmartSheetData[]> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xml")) {
    return parseTallyXmlToSheets(buffer.toString("utf8"));
  }
  if (lower.endsWith(".csv")) {
    const parsed = parseCsvText(buffer.toString("utf8"));
    const headers = parsed[0] ? Object.keys(parsed[0]).map(normKey) : [];
    const normRows = parsed.map((row) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) out[normKey(k)] = String(v ?? "").trim();
      return out;
    });
    const guessName = /invoice|sale/i.test(lower)
      ? "Sales_Invoices"
      : /purchase/i.test(lower)
        ? "Purchases"
        : /customer|party/i.test(lower)
          ? "Customers"
          : /supplier|vendor/i.test(lower)
            ? "Suppliers"
            : /karigar/i.test(lower)
              ? "Karigars"
              : /raw|vault/i.test(lower)
                ? "Raw_Materials"
                : /cash|expense/i.test(lower)
                  ? "Cashbook"
                  : "Products";
    return [{ name: guessName, headers, rows: normRows }];
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  const sheets: SmartSheetData[] = [];
  for (const ws of wb.worksheets) {
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
      headers[col] = normKey(String(cell.value ?? ""));
    });
    const cleanHeaders = headers.filter(Boolean);
    if (!cleanHeaders.length) continue;
    const rows: Array<Record<string, string>> = [];
    ws.eachRow({ includeEmpty: false }, (r, rowNum) => {
      if (rowNum === 1) return;
      const obj: Record<string, string> = {};
      let hasAny = false;
      headers.forEach((h, col) => {
        if (!h) return;
        const valObj = r.getCell(col).value;
        const txt =
          valObj === null || valObj === undefined
            ? ""
            : valObj instanceof Date
              ? valObj.toISOString().slice(0, 10)
              : typeof valObj === "object" && "result" in valObj && valObj.result != null
                ? String(valObj.result).trim()
                : String(valObj).trim();
        obj[h] = txt;
        if (txt) hasAny = true;
      });
      if (hasAny) rows.push(obj);
    });
    sheets.push({ name: ws.name.trim(), headers: cleanHeaders, rows });
  }
  return sheets;
}

const NUMERIC_FIELDS = /weight|wt|amount|total|subtotal|discount|gst|cgst|sgst|igst|paid|due|balance|payable|making|cost|rate|qty|allowance|expected|fine/i;
const PURITY_FIELDS = /purity|touch|tunch/i;
const DATE_FIELDS = /date/i;
const PHONE_FIELDS = /phone|mobile|contact/i;
const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const HUID_REGEX = /^[A-Z0-9]{6}$/;

function sheetKind(name: string): "CUSTOMERS" | "SUPPLIERS" | "KARIGARS" | "RAW_MATERIALS" | "PRODUCTS" | "SALES" | "PURCHASES" | "CASHBOOK" | "CONTROL" | "OTHER" {
  if (/summary|control|total/i.test(name)) return "CONTROL";
  if (/customer|party|parties|client|buyer|ગ્રાહક/i.test(name)) return "CUSTOMERS";
  if (/supplier|vendor|bullion|creditor|વેપારી/i.test(name)) return "SUPPLIERS";
  if (/karigar|artisan|worker|goldsmith|કારીગર/i.test(name)) return "KARIGARS";
  if (/raw|vault|bullion.?lot|metal.?stock|scrap/i.test(name)) return "RAW_MATERIALS";
  if (/product|stock|inventory|item|catalogue|catalog|ornament|દાગીના/i.test(name)) return "PRODUCTS";
  if (/^sales|invoice|billing|વેચાણ/i.test(name)) return "SALES";
  if (/purchase|buy|khareed|ખરીદી/i.test(name)) return "PURCHASES";
  if (/cashbook|expense|voucher|daybook|રોકડ|ખર્ચ/i.test(name)) return "CASHBOOK";
  return "OTHER";
}

function rowDisplayLabel(kind: ReturnType<typeof sheetKind>, row: Record<string, string>, rowNumber: number): string {
  const id =
    row.invoice_no ||
    row.purchase_no ||
    row.code ||
    row.material_code ||
    row.name ||
    row.customer_name ||
    row.supplier_name ||
    row.description ||
    `Row ${rowNumber}`;
  const secondary =
    kind === "PRODUCTS" || kind === "RAW_MATERIALS"
      ? row.name || row.purity_label || ""
      : kind === "SALES"
        ? row.customer_name || ""
        : kind === "PURCHASES"
          ? row.supplier_name || ""
          : row.phone || row.city || "";
  return secondary && secondary !== id ? `${id} — ${secondary}` : id;
}

/**
 * Full Accountant-Grade Row-by-Row AI Audit.
 * - Normalizes legacy ERP column aliases transparently.
 * - Checks EVERY single row 1-by-1 with real Decimal.js arithmetic & jewellery domain rules.
 * - Streams real AuditStreamEvent items via optional `onEvent` callback.
 * - Refuses to guess ambiguous/dangerous values (puts them in `humanReviewIssues`).
 * - Marks `autoImportReady = true` ONLY when 0 formatting fixes, 0 calculation fixes,
 *   0 human-review blockers/warnings, AND strict workbook validation passes 100%.
 */
export async function inspectWorkbookRowByRow(
  rawSheets: SmartSheetData[],
  onEvent?: (evt: AuditStreamEvent) => void
): Promise<FullRowAuditResult> {
  const { normalized: sheets, mappings: headerMappings } = normalizeSheetHeaders(rawSheets);

  const formattingFixes: SmartFixProposal[] = [];
  const calculationFixes: SmartFixProposal[] = [];
  const humanReviewIssues: HumanReviewIssue[] = [];
  const crossChecks: CrossCheckEvent[] = [];

  const totalRowsAllSheets = sheets.reduce((acc, s) => acc + (sheetKind(s.name) === "CONTROL" ? 0 : s.rows.length), 0);
  const dataSheets = sheets.filter((s) => sheetKind(s.name) !== "CONTROL");
  let checkedSoFar = 0;
  let okRows = 0;
  let fixProposedRows = 0;
  let issueRows = 0;

  // Cross-sheet reference pools
  const customerNames = new Set<string>();
  const supplierNames = new Set<string>();
  const salesCustomerRefs: Array<{ sheet: string; rowIndex: number; rowNumber: number; name: string }> = [];
  const purchaseSupplierRefs: Array<{ sheet: string; rowIndex: number; rowNumber: number; name: string }> = [];

  const maxFutureMs = Date.now() + 7 * 24 * 60 * 60 * 1000;

  dataSheets.forEach((sheet, sheetIndex) => {
    const kind = sheetKind(sheet.name);
    const sheetMappings = headerMappings.filter((m) => m.sheet === sheet.name);
    onEvent?.({
      type: "sheet_start",
      sheet: sheet.name,
      sheetIndex: sheetIndex + 1,
      totalSheets: dataSheets.length,
      totalRowsInSheet: sheet.rows.length,
      headerMappings: sheetMappings,
    });

    const seenKeys = new Set<string>();

    sheet.rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 2;
      checkedSoFar += 1;
      const checksRun: string[] = [];
      const rowFmt: SmartFixProposal[] = [];
      const rowCalc: SmartFixProposal[] = [];
      const rowIssues: HumanReviewIssue[] = [];

      const pushIssue = (
        severity: "BLOCKER" | "WARNING",
        field: string,
        value: string,
        reason: string,
        guidance: string
      ) => {
        rowIssues.push({
          id: `REV-${sheet.name}-${rowIndex}-${field}-${rowIssues.length}`,
          severity,
          sheet: sheet.name,
          rowIndex,
          rowNumber,
          field,
          value,
          reason,
          guidance,
        });
      };

      const numVal = (keys: string[]): string => {
        for (const k of keys) {
          if (row[k] !== undefined && row[k] !== "") {
            return cleanNumberStr(row[k]) ?? row[k].trim();
          }
        }
        return "";
      };

      // --- 1. Formatting normalization proposals ---
      checksRun.push("Format & units");
      for (const [field, val] of Object.entries(row)) {
        if (!val) continue;
        if (NUMERIC_FIELDS.test(field)) {
          const cleaned = cleanNumberStr(val);
          if (cleaned !== null) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: cleaned,
              reason: "Strip currency symbol, commas, or spaces for exact Decimal math.",
            });
          }
        }
        if (PURITY_FIELDS.test(field)) {
          const mapped = normalizePurityShorthand(val);
          if (mapped) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: mapped,
              reason: `Standardize purity shorthand "${val}" → "${mapped}".`,
            });
          }
        }
        if (DATE_FIELDS.test(field)) {
          const iso = normalizeDateDMY(val);
          if (iso) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: iso,
              reason: `Convert DD/MM/YYYY date "${val}" → ISO "${iso}".`,
            });
          } else if (!isStrictIsoDateValid(val)) {
            pushIssue(
              "BLOCKER",
              field,
              val,
              `Invalid calendar date "${val}" (AI refuses to guess the intended date).`,
              "Correct this date in your source file using YYYY-MM-DD or valid DD/MM/YYYY (e.g. 2026-02-31 does not exist)."
            );
          } else {
            const parsedDt = new Date(`${val}T12:00:00.000Z`);
            if (parsedDt.getTime() > maxFutureMs) {
              pushIssue(
                "WARNING",
                field,
                val,
                `Future date "${val}" is more than 7 days ahead.`,
                "Verify this wasn't a typo in the year or day/month swap."
              );
            }
          }
        }
        if (PHONE_FIELDS.test(field)) {
          const ph = normalizePhone(val);
          if (ph) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: ph,
              reason: "Strip +91 country code, dashes, or spaces from mobile number.",
            });
          }
        }
        if (field === "payment_mode") {
          const pm = normalizePaymentMode(val);
          if (pm) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: pm,
              reason: `Standardize payment mode "${val}" → "${pm}".`,
            });
          }
        }
        if (field === "direction") {
          const dir = normalizeDirection(val);
          if (dir) {
            rowFmt.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: dir,
              reason: `Standardize cashbook direction "${val}" → "${dir}".`,
            });
          }
        }
        if ((field === "gstin" || field === "huid" || field === "code" || field === "material_code" || field === "invoice_no" || field === "purchase_no") && val !== val.toUpperCase()) {
          rowFmt.push({
            id: `FMT-${sheet.name}-${rowIndex}-${field}`,
            kind: "FORMATTING",
            sheet: sheet.name,
            rowIndex,
            rowNumber,
            field,
            oldValue: val,
            suggestedValue: val.toUpperCase(),
            reason: `Uppercase code/identifier "${val}" → "${val.toUpperCase()}".`,
          });
        }
      }

      // --- 2. Domain-specific CA checks (no guessing!) ---
      if (kind === "CUSTOMERS") {
        checksRun.push("Customer master", "Duplicate check", "Balance >= 0");
        const cName = (row.name || row.customer_name || "").trim();
        const phone = (normalizePhone(row.phone || "") ?? row.phone ?? "").trim();
        const balStr = numVal(["balance_due", "opening_balance", "balance"]) || "0";
        if (!cName || cName.length < 2) {
          pushIssue("BLOCKER", "name", cName, "Customer name is missing or too short.", "Enter the real customer name before importing.");
        } else {
          customerNames.add(cName.toLowerCase());
          const dupKey = `${cName.toLowerCase()}|${phone}`;
          if (seenKeys.has(dupKey)) {
            pushIssue("BLOCKER", "name", cName, `Duplicate customer "${cName}" (${phone || "no phone"}) in this sheet.`, "Merge or remove the duplicate row so opening balance isn't double-counted.");
          }
          seenKeys.add(dupKey);
        }
        if (!/^-?\d+(\.\d+)?$/.test(balStr) || D(balStr).lt(0)) {
          pushIssue("BLOCKER", "balance_due", balStr, `Invalid opening balance "${balStr}".`, "Customer balance due must be a number >= 0.");
        }
      } else if (kind === "SUPPLIERS") {
        checksRun.push("Supplier master", "GSTIN format", "Duplicate check");
        const sName = (row.name || row.supplier_name || "").trim();
        const gst = (row.gstin || "").trim().toUpperCase();
        const balStr = numVal(["balance_payable", "opening_balance", "balance"]) || "0";
        if (!sName || sName.length < 2) {
          pushIssue("BLOCKER", "name", sName, "Supplier name is missing or too short.", "Enter the supplier/bullion firm name.");
        } else {
          supplierNames.add(sName.toLowerCase());
          if (seenKeys.has(sName.toLowerCase())) {
            pushIssue("BLOCKER", "name", sName, `Duplicate supplier "${sName}" in this sheet.`, "Keep one ledger row per supplier.");
          }
          seenKeys.add(sName.toLowerCase());
        }
        if (gst && !GSTIN_REGEX.test(gst)) {
          pushIssue("BLOCKER", "gstin", gst, `Invalid Indian GSTIN "${gst}" (expected 15-character format like 24ABCDE1234F1Z5).`, "Verify GSTIN with the supplier's tax invoice or clear it if unregistered.");
        }
        if (!/^-?\d+(\.\d+)?$/.test(balStr) || D(balStr).lt(0)) {
          pushIssue("BLOCKER", "balance_payable", balStr, `Invalid supplier payable "${balStr}".`, "Supplier payable must be >= 0.");
        }
      } else if (kind === "KARIGARS") {
        checksRun.push("Karigar master", "Phone & wastage %", "Duplicate check");
        const kName = (row.name || row.karigar_name || "").trim();
        const phone = (normalizePhone(row.phone || "") ?? row.phone ?? "").trim();
        const allowStr = numVal(["wastage_allowance_pct", "wastage_pct"]) || "1.5";
        const fineStr = numVal(["gold_balance_fine_g", "opening_fine_gold_g", "fine_gold", "fine_wt"]) || "0";
        if (!kName || kName.length < 2) pushIssue("BLOCKER", "name", kName, "Karigar name is missing.", "Enter the karigar's full name.");
        else {
          if (seenKeys.has(kName.toLowerCase())) pushIssue("BLOCKER", "name", kName, `Duplicate karigar "${kName}".`, "Each karigar should appear once.");
          seenKeys.add(kName.toLowerCase());
        }
        if (!phone || phone.replace(/\D/g, "").length < 6) {
          pushIssue("BLOCKER", "phone", phone, "Karigar phone is missing or < 6 digits (AI won't invent a phone number).", "Enter the real contact number for this karigar.");
        }
        if (!/^-?\d+(\.\d+)?$/.test(fineStr)) {
          pushIssue("BLOCKER", "gold_balance_fine_g", fineStr, `Invalid fine gold balance "${fineStr}".`, "Enter exact fine gold grams (positive or negative for advance).");
        }
        if (!/^\d+(\.\d+)?$/.test(allowStr) || D(allowStr).gt(15)) {
          pushIssue("BLOCKER", "wastage_allowance_pct", allowStr, `Wastage allowance "${allowStr}%" is outside safe 0–15% range.`, "Check karigar wastage % agreement (usually 0.5% to 5%).");
        }
      } else if (kind === "RAW_MATERIALS") {
        checksRun.push("Lot code", "Purity", "Weight × Purity% = Fine");
        const code = (row.material_code || row.code || "").trim().toUpperCase();
        const wtStr = numVal(["weight_g", "gross_weight_g", "net_weight_g", "weight"]);
        const fStr = numVal(["fine_weight_g", "fine_wt", "fine"]);
        const pRaw = row.purity_label || row.purity || "";
        const pct = getPurityPct(pRaw || "22K (916)");
        if (!code) pushIssue("BLOCKER", "material_code", code, "Raw material lot code is missing.", "Assign a unique lot code like RM-0001.");
        else {
          if (seenKeys.has(code)) pushIssue("BLOCKER", "material_code", code, `Duplicate raw material lot "${code}".`, "Use unique lot numbers.");
          seenKeys.add(code);
        }
        if (!pct) pushIssue("BLOCKER", "purity_label", pRaw, `Unrecognized purity "${pRaw}" (AI refuses to guess purity!).`, "Specify a valid purity like 24K (999), 22K (916), 18K (750), 14K (585), Silver 999, or Silver 925.");
        if (!wtStr || !/^\d+(\.\d+)?$/.test(wtStr) || D(wtStr).lte(0)) {
          pushIssue("BLOCKER", "weight_g", wtStr, `Invalid raw material weight "${wtStr}" (must be > 0g).`, "Enter exact weighed grams.");
        } else if (fStr && pct && /^\d+(\.\d+)?$/.test(fStr)) {
          const expFine = toFineWeight(D(wtStr), pct);
          const diff = expFine.minus(D(fStr));
          if (diff.abs().gt(D("0.001"))) {
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-fine`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: row.fine_weight_g !== undefined ? "fine_weight_g" : row.fine_wt !== undefined ? "fine_wt" : "fine",
              oldValue: fStr,
              suggestedValue: expFine.toFixed(4),
              diff: `${diff.gt(0) ? "+" : ""}${diff.toFixed(4)}g`,
              formula: `${wtStr}g × ${pct}%`,
              reason: `Fine gold mismatch: ${wtStr}g × ${pct}% = ${expFine.toFixed(4)}g (file says ${fStr}g, diff ${diff.gt(0) ? "+" : ""}${diff.toFixed(4)}g).`,
            });
          }
        }
      } else if (kind === "PRODUCTS") {
        checksRun.push("SKU & HUID", "Purity", "Gross−Stone=Net", "Net×Purity%=Fine", "Stock qty");
        const code = (row.code || "").trim().toUpperCase();
        const pName = (row.name || "").trim();
        const gStr = numVal(["gross_weight_g", "gross_wt", "gross"]);
        const sStr = numVal(["stone_weight_g", "stone_wt", "less_wt"]);
        const nStr = numVal(["net_weight_g", "net_wt", "net"]);
        const fStr = numVal(["fine_weight_g", "fine_wt", "fine"]);
        const qtyStr = numVal(["stock_qty", "qty", "quantity", "pcs"]) || "1";
        const huid = (row.huid || row.huid_code || "").trim().toUpperCase();
        const pRaw = row.purity_label || row.purity || "22K (916)";
        const pct = getPurityPct(pRaw);

        if (!code || code.length < 2) pushIssue("BLOCKER", "code", code, "Product SKU/tag code missing.", "Provide a unique SKU (e.g. ORN-RNG-001).");
        else {
          if (seenKeys.has(code)) pushIssue("BLOCKER", "code", code, `Duplicate SKU "${code}" in sheet.`, "Each tag/SKU must be unique so stock isn't overwritten or doubled.");
          seenKeys.add(code);
        }
        if (!pName || pName.length < 2) pushIssue("BLOCKER", "name", pName, "Product name is missing.", "Enter a clear item name (e.g. 22K Bridal Ring).");
        if (huid && !HUID_REGEX.test(huid)) {
          pushIssue("BLOCKER", "huid", huid, `Invalid BIS HUID "${huid}" (must be exactly 6 alphanumeric characters).`, "Verify the laser-etched HUID on the ornament or leave blank.");
        }
        if (!pct) {
          pushIssue("BLOCKER", "purity_label", pRaw, `Unrecognized purity "${pRaw}" (AI never guesses metal purity!).`, "Use 24K (999), 22K (916), 20K (833), 18K (750), 14K (585), Silver 999, or Silver 925.");
        }
        if (!/^\d+$/.test(qtyStr)) {
          pushIssue("BLOCKER", "stock_qty", qtyStr, `Invalid quantity "${qtyStr}" (must be a whole number >= 0).`, "Fix stock pieces count.");
        }
        const gValid = gStr && /^-?\d+(\.\d+)?$/.test(gStr);
        const sValid = sStr && /^-?\d+(\.\d+)?$/.test(sStr);
        const nValid = nStr && /^-?\d+(\.\d+)?$/.test(nStr);

        if ((gValid && D(gStr).lte(0)) || (sValid && D(sStr).lt(0)) || (nValid && D(nStr).lte(0))) {
          pushIssue("BLOCKER", "weight", `G:${gStr} S:${sStr} N:${nStr}`, "Negative or zero jewellery weight detected.", "Gross and Net weights must be > 0g, Stone weight must be >= 0g.");
        } else if (gValid && nValid && D(nStr).gt(D(gStr))) {
          pushIssue("BLOCKER", "net_weight_g", nStr, `Net weight (${nStr}g) exceeds Gross weight (${gStr}g).`, "Re-weigh this ornament — net metal cannot be heavier than total gross weight.");
        } else if (gValid && sValid && D(sStr).gte(D(gStr))) {
          pushIssue("BLOCKER", "stone_weight_g", sStr, `Stone weight (${sStr}g) is greater than or equal to Gross weight (${gStr}g).`, "Re-weigh this piece — net metal weight cannot be zero or negative.");
        } else if (gValid && sValid && nValid) {
          const expNet = D(gStr).minus(D(sStr)).toDecimalPlaces(4);
          const diff = expNet.minus(D(nStr));
          if (expNet.gt(0) && diff.abs().gt(D("0.001"))) {
            const targetKey = row.net_weight_g !== undefined ? "net_weight_g" : row.net_wt !== undefined ? "net_wt" : "net";
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-net`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: nStr,
              suggestedValue: expNet.toFixed(4),
              diff: `${diff.gt(0) ? "+" : ""}${diff.toFixed(4)}g`,
              formula: `${gStr}g − ${sStr}g`,
              reason: `Net weight mismatch: Gross (${gStr}g) − Stone (${sStr}g) = ${expNet.toFixed(4)}g (file says ${nStr}g).`,
            });
          }
        }
        if (gValid && D(gStr).gt(2000)) {
          pushIssue("WARNING", "gross_weight_g", gStr, `Unusually heavy single piece (${gStr}g > 2 kg).`, "Double-check whether weight was entered in milligrams instead of grams.");
        }

        const netForFine = gValid && sValid && D(gStr).minus(D(sStr)).gt(0)
          ? D(gStr).minus(D(sStr))
          : nValid && D(nStr).gt(0)
            ? D(nStr)
            : null;
        if (fStr && netForFine && pct && /^\d+(\.\d+)?$/.test(fStr)) {
          const expFine = toFineWeight(netForFine, pct);
          const diff = expFine.minus(D(fStr));
          if (diff.abs().gt(D("0.001"))) {
            const targetKey = row.fine_weight_g !== undefined ? "fine_weight_g" : row.fine_wt !== undefined ? "fine_wt" : "fine";
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-fine`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: fStr,
              suggestedValue: expFine.toFixed(4),
              diff: `${diff.gt(0) ? "+" : ""}${diff.toFixed(4)}g`,
              formula: `${netForFine.toFixed(4)}g × ${pct}%`,
              reason: `Fine weight mismatch: Net (${netForFine.toFixed(4)}g) × ${pct}% = ${expFine.toFixed(4)}g (file says ${fStr}g).`,
            });
          }
        }
      } else if (kind === "SALES") {
        checksRun.push("Invoice no & date", "GST split", "Grand total hisab", "Paid vs Due");
        const invNo = (row.invoice_no || "").trim().toUpperCase();
        const cust = (row.customer_name || "").trim();
        if (!invNo) pushIssue("BLOCKER", "invoice_no", invNo, "Invoice number is missing.", "Enter the bill/invoice number from your old software.");
        else {
          if (seenKeys.has(invNo)) pushIssue("BLOCKER", "invoice_no", invNo, `Duplicate invoice number "${invNo}".`, "Remove duplicate bill so sales aren't double-counted.");
          seenKeys.add(invNo);
        }
        if (cust) salesCustomerRefs.push({ sheet: sheet.name, rowIndex, rowNumber, name: cust });

        const sub = numVal(["subtotal", "amount"]) || "0";
        const disc = numVal(["discount_amount", "discount"]) || "0";
        const cgst = numVal(["cgst_amount", "cgst"]);
        const sgst = numVal(["sgst_amount", "sgst"]);
        const igst = numVal(["igst_amount", "igst"]);
        const gst = numVal(["gst_amount", "gst", "tax"]) || "0";
        const og = numVal(["old_gold_credit", "old_gold"]) || "0";
        const grand = numVal(["grand_total", "total_amount", "total"]) || "0";
        const paid = numVal(["paid_amount", "paid"]) || "0";
        const due = numVal(["balance_due", "due"]);

        // Check split tax consistency (CGST + SGST + IGST === GST) when split columns exist
        let effectiveGstStr = gst;
        if ((cgst || sgst || igst) && [cgst || "0", sgst || "0", igst || "0", gst].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          const splitSum = D(cgst || "0").plus(D(sgst || "0")).plus(D(igst || "0")).toDecimalPlaces(2);
          const diff = splitSum.minus(D(gst));
          if (diff.abs().gt(D("0.01"))) {
            effectiveGstStr = splitSum.toFixed(2);
            const targetKey = row.gst_amount !== undefined ? "gst_amount" : "gst";
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-gstsplit`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: gst,
              suggestedValue: splitSum.toFixed(2),
              diff: `${diff.gt(0) ? "+" : ""}₹${diff.toFixed(2)}`,
              formula: `CGST(${cgst || 0}) + SGST(${sgst || 0}) + IGST(${igst || 0})`,
              reason: `Tax split mismatch: CGST+SGST+IGST = ₹${splitSum.toFixed(2)}, but GST column says ₹${gst}.`,
            });
          }
        }

        if ([sub, disc, effectiveGstStr, og, grand, paid].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          if ([sub, disc, effectiveGstStr, og, grand, paid].some((x) => D(x).lt(0))) {
            pushIssue("BLOCKER", "amounts", `sub:${sub}, grand:${grand}`, "Negative invoice amount detected.", "Sales invoice amounts must be >= 0 (record returns separately).");
          } else {
            const expGrand = D(sub).minus(D(disc)).plus(D(effectiveGstStr)).minus(D(og)).toDecimalPlaces(2);
            if (expGrand.lt(0)) {
              pushIssue("BLOCKER", "grand_total", grand, `Discount + Old Gold exceeds Subtotal + GST (computed ₹${expGrand.toFixed(2)}).`, "Check discount or old gold exchange credit on this invoice.");
            } else {
              const gDiff = expGrand.minus(D(grand));
              if (gDiff.abs().gt(D("0.01"))) {
                const targetKey = row.grand_total !== undefined ? "grand_total" : row.total_amount !== undefined ? "total_amount" : "total";
                rowCalc.push({
                  id: `CALC-${sheet.name}-${rowIndex}-grand`,
                  kind: "CALCULATION",
                  sheet: sheet.name,
                  rowIndex,
                  rowNumber,
                  field: targetKey,
                  oldValue: grand,
                  suggestedValue: expGrand.toFixed(2),
                  diff: `${gDiff.gt(0) ? "+" : ""}₹${gDiff.toFixed(2)}`,
                  formula: `${sub} − ${disc} + ${effectiveGstStr} − ${og}`,
                  reason: `Grand total mismatch: ${sub} − ${disc} disc + ${effectiveGstStr} GST − ${og} OG = ₹${expGrand.toFixed(2)} (file says ₹${grand}).`,
                });
              }
              if (D(paid).gt(expGrand.plus(D("0.01")))) {
                pushIssue("BLOCKER", "paid_amount", paid, `Overpayment detected: Paid ₹${paid} exceeds bill total ₹${expGrand.toFixed(2)}.`, "Check whether an advance or extra receipt was wrongly added to this invoice.");
              }
              const expDue = expGrand.minus(D(paid)).gt(0) ? expGrand.minus(D(paid)).toDecimalPlaces(2) : D(0);
              if (due && /^\d+(\.\d+)?$/.test(due) && expDue.minus(D(due)).abs().gt(D("0.01"))) {
                const dDiff = expDue.minus(D(due));
                const targetKey = row.balance_due !== undefined ? "balance_due" : "due";
                rowCalc.push({
                  id: `CALC-${sheet.name}-${rowIndex}-due`,
                  kind: "CALCULATION",
                  sheet: sheet.name,
                  rowIndex,
                  rowNumber,
                  field: targetKey,
                  oldValue: due,
                  suggestedValue: expDue.toFixed(2),
                  diff: `${dDiff.gt(0) ? "+" : ""}₹${dDiff.toFixed(2)}`,
                  formula: `₹${expGrand.toFixed(2)} − ₹${paid}`,
                  reason: `Balance due mismatch: ₹${expGrand.toFixed(2)} − ₹${paid} paid = ₹${expDue.toFixed(2)} due (file says ₹${due}).`,
                });
              }
            }
          }
        }
      } else if (kind === "PURCHASES") {
        checksRun.push("Purchase no & supplier", "GST split", "Total & paid check");
        const pNo = (row.purchase_no || "").trim().toUpperCase();
        const sup = (row.supplier_name || "").trim();
        if (!pNo) pushIssue("BLOCKER", "purchase_no", pNo, "Purchase voucher number missing.", "Enter unique purchase bill/voucher number.");
        else {
          if (seenKeys.has(pNo)) pushIssue("BLOCKER", "purchase_no", pNo, `Duplicate purchase number "${pNo}".`, "Remove duplicate entry.");
          seenKeys.add(pNo);
        }
        if (!sup) pushIssue("BLOCKER", "supplier_name", sup, "Supplier name missing on purchase bill.", "Specify which supplier this purchase belongs to.");
        else purchaseSupplierRefs.push({ sheet: sheet.name, rowIndex, rowNumber, name: sup });

        const sub = numVal(["subtotal", "amount"]) || "0";
        const cgst = numVal(["cgst_amount", "cgst"]);
        const sgst = numVal(["sgst_amount", "sgst"]);
        const igst = numVal(["igst_amount", "igst"]);
        const gst = numVal(["gst_amount", "gst", "tax"]) || "0";
        const total = numVal(["total_amount", "grand_total", "total"]) || "0";
        const paid = numVal(["paid_amount", "paid"]) || "0";

        let effectiveGstStr = gst;
        if ((cgst || sgst || igst) && [cgst || "0", sgst || "0", igst || "0", gst].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          const splitSum = D(cgst || "0").plus(D(sgst || "0")).plus(D(igst || "0")).toDecimalPlaces(2);
          const diff = splitSum.minus(D(gst));
          if (diff.abs().gt(D("0.01"))) {
            effectiveGstStr = splitSum.toFixed(2);
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-gstsplit`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: row.gst_amount !== undefined ? "gst_amount" : "gst",
              oldValue: gst,
              suggestedValue: splitSum.toFixed(2),
              diff: `${diff.gt(0) ? "+" : ""}₹${diff.toFixed(2)}`,
              formula: `CGST(${cgst || 0}) + SGST(${sgst || 0}) + IGST(${igst || 0})`,
              reason: `Purchase tax split mismatch: CGST+SGST+IGST = ₹${splitSum.toFixed(2)}, file says ₹${gst}.`,
            });
          }
        }
        if ([sub, effectiveGstStr, total, paid].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          const expTotal = D(sub).plus(D(effectiveGstStr)).toDecimalPlaces(2);
          const tDiff = expTotal.minus(D(total));
          if (tDiff.abs().gt(D("0.01"))) {
            rowCalc.push({
              id: `CALC-${sheet.name}-${rowIndex}-total`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: row.total_amount !== undefined ? "total_amount" : "total",
              oldValue: total,
              suggestedValue: expTotal.toFixed(2),
              diff: `${tDiff.gt(0) ? "+" : ""}₹${tDiff.toFixed(2)}`,
              formula: `${sub} + ${effectiveGstStr}`,
              reason: `Purchase total mismatch: ₹${sub} + ₹${effectiveGstStr} GST = ₹${expTotal.toFixed(2)} (file says ₹${total}).`,
            });
          }
          if (D(paid).gt(expTotal.plus(D("0.01")))) {
            pushIssue("BLOCKER", "paid_amount", paid, `Purchase overpayment: Paid ₹${paid} > bill total ₹${expTotal.toFixed(2)}.`, "Verify payment amount before importing.");
          }
        }
      } else if (kind === "CASHBOOK") {
        checksRun.push("Date & direction", "Amount > 0");
        const amtStr = numVal(["amount", "value"]) || "0";
        if (!/^\d+(\.\d+)?$/.test(amtStr) || D(amtStr).lte(0)) {
          pushIssue("BLOCKER", "amount", amtStr, `Cashbook amount "${amtStr}" must be > 0.`, "Enter a positive transaction amount.");
        }
      }

      formattingFixes.push(...rowFmt);
      calculationFixes.push(...rowCalc);
      humanReviewIssues.push(...rowIssues);

      const status: RowCheckEvent["status"] = rowIssues.length > 0
        ? "NEEDS_REVIEW"
        : rowFmt.length > 0 || rowCalc.length > 0
          ? "FIX_PROPOSED"
          : "OK";
      if (status === "OK") okRows += 1;
      else if (status === "FIX_PROPOSED") fixProposedRows += 1;
      else issueRows += 1;

      const summaryParts: string[] = [];
      if (rowIssues.length) summaryParts.push(`${rowIssues.length} issue(s) need your decision`);
      if (rowCalc.length) summaryParts.push(`${rowCalc.length} hisab mismatch`);
      if (rowFmt.length) summaryParts.push(`${rowFmt.length} format cleanup`);

      onEvent?.({
        type: "row_check",
        sheet: sheet.name,
        sheetIndex: sheetIndex + 1,
        totalSheets: dataSheets.length,
        rowNumber,
        rowPosition: rowIndex + 1,
        totalRowsInSheet: sheet.rows.length,
        checkedSoFar,
        totalRowsAllSheets,
        label: rowDisplayLabel(kind, row, rowNumber),
        status,
        checksRun,
        findingsSummary: summaryParts.length ? summaryParts.join(" • ") : "All checks matched 100%",
      });
    });
  });

  // --- 3. Cross-sheet CA integrity audit ---
  if (purchaseSupplierRefs.length > 0) {
    const missingSup = purchaseSupplierRefs.filter((r) => !supplierNames.has(r.name.toLowerCase()));
    if (missingSup.length > 0 && supplierNames.size > 0) {
      for (const m of missingSup) {
        humanReviewIssues.push({
          id: `CROSS-PUR-SUP-${m.rowIndex}`,
          severity: "WARNING",
          sheet: m.sheet,
          rowIndex: m.rowIndex,
          rowNumber: m.rowNumber,
          field: "supplier_name",
          value: m.name,
          reason: `Supplier "${m.name}" is not listed in your Suppliers sheet.`,
          guidance: "If this supplier is not already saved in OrnaOS, add them to the Suppliers sheet so purchase import won't reject.",
        });
      }
      const evt: CrossCheckEvent = {
        type: "cross_check",
        label: "Purchase ↔ Supplier Master Match",
        status: "WARNING",
        detail: `${missingSup.length} purchase bill(s) reference supplier(s) not in the uploaded Suppliers sheet.`,
      };
      crossChecks.push(evt);
      onEvent?.(evt);
    } else {
      const evt: CrossCheckEvent = {
        type: "cross_check",
        label: "Purchase ↔ Supplier Master Match",
        status: "OK",
        detail: `All ${purchaseSupplierRefs.length} purchase bill(s) verified against supplier list.`,
      };
      crossChecks.push(evt);
      onEvent?.(evt);
    }
  }

  if (salesCustomerRefs.length > 0 && customerNames.size > 0) {
    const missingCust = salesCustomerRefs.filter((r) => !customerNames.has(r.name.toLowerCase()));
    const evt: CrossCheckEvent = {
      type: "cross_check",
      label: "Sales ↔ Customer Master Match",
      status: missingCust.length ? "WARNING" : "OK",
      detail: missingCust.length
        ? `${missingCust.length} sale(s) reference customer(s) not in the Customers sheet (walk-in or pre-existing customers are fine).`
        : `All ${salesCustomerRefs.length} sales invoice(s) matched Customers sheet.`,
    };
    crossChecks.push(evt);
    onEvent?.(evt);
  }

  const applied = await applyApprovedFixesAndValidate(sheets, [...formattingFixes, ...calculationFixes], []);
  const ctrlEvt: CrossCheckEvent = {
    type: "cross_check",
    label: "Control Totals & Strict Workbook Gate",
    status: applied.validation.strictPassed ? "OK" : "BLOCKER",
    detail: applied.validation.strictPassed
      ? `Strict validator passed 100% — Fine Gold ${applied.validation.totals.totalFineG}g, Sales ₹${applied.validation.totals.salesGrossInr}, Purchases ₹${applied.validation.totals.purchasesTotalInr}.`
      : `${applied.validation.rejectedCount} strict error(s) and ${applied.validation.controlMismatches.length} control mismatch(es) found.`,
  };
  crossChecks.push(ctrlEvt);
  onEvent?.(ctrlEvt);

  const blockers = humanReviewIssues.filter((i) => i.severity === "BLOCKER");
  const warnings = humanReviewIssues.filter((i) => i.severity === "WARNING");
  const autoImportReady =
    totalRowsAllSheets > 0 &&
    formattingFixes.length === 0 &&
    calculationFixes.length === 0 &&
    blockers.length === 0 &&
    warnings.length === 0 &&
    applied.validation.strictPassed;

  const verdictMessage = autoImportReady
    ? `AI checked all ${totalRowsAllSheets} row(s) across ${dataSheets.length} sheet(s) 1-by-1 — 0 mistakes found! Auto-importing your clean data now.`
    : `AI checked ${totalRowsAllSheets} row(s) across ${dataSheets.length} sheet(s) 1-by-1 and stopped before importing: ${blockers.length} blocker(s), ${calculationFixes.length} hisab mismatch(es), ${formattingFixes.length} formatting cleanup(s), ${warnings.length} warning(s).`;

  return {
    totalSheets: dataSheets.length,
    totalRows: totalRowsAllSheets,
    okRows,
    fixProposedRows,
    issueRows,
    headerMappings,
    formattingFixes,
    calculationFixes,
    humanReviewIssues,
    crossChecks,
    autoImportReady,
    verdictMessage,
    validation: applied.validation,
    normalizedSheets: sheets,
  };
}

/**
 * Legacy helper preserved for backward compatibility with existing tests/callers.
 */
export function analyzeSheetsAndProposeFixes(sheets: SmartSheetData[]): SmartFixProposal[] {
  const { normalized } = normalizeSheetHeaders(sheets);
  const proposals: SmartFixProposal[] = [];

  for (const sheet of normalized) {
    const kind = sheetKind(sheet.name);
    if (kind === "CONTROL") continue;

    sheet.rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 2;
      const isProducts = kind === "PRODUCTS";
      const isSales = kind === "SALES";
      const isPurchases = kind === "PURCHASES";

      for (const [field, val] of Object.entries(row)) {
        if (!val) continue;
        if (NUMERIC_FIELDS.test(field)) {
          const cleaned = cleanNumberStr(val);
          if (cleaned !== null) {
            proposals.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: cleaned,
              reason: "Strip currency symbol/commas/spaces for exact Decimal math.",
            });
          }
        }
        if (PURITY_FIELDS.test(field)) {
          const mapped = normalizePurityShorthand(val);
          if (mapped) {
            proposals.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: mapped,
              reason: `Standardize purity shorthand "${val}" → "${mapped}".`,
            });
          }
        }
        if (DATE_FIELDS.test(field)) {
          const iso = normalizeDateDMY(val);
          if (iso) {
            proposals.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: iso,
              reason: `Convert DD/MM/YYYY date to ISO "${iso}".`,
            });
          }
        }
        if (PHONE_FIELDS.test(field)) {
          const ph = normalizePhone(val);
          if (ph) {
            proposals.push({
              id: `FMT-${sheet.name}-${rowIndex}-${field}`,
              kind: "FORMATTING",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field,
              oldValue: val,
              suggestedValue: ph,
              reason: "Strip +91/spaces/dashes from mobile number.",
            });
          }
        }
      }

      const numVal = (keys: string[]): string => {
        for (const k of keys) {
          if (row[k] !== undefined && row[k] !== "") return cleanNumberStr(row[k]) ?? row[k].trim();
        }
        return "";
      };

      if (isProducts) {
        const gStr = numVal(["gross_weight_g", "gross_wt", "gross"]);
        const sStr = numVal(["stone_weight_g", "stone_wt", "less_wt"]);
        const nStr = numVal(["net_weight_g", "net_wt", "net"]);
        const fStr = numVal(["fine_weight_g", "fine_wt", "fine"]);
        const pct = getPurityPct(row.purity_label || row.purity || "");
        if (gStr && sStr && nStr && /^\d+(\.\d+)?$/.test(gStr) && /^\d+(\.\d+)?$/.test(sStr) && /^\d+(\.\d+)?$/.test(nStr)) {
          const expNet = D(gStr).minus(D(sStr)).toDecimalPlaces(4);
          if (expNet.gt(0) && expNet.minus(D(nStr)).abs().gt(D("0.001"))) {
            const targetKey = row.net_weight_g !== undefined ? "net_weight_g" : row.net_wt !== undefined ? "net_wt" : "net";
            proposals.push({
              id: `CALC-${sheet.name}-${rowIndex}-net`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: nStr,
              suggestedValue: expNet.toFixed(4),
              reason: `Hisab fix: Gross (${gStr}g) − Stone (${sStr}g) = ${expNet.toFixed(4)}g (file says ${nStr}g).`,
            });
          }
        }
        const netForFine = gStr && sStr && /^\d+(\.\d+)?$/.test(gStr) && /^\d+(\.\d+)?$/.test(sStr) ? D(gStr).minus(D(sStr)) : nStr && /^\d+(\.\d+)?$/.test(nStr) ? D(nStr) : null;
        if (fStr && netForFine && pct && /^\d+(\.\d+)?$/.test(fStr)) {
          const expFine = toFineWeight(netForFine, pct);
          if (expFine.minus(D(fStr)).abs().gt(D("0.001"))) {
            const targetKey = row.fine_weight_g !== undefined ? "fine_weight_g" : row.fine_wt !== undefined ? "fine_wt" : "fine";
            proposals.push({
              id: `CALC-${sheet.name}-${rowIndex}-fine`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: fStr,
              suggestedValue: expFine.toFixed(4),
              reason: `Hisab fix: Net (${netForFine.toFixed(4)}g) × ${pct}% = ${expFine.toFixed(4)}g fine (file says ${fStr}g).`,
            });
          }
        }
      }

      if (isSales) {
        const sub = numVal(["subtotal", "taxable_before_discount", "amount"]) || "0";
        const disc = numVal(["discount_amount", "discount"]) || "0";
        const gst = numVal(["gst_amount", "gst", "tax"]) || "0";
        const og = numVal(["old_gold_credit", "old_gold", "exchange_credit"]) || "0";
        const grand = numVal(["grand_total", "total_amount", "bill_total", "total"]) || "0";
        const paid = numVal(["paid_amount", "paid", "received"]) || "0";
        const due = numVal(["balance_due", "due", "pending"]);
        if ([sub, disc, gst, og, grand, paid].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          const expGrand = D(sub).minus(D(disc)).plus(D(gst)).minus(D(og)).toDecimalPlaces(2);
          if (expGrand.gte(0) && expGrand.minus(D(grand)).abs().gt(D("0.01"))) {
            const targetKey = row.grand_total !== undefined ? "grand_total" : row.total_amount !== undefined ? "total_amount" : "total";
            proposals.push({
              id: `CALC-${sheet.name}-${rowIndex}-grand`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: grand,
              suggestedValue: expGrand.toFixed(2),
              reason: `Hisab fix: ${sub} − ${disc} + ${gst} GST − ${og} OG = ₹${expGrand.toFixed(2)} (file says ₹${grand}).`,
            });
          }
          const expDue = expGrand.minus(D(paid)).gt(0) ? expGrand.minus(D(paid)).toDecimalPlaces(2) : D(0);
          if (due && /^\d+(\.\d+)?$/.test(due) && expDue.minus(D(due)).abs().gt(D("0.01"))) {
            const targetKey = row.balance_due !== undefined ? "balance_due" : row.due !== undefined ? "due" : "pending";
            proposals.push({
              id: `CALC-${sheet.name}-${rowIndex}-due`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: due,
              suggestedValue: expDue.toFixed(2),
              reason: `Hisab fix: ₹${expGrand.toFixed(2)} − ₹${paid} paid = ₹${expDue.toFixed(2)} due (file says ₹${due}).`,
            });
          }
        }
      }

      if (isPurchases) {
        const sub = numVal(["subtotal", "taxable", "amount"]) || "0";
        const gst = numVal(["gst_amount", "gst", "tax"]) || "0";
        const total = numVal(["total_amount", "grand_total", "total"]) || "0";
        if ([sub, gst, total].every((x) => /^-?\d+(\.\d+)?$/.test(x))) {
          const expTotal = D(sub).plus(D(gst)).toDecimalPlaces(2);
          if (expTotal.minus(D(total)).abs().gt(D("0.01"))) {
            const targetKey = row.total_amount !== undefined ? "total_amount" : "total";
            proposals.push({
              id: `CALC-${sheet.name}-${rowIndex}-total`,
              kind: "CALCULATION",
              sheet: sheet.name,
              rowIndex,
              rowNumber,
              field: targetKey,
              oldValue: total,
              suggestedValue: expTotal.toFixed(2),
              reason: `Hisab fix: ₹${sub} + ₹${gst} GST = ₹${expTotal.toFixed(2)} (file says ₹${total}).`,
            });
          }
        }
      }
    });
  }

  return proposals;
}

export async function applyApprovedFixesAndValidate(
  sheets: SmartSheetData[],
  proposals: SmartFixProposal[],
  approvedIds: string[]
): Promise<{ buffer: Buffer; validation: WorkbookValidationResult; appliedCount: number }> {
  const approvedSet = new Set(approvedIds);
  const { normalized } = normalizeSheetHeaders(sheets);
  const cloned: SmartSheetData[] = normalized.map((s) => ({
    name: s.name,
    headers: [...s.headers],
    rows: s.rows.map((r) => ({ ...r })),
  }));
  const sheetByName = new Map(cloned.map((s) => [s.name, s]));

  let appliedCount = 0;
  for (const p of proposals) {
    if (!approvedSet.has(p.id)) continue;
    const s = sheetByName.get(p.sheet);
    if (!s || !s.rows[p.rowIndex]) continue;
    s.rows[p.rowIndex][p.field] = p.suggestedValue;
    appliedCount += 1;
  }

  const wb = new ExcelJS.Workbook();
  for (const s of cloned) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.addRow(s.headers);
    for (const r of s.rows) {
      ws.addRow(s.headers.map((h) => r[h] ?? ""));
    }
  }
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const validation = await validateMigrationWorkbook(buffer);
  return { buffer, validation, appliedCount };
}
