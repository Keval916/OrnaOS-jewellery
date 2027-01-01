import { D, inferPurityPercent, toFineWeight } from "@/lib/decimal";

export type MigrationEntityType = "CUSTOMERS" | "SUPPLIERS" | "PRODUCTS" | "KARIGARS";

export interface MigrationRowError {
  rowNumber: number;
  reason: string;
  raw: Record<string, string>;
}

export interface MigrationDryRunResult<T = Record<string, unknown>> {
  entityType: MigrationEntityType;
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  totalNetWeightG: string;
  totalFineWeightG: string;
  totalBalanceInr: string;
  validRows: T[];
  rejectedRows: MigrationRowError[];
}

/**
 * RFC-4180 quote-safe CSV parser with zero external dependencies.
 */
export function parseCsvText(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const s = csvText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  return rows.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cols[idx] ?? "").trim();
    });
    return obj;
  });
}

function getField(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== "") return row[k];
  }
  return "";
}

/**
 * Pure deterministic Orna Smart Migration dry-run validator.
 * Rejects any row with invalid purity, negative weight/balance, missing required fields, or duplicate key.
 */
export function validateMigrationCsv(
  entityType: MigrationEntityType,
  csvText: string
): MigrationDryRunResult {
  const rawRows = parseCsvText(csvText);
  if (rawRows.length > 1000) {
    throw new Error("Maximum 1,000 rows per migration batch. Split larger files before uploading.");
  }

  const validRows: Record<string, unknown>[] = [];
  const rejectedRows: MigrationRowError[] = [];
  const seenKeys = new Set<string>();
  let totalNetWeightG = D(0);
  let totalFineWeightG = D(0);
  let totalBalanceInr = D(0);

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed including header
    try {
      if (entityType === "CUSTOMERS") {
        const name = getField(raw, ["name", "customer_name", "party_name"]);
        const phone = getField(raw, ["phone", "mobile", "contact"]);
        const city = getField(raw, ["city", "town"]);
        const balStr = getField(raw, ["balance_due", "opening_balance", "balance"]) || "0";
        if (!name || name.length < 2) throw new Error("Missing valid customer name.");
        const bal = D(balStr);
        if (bal.isNaN() || bal.lt(0)) throw new Error(`Invalid balanceDue "${balStr}" (must be >= 0).`);
        const dedupeKey = `${name.toLowerCase()}|${phone}`;
        if (seenKeys.has(dedupeKey)) throw new Error("Duplicate customer row in CSV.");
        seenKeys.add(dedupeKey);
        totalBalanceInr = totalBalanceInr.plus(bal);
        validRows.push({ name, phone: phone || null, city: city || null, balanceDue: bal.toDecimalPlaces(2).toFixed(2) });
      } else if (entityType === "SUPPLIERS") {
        const name = getField(raw, ["name", "supplier_name", "party_name"]);
        const phone = getField(raw, ["phone", "mobile"]);
        const gstin = getField(raw, ["gstin", "gst_number", "gst"]);
        const balStr = getField(raw, ["balance_payable", "opening_balance", "balance"]) || "0";
        if (!name || name.length < 2) throw new Error("Missing valid supplier name.");
        const bal = D(balStr);
        if (bal.isNaN() || bal.lt(0)) throw new Error(`Invalid balancePayable "${balStr}" (must be >= 0).`);
        const dedupeKey = name.toLowerCase();
        if (seenKeys.has(dedupeKey)) throw new Error("Duplicate supplier name in CSV.");
        seenKeys.add(dedupeKey);
        totalBalanceInr = totalBalanceInr.plus(bal);
        validRows.push({ name, phone: phone || null, gstNumber: gstin || null, balancePayable: bal.toDecimalPlaces(2).toFixed(2) });
      } else if (entityType === "KARIGARS") {
        const name = getField(raw, ["name", "karigar_name"]);
        const phone = getField(raw, ["phone", "mobile"]);
        const specialty = getField(raw, ["specialty", "work_type"]) || "General Gold Craft";
        const fineStr = getField(raw, ["gold_balance_fine_g", "opening_fine_gold_g", "fine_gold"]) || "0";
        const allowanceStr = getField(raw, ["wastage_allowance_pct", "wastage_pct"]) || "1.5";
        if (!name || name.length < 2) throw new Error("Missing valid karigar name.");
        if (!phone || phone.length < 6) throw new Error("Missing valid phone number (>= 6 digits).");
        const fine = D(fineStr);
        const allow = D(allowanceStr);
        if (fine.isNaN()) throw new Error(`Invalid fine gold balance "${fineStr}".`);
        if (allow.isNaN() || allow.lt(0) || allow.gt(15)) throw new Error(`Invalid wastage allowance "${allowanceStr}" (0–15%).`);
        const dedupeKey = name.toLowerCase();
        if (seenKeys.has(dedupeKey)) throw new Error("Duplicate karigar name in CSV.");
        seenKeys.add(dedupeKey);
        totalFineWeightG = totalFineWeightG.plus(fine);
        validRows.push({
          name,
          phone,
          specialty,
          goldBalanceFineG: fine.toDecimalPlaces(4).toFixed(4),
          wastageAllowancePct: allow.toDecimalPlaces(2).toFixed(2),
        });
      } else if (entityType === "PRODUCTS") {
        const code = getField(raw, ["code", "sku", "item_code"]).toUpperCase();
        const name = getField(raw, ["name", "item_name", "product_name"]);
        const category = getField(raw, ["category", "group"]) || "Ring";
        const purityLabel = getField(raw, ["purity", "purity_label"]) || "22K (916)";
        const grossStr = getField(raw, ["gross_weight_g", "gross_wt", "gross"]);
        const netStr = getField(raw, ["net_weight_g", "net_wt", "net"]);
        const qtyStr = getField(raw, ["qty", "stock_qty", "quantity"]) || "1";
        const makingStr = getField(raw, ["making_charge_val", "making", "making_val"]) || "0";
        if (!code || code.length < 2) throw new Error("Missing SKU/product code.");
        if (!name || name.length < 2) throw new Error("Missing product name.");
        if (seenKeys.has(code)) throw new Error(`Duplicate SKU code "${code}" in CSV.`);
        const purityPct = inferPurityPercent(purityLabel);
        const gross = D(grossStr || netStr || 0);
        const net = D(netStr || grossStr || 0);
        const qty = Number(qtyStr);
        const making = D(makingStr);
        if (gross.lte(0) || net.lte(0)) throw new Error("Gross and Net weights must be > 0g.");
        if (net.gt(gross)) throw new Error(`Net weight (${net.toFixed(4)}g) exceeds Gross weight (${gross.toFixed(4)}g).`);
        if (!Number.isInteger(qty) || qty < 0) throw new Error(`Invalid qty "${qtyStr}" (must be integer >= 0).`);
        if (making.isNaN() || making.lt(0)) throw new Error(`Invalid making charge "${makingStr}".`);
        seenKeys.add(code);
        totalNetWeightG = totalNetWeightG.plus(net.mul(qty));
        totalFineWeightG = totalFineWeightG.plus(toFineWeight(net.mul(qty), purityPct));
        const metalType = /silver|925/i.test(purityLabel) ? "SILVER" : /platinum/i.test(purityLabel) ? "PLATINUM" : "GOLD";
        validRows.push({
          code,
          name,
          category,
          metalType,
          purityLabel,
          purityPct: purityPct.toFixed(4),
          grossWeightG: gross.toDecimalPlaces(4).toFixed(4),
          stoneWeightG: gross.minus(net).toDecimalPlaces(4).toFixed(4),
          netWeightG: net.toDecimalPlaces(4).toFixed(4),
          stockQty: qty,
          makingChargeVal: making.toDecimalPlaces(2).toFixed(2),
        });
      }
    } catch (err) {
      rejectedRows.push({
        rowNumber,
        reason: err instanceof Error ? err.message : "Invalid row",
        raw,
      });
    }
  });

  return {
    entityType,
    totalRows: rawRows.length,
    validCount: validRows.length,
    rejectedCount: rejectedRows.length,
    totalNetWeightG: totalNetWeightG.toDecimalPlaces(4).toFixed(4),
    totalFineWeightG: totalFineWeightG.toDecimalPlaces(4).toFixed(4),
    totalBalanceInr: totalBalanceInr.toDecimalPlaces(2).toFixed(2),
    validRows,
    rejectedRows,
  };
}

export const MIGRATION_TEMPLATES: Record<MigrationEntityType, string> = {
  CUSTOMERS: "name,phone,city,balance_due\nMeera Patel,9876543210,Ahmedabad,12500.00\nRajesh Shah,9898012345,Rajkot,0.00",
  SUPPLIERS: "name,phone,gstin,balance_payable\nShree Bullion House,9825011223,24ABCDE1234F1Z5,0.00",
  KARIGARS: "name,phone,specialty,gold_balance_fine_g,wastage_allowance_pct\nDev Soni,9879011223,Bridal Ring Casting,12.5000,1.5",
  PRODUCTS: "code,name,category,purity_label,gross_weight_g,net_weight_g,qty,making_charge_val\nMIG-RNG-0001,22K Floral Ring,Ring,22K (916),5.2500,5.0000,2,650.00",
};
