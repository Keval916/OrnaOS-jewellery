import ExcelJS from "exceljs";
import { buildMigrationTemplateWorkbook, validateMigrationWorkbook } from "../src/lib/migration/workbook";

let passed = 0;
function check(name: string, cond: boolean, detail: string) {
  if (!cond) {
    console.error(`FAIL [${name}]: ${detail}`);
    process.exit(1);
  }
  passed++;
  console.log(`PASS [${passed}]: ${name} | ${detail}`);
}

async function main() {
  // 1. Clean full 8-sheet template workbook must pass 100% strictly to ₹0.01 / 0.0001g
  const templateBuf = await buildMigrationTemplateWorkbook();
  const okRes = await validateMigrationWorkbook(templateBuf);
  check("Template Strict Pass", okRes.strictPassed === true, `rows=${okRes.totalRows}, errors=${okRes.rejectedCount}, mismatches=${okRes.controlMismatches.length}`);
  check("Customer Due Exact", okRes.totals.customerDueInr === "12500.00", okRes.totals.customerDueInr);
  check("Karigar Fine Exact", okRes.totals.karigarFineG === "10.0000", okRes.totals.karigarFineG);
  check("Raw Vault Fine Exact", okRes.totals.rawVaultFineG === "45.8000", okRes.totals.rawVaultFineG);
  check("Product Net/Fine Exact", okRes.totals.productNetG === "10.0000" && okRes.totals.productFineG === "9.1600", `${okRes.totals.productNetG}g / ${okRes.totals.productFineG}g`);
  check("Combined Fine Gold Exact", okRes.totals.totalFineG === "64.9600", okRes.totals.totalFineG);
  check("Sales Gross/GST Exact", okRes.totals.salesGrossInr === "103000.00" && okRes.totals.salesGstInr === "3000.00", `${okRes.totals.salesGrossInr} / GST ${okRes.totals.salesGstInr}`);
  check("Purchases/GST Exact", okRes.totals.purchasesTotalInr === "51500.00" && okRes.totals.purchasesGstInr === "1500.00", `${okRes.totals.purchasesTotalInr} / GST ${okRes.totals.purchasesGstInr}`);
  check("Expenses Exact", okRes.totals.expensesInr === "15000.00", okRes.totals.expensesInr);

  // 2. Bad ₹1 invoice mismatch, bad purchase overpayment, bad gross-stone, bad fine, unknown purity, bad control total
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Customers").addRows([
    ["name", "phone", "city", "balance_due"],
    ["Meera Patel", "9876543210", "Ahmedabad", 12500],
  ]);
  wb.addWorksheet("Products").addRows([
    ["code", "name", "category", "purity_label", "gross_weight_g", "stone_weight_g", "net_weight_g", "fine_weight_g", "stock_qty", "making_charge_val"],
    ["BAD-WT", "Wrong Net", "Ring", "22K (916)", 5.5, 0.5, 4.8, 4.3968, 1, 500],
    ["BAD-FINE", "Wrong Fine", "Ring", "22K (916)", 5.5, 0.5, 5.0, 4.2, 1, 500],
    ["BAD-PUR", "Wrong Purity", "Ring", "10K (UNKNOWN)", 5.0, 0, 5.0, 2.0, 1, 500],
  ]);
  wb.addWorksheet("Sales_Invoices").addRows([
    ["invoice_no", "sold_date", "customer_name", "subtotal", "discount_amount", "gst_amount", "old_gold_credit", "grand_total", "paid_amount", "balance_due", "payment_mode"],
    ["BAD-INV-1", "2026-12-15", "Meera Patel", 100000, 0, 3000, 0, 102999, 102999, 0, "UPI"], // Off by ₹1!
  ]);
  wb.addWorksheet("Purchases").addRows([
    ["purchase_no", "bill_date", "supplier_name", "supplier_bill_no", "subtotal", "gst_amount", "total_amount", "paid_amount"],
    ["BAD-PUR-1", "2026-12-10", "Shree Bullion", "SB-1", 50000, 1500, 51500, 52000], // Overpaid ₹500!
  ]);
  wb.addWorksheet("Control_Totals").addRows([
    ["metric", "expected"],
    ["total_customer_due", 99999],
  ]);
  const badBuf = Buffer.from(await wb.xlsx.writeBuffer());
  const badRes = await validateMigrationWorkbook(badBuf);

  check("Bad Workbook Blocked", badRes.strictPassed === false, `strictPassed=${badRes.strictPassed}`);
  check("All 5 Row Errors Caught (incl. ₹1 off!)", badRes.rejectedCount === 5, badRes.errors.map((e) => `${e.sheet}:${e.reason}`).join(" | "));
  check("Control Mismatch Caught", badRes.controlMismatches.length === 1 && badRes.controlMismatches[0].diff === "-87499.00", JSON.stringify(badRes.controlMismatches));

  // 3. Bank-grade strictness edge cases: impossible date 2026-02-31, invalid HUID, invalid paymentMode, invalid cashbook account, unknown control key
  const wb2 = new ExcelJS.Workbook();
  wb2.addWorksheet("Products").addRows([
    ["code", "name", "category", "purity_label", "gross_weight_g", "stone_weight_g", "net_weight_g", "stock_qty", "making_charge_val", "huid"],
    ["BAD-HUID", "Bad HUID", "Ring", "22K (916)", 5, 0, 5, 1, 500, "12"],
  ]);
  wb2.addWorksheet("Sales_Invoices").addRows([
    ["invoice_no", "sold_date", "customer_name", "subtotal", "discount_amount", "gst_amount", "old_gold_credit", "grand_total", "paid_amount", "balance_due", "payment_mode"],
    ["BAD-DT", "2026-02-31", "Meera", 10000, 0, 300, 0, 10300, 10300, 0, "UPI"],
    ["BAD-PM", "2026-12-10", "Meera", 10000, 0, 300, 0, 10300, 10300, 0, "CRYPTO"],
  ]);
  wb2.addWorksheet("Cashbook").addRows([
    ["date", "account_name", "direction", "amount", "payment_mode", "reference_type", "description"],
    ["2026-12-10", "TYPO_ACCT", "OUT", 500, "CASH", "EXPENSE", "Bad account"],
  ]);
  wb2.addWorksheet("Control_Totals").addRows([
    ["metric", "expected"],
    ["typo_total_sales", 100],
  ]);
  const sBuf = Buffer.from(await wb2.xlsx.writeBuffer());
  const sRes = await validateMigrationWorkbook(sBuf);
  check("Strict Date/HUID/Mode/Acct Blocked", sRes.strictPassed === false && sRes.rejectedCount === 4, sRes.errors.map((e) => e.reason).join(" | "));
  check("Unknown Control Key Rejected", sRes.controlMismatches.length === 1 && sRes.controlMismatches[0].diff === "KEY_ERROR", JSON.stringify(sRes.controlMismatches));

  console.log(`\nALL ${passed} WORKBOOK MIGRATION ASSERTIONS PASSED!`);
}

void main();
