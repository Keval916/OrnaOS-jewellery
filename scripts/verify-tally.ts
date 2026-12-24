/**
 * Books verification (Tally phase 1). Run with: npx tsx scripts/verify-tally.ts
 * Expected values were worked out by hand; the arithmetic is written next to each check.
 */
import assert from "node:assert/strict";
import {
  buildPaymentLines,
  buildPurchaseLines,
  buildReceiptLines,
  buildSalesLines,
  ledgerStatement,
  trialBalance,
  validateVoucherLines,
  type PostedLine,
} from "../src/lib/tally/books";

let checks = 0;
function check(label: string, actual: unknown, expected: unknown) {
  checks += 1;
  assert.deepEqual(actual, expected, label);
}
function refuses(label: string, fn: () => unknown, pattern: RegExp) {
  checks += 1;
  assert.throws(fn, pattern, label);
}

// Account ids used by the fixtures
const CASH = "acc_cash", BANK = "acc_bank", SALES = "acc_sales", MAKING = "acc_making", PURCHASE = "acc_purchase";
const GST_OUT = "acc_gst_out", GST_IN = "acc_gst_in", CAPITAL = "acc_capital";
const RAMESH = "cust_ramesh", MEHTA = "sup_mehta", KARIGAR = "sup_bhikhabhai";

// ---------- A. Voucher rules ----------
// A1: sale. Goods 100000 + making 10000 = taxable 110000. GST 3% = 3300. Total 113300.
const sale = buildSalesLines({ partyAccountId: RAMESH, salesAccountId: SALES, makingAccountId: MAKING, gstOutAccountId: GST_OUT, goods: 100000, making: 10000, gstPct: 3 });
check("A1 sale gst", sale.gst, "3300.00");
check("A1 sale total", sale.total, "113300.00");
check("A1 sale line count", sale.lines.length, 4);
const saleCheck = validateVoucherLines(sale.lines);
check("A1 sale balances", saleCheck.total, "113300.00");

// A2: half-up rounding. Goods 10.10 at 5% GST = 0.505, which rounds to 0.51 (banker's rounding would give 0.50).
const rounding = buildSalesLines({ partyAccountId: RAMESH, salesAccountId: SALES, makingAccountId: MAKING, gstOutAccountId: GST_OUT, goods: "10.10", making: 0, gstPct: 5 });
check("A2 half-up gst", rounding.gst, "0.51");
check("A2 half-up total", rounding.total, "10.61");
check("A2 zero making line dropped", rounding.lines.length, 3);

// A3: purchase. 100000 + 3% input GST 3000. Party credited 103000.
const purchase = buildPurchaseLines({ partyAccountId: MEHTA, purchaseAccountId: PURCHASE, gstInAccountId: GST_IN, amount: 100000, gstPct: 3 });
check("A3 purchase gst", purchase.gst, "3000.00");
check("A3 purchase total", purchase.total, "103000.00");
validateVoucherLines(purchase.lines);

// A4: payment 100000 from bank to supplier, and receipt 50000 into cash from customer.
const payment = buildPaymentLines({ partyAccountId: MEHTA, paidFromAccountId: BANK, amount: 100000 });
check("A4 payment lines", validateVoucherLines(payment.lines).total, "100000.00");
const receipt = buildReceiptLines({ partyAccountId: RAMESH, paidToAccountId: CASH, amount: 50000 });
check("A4 receipt lines", validateVoucherLines(receipt.lines).total, "50000.00");

// A5: refusals
refuses("A5 unbalanced refused", () => validateVoucherLines([{ accountId: CASH, dr: 100 }, { accountId: BANK, cr: 90 }]), /do not match \(difference ₹10\.00\)/);
refuses("A5 three decimals refused", () => buildPaymentLines({ partyAccountId: MEHTA, paidFromAccountId: BANK, amount: "10.005" }), /at most 2 decimals/);
refuses("A5 zero line refused", () => validateVoucherLines([{ accountId: CASH, dr: 0, cr: 0 }, { accountId: BANK, cr: 0 }]), /either a debit or a credit/);
refuses("A5 both sides refused", () => validateVoucherLines([{ accountId: CASH, dr: 5, cr: 5 }, { accountId: BANK, cr: 0 }]), /either a debit or a credit/);
refuses("A5 single line refused", () => validateVoucherLines([{ accountId: CASH, dr: 5 }]), /at least two lines/);
refuses("A5 negative refused", () => buildReceiptLines({ partyAccountId: RAMESH, paidToAccountId: CASH, amount: -5 }), /cannot be negative/);
refuses("A5 GST above 28 refused", () => buildSalesLines({ partyAccountId: RAMESH, salesAccountId: SALES, makingAccountId: MAKING, gstOutAccountId: GST_OUT, goods: 100, making: 0, gstPct: 30 }), /between 0 and 28/);
refuses("A5 no account refused", () => validateVoucherLines([{ accountId: "", dr: 5 }, { accountId: BANK, cr: 5 }]), /has no account/);

// ---------- B. Ledger statement ----------
// Cash opening 85000 Dr. Receipt +50000 Dr -> 135000. Karigar payment -12000 Cr -> 123000 Dr.
const cash = ledgerStatement(85000, [
  { date: "2026-12-24", voucherNo: "RCT-0001", narration: "Receipt", dr: 50000, cr: 0 },
  { date: "2026-12-24", voucherNo: "PMT-0002", narration: "Payment", dr: 0, cr: 12000 },
]);
check("B1 cash running balance", cash.rows.map((r) => r.balance), ["135000.00", "123000.00"]);
check("B1 cash closing", [cash.closing, cash.closingSide], ["123000.00", "Dr"]);

// B2: balance turns into a credit. Opening 0, credit 500 -> 500 Cr.
const credit = ledgerStatement(0, [{ date: "2026-12-24", voucherNo: "PMT-0009", narration: "x", dr: 0, cr: 500 }]);
check("B2 credit side", [credit.closing, credit.closingSide], ["500.00", "Cr"]);

// ---------- C. Trial balance from the sample books ----------
const accounts = [
  { id: CASH, code: "CASH", name: "Cash", group: "CASH" as const, openingBalance: 85000 },
  { id: BANK, code: "BANK", name: "Bank", group: "BANK" as const, openingBalance: 420000 },
  { id: CAPITAL, code: "CAPITAL", name: "Capital", group: "CAPITAL" as const, openingBalance: -505000 },
  { id: SALES, code: "SALES", name: "Sales", group: "SALES" as const, openingBalance: 0 },
  { id: MAKING, code: "MAKING", name: "Making", group: "SALES" as const, openingBalance: 0 },
  { id: PURCHASE, code: "PURCHASE", name: "Purchase", group: "PURCHASE" as const, openingBalance: 0 },
  { id: GST_OUT, code: "GST_OUT", name: "GST Output", group: "DUTIES" as const, openingBalance: 0 },
  { id: GST_IN, code: "GST_IN", name: "GST Input", group: "DUTIES" as const, openingBalance: 0 },
  { id: RAMESH, code: "P-RAMESH", name: "Ramesh Patel", group: "DEBTORS" as const, openingBalance: 0 },
  { id: MEHTA, code: "P-MEHTA", name: "Mehta Gems", group: "CREDITORS" as const, openingBalance: 0 },
  { id: KARIGAR, code: "P-BHIKHABHAI", name: "Bhikhabhai (karigar)", group: "CREDITORS" as const, openingBalance: 0 },
];
// Five vouchers: sale to Ramesh, receipt from Ramesh, purchase from Mehta, payment to Mehta, karigar payment.
const vouchers: PostedLine[][] = [
  validateVoucherLines(sale.lines).lines,
  validateVoucherLines(receipt.lines).lines,
  validateVoucherLines(purchase.lines).lines,
  validateVoucherLines(payment.lines).lines,
  validateVoucherLines(buildPaymentLines({ partyAccountId: KARIGAR, paidFromAccountId: CASH, amount: 12000 }).lines).lines,
];
const allLines = vouchers.flat();
const tb = trialBalance(accounts, allLines);
const row = (id: string) => tb.rows.find((r) => r.accountId === id)!;

check("C1 cash closing Dr", [row(CASH).debit, row(CASH).credit], ["123000.00", "0.00"]);
check("C2 bank closing Dr", row(BANK).debit, "320000.00");
check("C3 capital Cr", [row(CAPITAL).debit, row(CAPITAL).credit], ["0.00", "505000.00"]);
check("C4 Ramesh owes Dr 63300", row(RAMESH).debit, "63300.00");
check("C5 Mehta we owe Cr 3000", [row(MEHTA).debit, row(MEHTA).credit], ["0.00", "3000.00"]);
check("C6 karigar advance Dr 12000", row(KARIGAR).debit, "12000.00");
check("C7 GST output Cr 3300", row(GST_OUT).credit, "3300.00");
check("C8 GST input Dr 3000", row(GST_IN).debit, "3000.00");
check("C9 totals equal", [tb.totalDebit, tb.totalCredit, tb.balanced], ["621300.00", "621300.00", true]);

// C10: opening balances that do not balance are reported, not hidden.
const broken = trialBalance([{ id: CASH, code: "CASH", name: "Cash", group: "CASH", openingBalance: 100 }], []);
check("C10 unbalanced flagged", [broken.balanced, broken.difference], [false, "100.00"]);
refuses("C11 unknown account refused", () => trialBalance(accounts, [{ accountId: "ghost", dr: "1.00", cr: "0.00" }]), /unknown account/);

console.log(`BOOKS VERIFY OK: ${checks} checks passed`);
