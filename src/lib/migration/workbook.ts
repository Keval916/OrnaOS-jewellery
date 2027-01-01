import ExcelJS from "exceljs";
import { D, inferPurityPercent, toFineWeight } from "@/lib/decimal";

export type WorkbookSheetKey =
  | "CUSTOMERS"
  | "SUPPLIERS"
  | "KARIGARS"
  | "RAW_MATERIALS"
  | "PRODUCTS"
  | "SALES"
  | "PURCHASES"
  | "CASHBOOK";

export interface SheetRowError {
  sheet: string;
  rowNumber: number;
  reason: string;
}

export interface ControlMismatch {
  metric: string;
  expected: string;
  actual: string;
  diff: string;
}

export interface WorkbookValidationResult {
  strictPassed: boolean;
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  controlMismatches: ControlMismatch[];
  sheetCounts: Record<WorkbookSheetKey, { total: number; valid: number; rejected: number }>;
  totals: {
    customerDueInr: string;
    supplierPayableInr: string;
    karigarFineG: string;
    rawVaultNetG: string;
    rawVaultFineG: string;
    productNetG: string;
    productFineG: string;
    totalFineG: string;
    salesGrossInr: string;
    salesGstInr: string;
    purchasesTotalInr: string;
    purchasesGstInr: string;
    expensesInr: string;
  };
  errors: SheetRowError[];
  data: {
    customers: Array<{ name: string; phone: string; city: string | null; balanceDue: string }>;
    suppliers: Array<{ name: string; phone: string; gstNumber: string | null; balancePayable: string }>;
    karigars: Array<{ name: string; phone: string; specialty: string; goldBalanceFineG: string; wastageAllowancePct: string }>;
    rawMaterials: Array<{
      materialCode: string;
      name: string;
      materialType: string;
      purityLabel: string;
      purityPct: string;
      weightG: string;
      fineWeightG: string;
      costPerGram: string;
    }>;
    products: Array<{
      code: string;
      name: string;
      category: string;
      metalType: "GOLD" | "SILVER" | "PLATINUM";
      purityLabel: string;
      purityPct: string;
      grossWeightG: string;
      stoneWeightG: string;
      netWeightG: string;
      stockQty: number;
      makingChargeVal: string;
      huidCode: string | null;
    }>;
    sales: Array<{
      invoiceNo: string;
      soldAt: string;
      customerName: string | null;
      subtotal: string;
      discountAmount: string;
      gstAmount: string;
      oldGoldCredit: string;
      grandTotal: string;
      paidAmount: string;
      balanceDue: string;
      paymentMode: string;
    }>;
    purchases: Array<{
      purchaseNo: string;
      billDate: string;
      supplierName: string;
      supplierBillNo: string | null;
      subtotal: string;
      gstAmount: string;
      totalAmount: string;
      paidAmount: string;
    }>;
    cashbook: Array<{
      entryDate: string;
      accountName: string;
      direction: "IN" | "OUT";
      amount: string;
      paymentMode: string;
      referenceType: string;
      description: string;
    }>;
  };
}

const SHEET_ALIASES: Record<WorkbookSheetKey, RegExp> = {
  CUSTOMERS: /customer|party|parties|client|buyer|ગ્રાહક/i,
  SUPPLIERS: /supplier|vendor|bullion|creditor|વેપારી/i,
  KARIGARS: /karigar|artisan|worker|goldsmith|કારીગર/i,
  RAW_MATERIALS: /raw|vault|bullion.?lot|metal.?stock|scrap/i,
  PRODUCTS: /product|stock|inventory|item|catalogue|catalog|ornament|દાગીના/i,
  SALES: /^sales|invoice|billing|વેચાણ/i,
  PURCHASES: /purchase|buy|khareed|ખરીદી/i,
  CASHBOOK: /cashbook|expense|voucher|daybook|રોકડ|ખર્ચ/i,
};

function normalizeHeader(h: unknown): string {
  return String(h ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function cellToString(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined && v.result !== null) return String(v.result).trim();
    if ("text" in v && v.text !== undefined) return String(v.text).trim();
    if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("").trim();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== "") return row[k];
  }
  return "";
}

function parseSheetRows(ws: ExcelJS.Worksheet): Array<{ rowNumber: number; row: Record<string, string> }> {
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[colNumber] = normalizeHeader(cellToString(cell.value));
  });
  const out: Array<{ rowNumber: number; row: Record<string, string> }> = [];
  ws.eachRow({ includeEmpty: false }, (r, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, string> = {};
    let hasAny = false;
    headers.forEach((h, col) => {
      if (!h) return;
      const val = cellToString(r.getCell(col).value);
      obj[h] = val;
      if (val !== "") hasAny = true;
    });
    if (hasAny) out.push({ rowNumber, row: obj });
  });
  return out;
}

const WEIGHT_EPS = D("0.001");
const MONEY_EPS = D("0.01");

const VALID_PAYMENT_MODES = new Set(["CASH", "UPI", "CARD", "BANK_TRANSFER", "SPLIT", "ADJUSTMENT"]);
const VALID_RAW_TYPES = new Set(["GOLD_BAR", "ALLOY", "SILVER_GRAIN", "DIAMOND", "STONE", "FINDING", "SCRAP"]);
const VALID_CASHBOOK_ACCOUNTS = new Set(["CASH", "BANK", "UPI", "CARD", "EXPENSE", "RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "MISC", "SALES", "PURCHASES"]);
const VALID_REF_TYPES = new Set(["SALE", "PURCHASE", "PAYMENT", "RECEIPT", "RETURN", "REPAIR", "EXPENSE", "ADJUSTMENT"]);

/** Strict YYYY-MM-DD validator that rejects impossible dates like 2026-02-31 (no JS rollover!). */
function parseStrictIsoDate(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const dt = new Date(`${dateStr}T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.toISOString().slice(0, 10) !== dateStr) return null;
  return dt;
}

/**
 * Strict, Calculator-Exact Multi-Sheet Excel (.xlsx) Validator for Orna Switch Pro.
 * - Checks EVERY row with Decimal.js.
 * - Verifies gross - stone === net (±0.001g) when stone weight is provided.
 * - Verifies net * purity% / 100 === fine (±0.001g) when fine weight is provided.
 * - Verifies optional Summary/Control_Totals sheet against summed totals (±₹0.01 / ±0.001g).
 * - Sets strictPassed = true ONLY when rejectedCount === 0 AND controlMismatches.length === 0.
 */
export async function validateMigrationWorkbook(buffer: ArrayBuffer | Buffer): Promise<WorkbookValidationResult> {
  const wb = new ExcelJS.Workbook();
  const nodeBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  await wb.xlsx.load(nodeBuf as unknown as Parameters<typeof wb.xlsx.load>[0]);

  const errors: SheetRowError[] = [];
  const controlMismatches: ControlMismatch[] = [];
  const sheetCounts: WorkbookValidationResult["sheetCounts"] = {
    CUSTOMERS: { total: 0, valid: 0, rejected: 0 },
    SUPPLIERS: { total: 0, valid: 0, rejected: 0 },
    KARIGARS: { total: 0, valid: 0, rejected: 0 },
    RAW_MATERIALS: { total: 0, valid: 0, rejected: 0 },
    PRODUCTS: { total: 0, valid: 0, rejected: 0 },
    SALES: { total: 0, valid: 0, rejected: 0 },
    PURCHASES: { total: 0, valid: 0, rejected: 0 },
    CASHBOOK: { total: 0, valid: 0, rejected: 0 },
  };
  const data: WorkbookValidationResult["data"] = {
    customers: [],
    suppliers: [],
    karigars: [],
    rawMaterials: [],
    products: [],
    sales: [],
    purchases: [],
    cashbook: [],
  };

  let customerDue = D(0);
  let supplierPayable = D(0);
  let karigarFine = D(0);
  let rawVaultNet = D(0);
  let rawVaultFine = D(0);
  let productNet = D(0);
  let productFine = D(0);
  let salesGross = D(0);
  let salesGst = D(0);
  let purchasesTotal = D(0);
  let purchasesGst = D(0);
  let expensesTotal = D(0);
  let expectedControls: Record<string, string> = {};

  for (const ws of wb.worksheets) {
    const name = ws.name.trim();
    if (/summary|control|total/i.test(name)) {
      const ctrlRows = parseSheetRows(ws);
      for (const { row } of ctrlRows) {
        const key = normalizeHeader(pick(row, ["metric", "key", "field", "name"]));
        const val = pick(row, ["expected", "value", "total", "amount"]);
        if (key && val) expectedControls[key] = val;
      }
      continue;
    }

    const matchedKey = (Object.keys(SHEET_ALIASES) as WorkbookSheetKey[]).find((k) => SHEET_ALIASES[k].test(name));
    if (!matchedKey) continue;

    const rows = parseSheetRows(ws);
    if (rows.length > 2000) {
      errors.push({ sheet: name, rowNumber: 1, reason: `Sheet exceeds 2,000 rows (${rows.length}). Split into smaller batches.` });
      sheetCounts[matchedKey].rejected += 1;
      continue;
    }
    sheetCounts[matchedKey].total += rows.length;
    const seen = new Set<string>();

    for (const { rowNumber, row } of rows) {
      try {
        if (matchedKey === "CUSTOMERS") {
          const custName = pick(row, ["name", "customer_name", "party_name", "party"]);
          const phone = pick(row, ["phone", "mobile", "mobile_no", "contact"]);
          const city = pick(row, ["city", "town"]);
          const balStr = pick(row, ["balance_due", "opening_balance", "closing_bal", "balance"]) || "0";
          if (!custName || custName.length < 2) throw new Error("Customer name missing or too short.");
          const bal = D(balStr);
          if (bal.isNaN() || bal.lt(0)) throw new Error(`Invalid customer balance "${balStr}" (must be >= 0).`);
          const k = `${custName.toLowerCase()}|${phone}`;
          if (seen.has(k)) throw new Error(`Duplicate customer "${custName}" in sheet.`);
          seen.add(k);
          customerDue = customerDue.plus(bal.toDecimalPlaces(2));
          data.customers.push({ name: custName, phone, city: city || null, balanceDue: bal.toDecimalPlaces(2).toFixed(2) });
        } else if (matchedKey === "SUPPLIERS") {
          const supName = pick(row, ["name", "supplier_name", "party_name", "vendor_name"]);
          const phone = pick(row, ["phone", "mobile", "mobile_no", "contact"]);
          const gst = pick(row, ["gstin", "gst_number", "gst"]);
          const balStr = pick(row, ["balance_payable", "opening_balance", "closing_bal", "balance"]) || "0";
          if (!supName || supName.length < 2) throw new Error("Supplier name missing or too short.");
          const bal = D(balStr);
          if (bal.isNaN() || bal.lt(0)) throw new Error(`Invalid supplier balance "${balStr}" (must be >= 0).`);
          const k = supName.toLowerCase();
          if (seen.has(k)) throw new Error(`Duplicate supplier "${supName}" in sheet.`);
          seen.add(k);
          supplierPayable = supplierPayable.plus(bal.toDecimalPlaces(2));
          data.suppliers.push({ name: supName, phone, gstNumber: gst || null, balancePayable: bal.toDecimalPlaces(2).toFixed(2) });
        } else if (matchedKey === "KARIGARS") {
          const kName = pick(row, ["name", "karigar_name", "worker_name"]);
          const phone = pick(row, ["phone", "mobile", "mobile_no"]);
          const specialty = pick(row, ["specialty", "work_type"]) || "General Gold Craft";
          const fineStr = pick(row, ["gold_balance_fine_g", "opening_fine_gold_g", "fine_gold", "fine_wt"]) || "0";
          const allowStr = pick(row, ["wastage_allowance_pct", "wastage_pct"]) || "1.5";
          if (!kName || kName.length < 2) throw new Error("Karigar name missing.");
          if (!phone || phone.length < 6) throw new Error("Karigar phone must be at least 6 digits.");
          const fine = D(fineStr);
          const allow = D(allowStr);
          if (fine.isNaN()) throw new Error(`Invalid fine gold "${fineStr}".`);
          if (allow.isNaN() || allow.lt(0) || allow.gt(15)) throw new Error(`Wastage allowance "${allowStr}" must be 0–15%.`);
          const k = kName.toLowerCase();
          if (seen.has(k)) throw new Error(`Duplicate karigar "${kName}" in sheet.`);
          seen.add(k);
          karigarFine = karigarFine.plus(fine.toDecimalPlaces(4));
          data.karigars.push({
            name: kName,
            phone,
            specialty,
            goldBalanceFineG: fine.toDecimalPlaces(4).toFixed(4),
            wastageAllowancePct: allow.toDecimalPlaces(2).toFixed(2),
          });
        } else if (matchedKey === "RAW_MATERIALS") {
          const code = pick(row, ["material_code", "code", "lot_no", "lot"]).toUpperCase();
          const mName = pick(row, ["name", "material_name", "item_name"]);
          const mType = (pick(row, ["material_type", "type"]) || "GOLD_BAR").toUpperCase();
          if (!VALID_RAW_TYPES.has(mType)) {
            throw new Error(`Invalid material_type "${mType}". Allowed: ${Array.from(VALID_RAW_TYPES).join(", ")}.`);
          }
          const purityLabel = pick(row, ["purity_label", "purity", "touch", "tunch"]) || "22K (916)";
          const wtStr = pick(row, ["weight_g", "gross_weight_g", "net_weight_g", "weight"]);
          const fineStr = pick(row, ["fine_weight_g", "fine_wt", "fine"]);
          const costStr = pick(row, ["cost_per_gram", "rate_per_gram", "rate"]) || "0";
          if (!code) throw new Error("Missing material code / lot number.");
          if (!mName) throw new Error("Missing raw material name.");
          if (seen.has(code)) throw new Error(`Duplicate lot code "${code}".`);
          const purityPct = inferPurityPercent(purityLabel);
          const wt = D(wtStr);
          if (wt.isNaN() || wt.lte(0)) throw new Error(`Weight "${wtStr}" must be > 0g.`);
          const calcFine = toFineWeight(wt, purityPct);
          if (fineStr) {
            const givenFine = D(fineStr);
            if (givenFine.isNaN() || givenFine.minus(calcFine).abs().gt(WEIGHT_EPS)) {
              throw new Error(`Fine gold mismatch: file says ${fineStr}g, calculated ${calcFine.toFixed(4)}g (${wt.toFixed(4)}g × ${purityPct}%).`);
            }
          }
          const cost = D(costStr);
          if (cost.isNaN() || cost.lt(0)) throw new Error(`Invalid costPerGram "${costStr}".`);
          seen.add(code);
          rawVaultNet = rawVaultNet.plus(wt.toDecimalPlaces(4));
          rawVaultFine = rawVaultFine.plus(calcFine);
          data.rawMaterials.push({
            materialCode: code,
            name: mName,
            materialType: mType,
            purityLabel,
            purityPct: purityPct.toFixed(4),
            weightG: wt.toDecimalPlaces(4).toFixed(4),
            fineWeightG: calcFine.toFixed(4),
            costPerGram: cost.toDecimalPlaces(2).toFixed(2),
          });
        } else if (matchedKey === "PRODUCTS") {
          const code = pick(row, ["code", "sku", "item_code", "tag_no"]).toUpperCase();
          const pName = pick(row, ["name", "item_name", "product_name"]);
          const category = pick(row, ["category", "group"]) || "Ring";
          const purityLabel = pick(row, ["purity_label", "purity", "touch", "tunch"]) || "22K (916)";
          const grossStr = pick(row, ["gross_weight_g", "gross_wt", "gross"]);
          const stoneStr = pick(row, ["stone_weight_g", "stone_wt", "less_wt"]);
          const netStr = pick(row, ["net_weight_g", "net_wt", "net"]);
          const fineStr = pick(row, ["fine_weight_g", "fine_wt", "fine"]);
          const qtyStr = pick(row, ["stock_qty", "qty", "quantity", "pcs"]) || "1";
          const makingStr = pick(row, ["making_charge_val", "making", "making_val"]) || "0";
          const huid = pick(row, ["huid", "huid_code", "bis_huid"]).toUpperCase();
          if (huid && !/^[A-Z0-9]{6}$/.test(huid)) {
            throw new Error(`Invalid BIS HUID "${huid}" (must be exactly 6 alphanumeric characters).`);
          }

          if (!code || code.length < 2) throw new Error("Missing SKU / tag code.");
          if (!pName || pName.length < 2) throw new Error("Missing product name.");
          if (seen.has(code)) throw new Error(`Duplicate SKU "${code}" in sheet.`);
          const purityPct = inferPurityPercent(purityLabel);
          const gross = D(grossStr || netStr || 0);
          const stone = stoneStr ? D(stoneStr) : D(0);
          const net = netStr ? D(netStr) : gross.minus(stone);
          if (gross.lte(0) || net.lte(0)) throw new Error("Gross and Net weight must be > 0g.");
          if (stone.lt(0)) throw new Error(`Stone weight "${stoneStr}" cannot be negative.`);
          if (net.gt(gross)) throw new Error(`Net weight (${net.toFixed(4)}g) exceeds Gross weight (${gross.toFixed(4)}g).`);
          // Strict gross - stone === net reconciliation when both stone & net provided
          if (grossStr && stoneStr && netStr && gross.minus(stone).minus(net).abs().gt(WEIGHT_EPS)) {
            throw new Error(`Weight calculation mismatch: Gross (${gross.toFixed(4)}g) − Stone (${stone.toFixed(4)}g) ≠ Net (${net.toFixed(4)}g).`);
          }
          const calcUnitFine = toFineWeight(net, purityPct);
          if (fineStr) {
            const givenFine = D(fineStr);
            if (givenFine.isNaN() || givenFine.minus(calcUnitFine).abs().gt(WEIGHT_EPS)) {
              throw new Error(`Fine gold mismatch: file says ${fineStr}g, calculated ${calcUnitFine.toFixed(4)}g (${net.toFixed(4)}g × ${purityPct}%).`);
            }
          }
          const qty = Number(qtyStr);
          if (!Number.isInteger(qty) || qty < 0) throw new Error(`Quantity "${qtyStr}" must be a whole number >= 0.`);
          const making = D(makingStr);
          if (making.isNaN() || making.lt(0)) throw new Error(`Making charge "${makingStr}" cannot be negative.`);

          seen.add(code);
          const totalNetLine = net.mul(qty).toDecimalPlaces(4);
          const totalFineLine = toFineWeight(totalNetLine, purityPct);
          productNet = productNet.plus(totalNetLine);
          productFine = productFine.plus(totalFineLine);
          const metalType = /silver|925/i.test(purityLabel) ? "SILVER" : /platinum/i.test(purityLabel) ? "PLATINUM" : "GOLD";
          data.products.push({
            code,
            name: pName,
            category,
            metalType,
            purityLabel,
            purityPct: purityPct.toFixed(4),
            grossWeightG: gross.toDecimalPlaces(4).toFixed(4),
            stoneWeightG: gross.minus(net).toDecimalPlaces(4).toFixed(4),
            netWeightG: net.toDecimalPlaces(4).toFixed(4),
            stockQty: qty,
            makingChargeVal: making.toDecimalPlaces(2).toFixed(2),
            huidCode: huid || null,
          });
        } else if (matchedKey === "SALES") {
          const invoiceNo = pick(row, ["invoice_no", "bill_no", "inv_no"]).toUpperCase();
          const dateStr = pick(row, ["sold_date", "invoice_date", "bill_date", "date"]);
          const custName = pick(row, ["customer_name", "party_name", "customer"]);
          const subtotal = D(pick(row, ["subtotal", "taxable_before_discount", "amount"]) || "0");
          const discount = D(pick(row, ["discount_amount", "discount"]) || "0");
          const gst = D(pick(row, ["gst_amount", "gst", "tax"]) || "0");
          const oldGold = D(pick(row, ["old_gold_credit", "old_gold", "exchange_credit"]) || "0");
          const grandTotal = D(pick(row, ["grand_total", "total_amount", "bill_total", "total"]) || "0");
          const paid = D(pick(row, ["paid_amount", "paid", "received"]) || "0");
          const balStr = pick(row, ["balance_due", "due", "pending"]);
          const paymentMode = (pick(row, ["payment_mode", "mode"]) || "CASH").toUpperCase();

          if (!invoiceNo) throw new Error("Missing invoice number.");
          if (seen.has(invoiceNo)) throw new Error(`Duplicate invoice number "${invoiceNo}".`);
          const dt = parseStrictIsoDate(dateStr);
          if (!dt) throw new Error(`Invalid invoice date "${dateStr}" (use valid YYYY-MM-DD; e.g. 2026-02-31 is rejected).`);
          if (!VALID_PAYMENT_MODES.has(paymentMode)) {
            throw new Error(`Invalid payment_mode "${paymentMode}". Allowed: ${Array.from(VALID_PAYMENT_MODES).join(", ")}.`);
          }
          if (subtotal.lt(0) || discount.lt(0) || gst.lt(0) || oldGold.lt(0) || grandTotal.lt(0) || paid.lt(0)) {
            throw new Error("Invoice amounts cannot be negative.");
          }
          const expectedGrand = subtotal.minus(discount).plus(gst).minus(oldGold).toDecimalPlaces(2);
          if (expectedGrand.minus(grandTotal).abs().gt(MONEY_EPS)) {
            throw new Error(`Invoice total mismatch on ${invoiceNo}: expected ₹${expectedGrand.toFixed(2)} (sub−disc+gst−oldGold), file says ₹${grandTotal.toFixed(2)}.`);
          }
          if (paid.gt(grandTotal.plus(MONEY_EPS))) {
            throw new Error(`Overpayment on ${invoiceNo}: paid ₹${paid.toFixed(2)} > grand total ₹${grandTotal.toFixed(2)}.`);
          }
          const calcDue = grandTotal.minus(paid).gt(0) ? grandTotal.minus(paid).toDecimalPlaces(2) : D(0);
          if (balStr !== "" && D(balStr).minus(calcDue).abs().gt(MONEY_EPS)) {
            throw new Error(`Balance due mismatch on ${invoiceNo}: expected ₹${calcDue.toFixed(2)}, file says ₹${D(balStr).toFixed(2)}.`);
          }
          seen.add(invoiceNo);
          salesGross = salesGross.plus(grandTotal.toDecimalPlaces(2));
          salesGst = salesGst.plus(gst.toDecimalPlaces(2));
          data.sales.push({
            invoiceNo,
            soldAt: dt.toISOString(),
            customerName: custName || null,
            subtotal: subtotal.toFixed(2),
            discountAmount: discount.toFixed(2),
            gstAmount: gst.toFixed(2),
            oldGoldCredit: oldGold.toFixed(2),
            grandTotal: grandTotal.toFixed(2),
            paidAmount: paid.toFixed(2),
            balanceDue: calcDue.toFixed(2),
            paymentMode,
          });
        } else if (matchedKey === "PURCHASES") {
          const purchaseNo = pick(row, ["purchase_no", "voucher_no", "ref_no"]).toUpperCase();
          const dateStr = pick(row, ["bill_date", "purchase_date", "date"]);
          const supName = pick(row, ["supplier_name", "party_name", "supplier"]);
          const supBillNo = pick(row, ["supplier_bill_no", "bill_no"]);
          const subtotal = D(pick(row, ["subtotal", "taxable", "amount"]) || "0");
          const gst = D(pick(row, ["gst_amount", "gst", "tax"]) || "0");
          const total = D(pick(row, ["total_amount", "grand_total", "total"]) || "0");
          const paid = D(pick(row, ["paid_amount", "paid"]) || "0");

          if (!purchaseNo) throw new Error("Missing purchase number.");
          if (!supName) throw new Error("Missing supplier name.");
          if (seen.has(purchaseNo)) throw new Error(`Duplicate purchase number "${purchaseNo}".`);
          const dt = parseStrictIsoDate(dateStr);
          if (!dt) throw new Error(`Invalid bill date "${dateStr}" (use valid YYYY-MM-DD).`);
          if (subtotal.lt(0) || gst.lt(0) || total.lt(0) || paid.lt(0)) throw new Error("Purchase amounts cannot be negative.");
          const expTotal = subtotal.plus(gst).toDecimalPlaces(2);
          if (expTotal.minus(total).abs().gt(MONEY_EPS)) {
            throw new Error(`Purchase total mismatch on ${purchaseNo}: expected ₹${expTotal.toFixed(2)} (sub+gst), file says ₹${total.toFixed(2)}.`);
          }
          if (paid.gt(total.plus(MONEY_EPS))) {
            throw new Error(`Overpayment on ${purchaseNo}: paid ₹${paid.toFixed(2)} > total ₹${total.toFixed(2)}.`);
          }
          seen.add(purchaseNo);
          purchasesTotal = purchasesTotal.plus(total.toDecimalPlaces(2));
          purchasesGst = purchasesGst.plus(gst.toDecimalPlaces(2));
          data.purchases.push({
            purchaseNo,
            billDate: dt.toISOString(),
            supplierName: supName,
            supplierBillNo: supBillNo || null,
            subtotal: subtotal.toFixed(2),
            gstAmount: gst.toFixed(2),
            totalAmount: total.toFixed(2),
            paidAmount: paid.toFixed(2),
          });
        } else if (matchedKey === "CASHBOOK") {
          const dateStr = pick(row, ["date", "entry_date", "voucher_date"]);
          const accountName = (pick(row, ["account_name", "account", "head"]) || "CASH").toUpperCase();
          const direction = pick(row, ["direction", "type", "in_out"]).toUpperCase();
          const amount = D(pick(row, ["amount", "value"]) || "0");
          const paymentMode = (pick(row, ["payment_mode", "mode"]) || "CASH").toUpperCase();
          const referenceType = (pick(row, ["reference_type", "voucher_type", "category"]) || (direction === "IN" ? "RECEIPT" : "EXPENSE")).toUpperCase();
          const description = pick(row, ["description", "narration", "notes"]) || "Migrated entry";

          const dt = parseStrictIsoDate(dateStr);
          if (!dt) throw new Error(`Invalid entry date "${dateStr}" (use valid YYYY-MM-DD).`);
          if (!VALID_CASHBOOK_ACCOUNTS.has(accountName)) {
            throw new Error(`Invalid account_name "${accountName}". Allowed: ${Array.from(VALID_CASHBOOK_ACCOUNTS).join(", ")}.`);
          }
          if (!VALID_PAYMENT_MODES.has(paymentMode)) {
            throw new Error(`Invalid payment_mode "${paymentMode}". Allowed: ${Array.from(VALID_PAYMENT_MODES).join(", ")}.`);
          }
          if (!VALID_REF_TYPES.has(referenceType)) {
            throw new Error(`Invalid reference_type "${referenceType}". Allowed: ${Array.from(VALID_REF_TYPES).join(", ")}.`);
          }
          if (direction !== "IN" && direction !== "OUT") throw new Error(`Direction "${direction}" must be IN or OUT.`);
          if (amount.lte(0)) throw new Error(`Amount "${amount.toFixed(2)}" must be > 0.`);
          if (referenceType === "EXPENSE" && direction === "OUT") expensesTotal = expensesTotal.plus(amount.toDecimalPlaces(2));
          data.cashbook.push({
            entryDate: dt.toISOString(),
            accountName,
            direction,
            amount: amount.toDecimalPlaces(2).toFixed(2),
            paymentMode,
            referenceType,
            description,
          });
        }
        sheetCounts[matchedKey].valid += 1;
      } catch (err) {
        sheetCounts[matchedKey].rejected += 1;
        errors.push({ sheet: name, rowNumber, reason: err instanceof Error ? err.message : "Invalid row" });
      }
    }
  }

  // Optional Control_Totals verification (Strict hisab check against old software totals!)
  const totalFine = karigarFine.plus(rawVaultFine).plus(productFine).toDecimalPlaces(4);
  const checkControl = (metric: string, keys: string[], actual: ReturnType<typeof D>, isWeight: boolean) => {
    for (const k of keys) {
      if (expectedControls[k] !== undefined) {
        const exp = D(expectedControls[k]);
        const diff = actual.minus(exp);
        if (exp.isNaN() || diff.abs().gt(isWeight ? WEIGHT_EPS : MONEY_EPS)) {
          controlMismatches.push({
            metric,
            expected: exp.toFixed(isWeight ? 4 : 2),
            actual: actual.toFixed(isWeight ? 4 : 2),
            diff: diff.toFixed(isWeight ? 4 : 2),
          });
        }
        break;
      }
    }
  };
  checkControl("Customer Due (INR)", ["total_customer_due", "customer_due", "customer_due_inr"], customerDue, false);
  checkControl("Supplier Payable (INR)", ["total_supplier_payable", "supplier_payable", "supplier_payable_inr"], supplierPayable, false);
  checkControl("Karigar Fine Gold (g)", ["total_karigar_fine_g", "karigar_fine_g"], karigarFine, true);
  checkControl("Product Net Weight (g)", ["total_product_net_g", "product_net_g", "stock_net_g"], productNet, true);
  checkControl("Product Fine Gold (g)", ["total_product_fine_g", "product_fine_g", "stock_fine_g"], productFine, true);
  checkControl("Combined Fine Gold (g)", ["total_fine_g", "combined_fine_g"], totalFine, true);
  checkControl("Sales Gross Total (INR)", ["total_sales_gross", "sales_gross_inr", "total_sales"], salesGross, false);
  checkControl("Sales GST Total (INR)", ["total_sales_gst", "sales_gst_inr", "output_gst"], salesGst, false);
  checkControl("Purchases Total (INR)", ["total_purchases", "purchases_total_inr"], purchasesTotal, false);
  checkControl("Operating Expenses (INR)", ["total_expenses", "expenses_inr"], expensesTotal, false);

  // Reject any unrecognized metric keys inside Control_Totals so typos can never skip verification!
  const knownControlKeys = new Set([
    "total_customer_due", "customer_due", "customer_due_inr",
    "total_supplier_payable", "supplier_payable", "supplier_payable_inr",
    "total_karigar_fine_g", "karigar_fine_g",
    "total_product_net_g", "product_net_g", "stock_net_g",
    "total_product_fine_g", "product_fine_g", "stock_fine_g",
    "total_fine_g", "combined_fine_g",
    "total_sales_gross", "sales_gross_inr", "total_sales",
    "total_sales_gst", "sales_gst_inr", "output_gst",
    "total_purchases", "purchases_total_inr",
    "total_expenses", "expenses_inr",
  ]);
  for (const k of Object.keys(expectedControls)) {
    if (!knownControlKeys.has(k)) {
      controlMismatches.push({ metric: `Unknown Control Metric: ${k}`, expected: expectedControls[k], actual: "UNRECOGNIZED", diff: "KEY_ERROR" });
    }
  }

  const totalRows = Object.values(sheetCounts).reduce((s, c) => s + c.total, 0);
  const validCount = Object.values(sheetCounts).reduce((s, c) => s + c.valid, 0);
  const rejectedCount = errors.length;
  const strictPassed = totalRows > 0 && rejectedCount === 0 && controlMismatches.length === 0;

  return {
    strictPassed,
    totalRows,
    validCount,
    rejectedCount,
    controlMismatches,
    sheetCounts,
    totals: {
      customerDueInr: customerDue.toFixed(2),
      supplierPayableInr: supplierPayable.toFixed(2),
      karigarFineG: karigarFine.toFixed(4),
      rawVaultNetG: rawVaultNet.toFixed(4),
      rawVaultFineG: rawVaultFine.toFixed(4),
      productNetG: productNet.toFixed(4),
      productFineG: productFine.toFixed(4),
      totalFineG: totalFine.toFixed(4),
      salesGrossInr: salesGross.toFixed(2),
      salesGstInr: salesGst.toFixed(2),
      purchasesTotalInr: purchasesTotal.toFixed(2),
      purchasesGstInr: purchasesGst.toFixed(2),
      expensesInr: expensesTotal.toFixed(2),
    },
    errors,
    data,
  };
}

/**
 * Generates a ready-to-fill multi-sheet Orna Switch Pro Excel (.xlsx) template
 * with an optional Control_Totals sheet for exact reconciliation proof.
 */
export async function buildMigrationTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheets: Array<{ name: string; headers: string[]; sample: Array<string | number> }> = [
    { name: "Customers", headers: ["name", "phone", "city", "balance_due"], sample: ["Meera Patel", "9876543210", "Ahmedabad", 12500] },
    { name: "Suppliers", headers: ["name", "phone", "gstin", "balance_payable"], sample: ["Shree Bullion House", "9825011223", "24ABCDE1234F1Z5", 0] },
    { name: "Karigars", headers: ["name", "phone", "specialty", "gold_balance_fine_g", "wastage_allowance_pct"], sample: ["Dev Soni", "9879011223", "Bridal Ring", 10, 1.5] },
    { name: "Raw_Materials", headers: ["material_code", "name", "material_type", "purity_label", "weight_g", "fine_weight_g", "cost_per_gram"], sample: ["RM-MIG-01", "22K Casting Grain", "GOLD_BAR", "22K (916)", 50, 45.8, 11555] },
    { name: "Products", headers: ["code", "name", "category", "purity_label", "gross_weight_g", "stone_weight_g", "net_weight_g", "fine_weight_g", "stock_qty", "making_charge_val", "huid"], sample: ["MIG-RNG-001", "22K Floral Ring", "Ring", "22K (916)", 5.5, 0.5, 5, 4.58, 2, 650, "HUID01"] },
    { name: "Sales_Invoices", headers: ["invoice_no", "sold_date", "customer_name", "subtotal", "discount_amount", "gst_amount", "old_gold_credit", "grand_total", "paid_amount", "balance_due", "payment_mode"], sample: ["OLD-INV-001", "2026-12-15", "Meera Patel", 100000, 0, 3000, 0, 103000, 90500, 12500, "UPI"] },
    { name: "Purchases", headers: ["purchase_no", "bill_date", "supplier_name", "supplier_bill_no", "subtotal", "gst_amount", "total_amount", "paid_amount"], sample: ["OLD-PUR-001", "2026-12-10", "Shree Bullion House", "SB-101", 50000, 1500, 51500, 51500] },
    { name: "Cashbook", headers: ["date", "account_name", "direction", "amount", "payment_mode", "reference_type", "description"], sample: ["2026-12-16", "RENT", "OUT", 15000, "BANK_TRANSFER", "EXPENSE", "Showroom rent"] },
    { name: "Control_Totals", headers: ["metric", "expected"], sample: ["total_customer_due", 12500] },
  ];
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    ws.addRow(s.headers);
    ws.addRow(s.sample);
  }
  wb.getWorksheet("Control_Totals")?.addRows([
    ["total_supplier_payable", 0],
    ["total_karigar_fine_g", 10],
    ["total_product_net_g", 10],
    ["total_product_fine_g", 9.16],
    ["total_sales_gross", 103000],
    ["total_sales_gst", 3000],
    ["total_purchases", 51500],
    ["total_expenses", 15000],
  ]);
  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}
