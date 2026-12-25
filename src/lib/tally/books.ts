import Decimal from "decimal.js";
import { D, type NumericInput } from "@/lib/decimal";

/**
 * Double-entry rules for the Tally-style books (phase 1).
 * Pure functions only. Every voucher must balance (total debit = total credit).
 * Ledger balances use one convention everywhere: positive = Debit, negative = Credit.
 */

export const TALLY_VOUCHER_TYPES = ["PAYMENT", "RECEIPT", "SALES", "PURCHASE"] as const;
export type TallyVoucherType = (typeof TALLY_VOUCHER_TYPES)[number];

export const ACCOUNT_GROUPS = [
  "CASH", "BANK", "DEBTORS", "CREDITORS", "SALES", "PURCHASE", "DUTIES", "CAPITAL", "EXPENSE", "OTHER",
] as const;
export type AccountGroup = (typeof ACCOUNT_GROUPS)[number];

/** Accounts every company starts with. Party ledgers (customers, suppliers) are added as needed. */
export const DEFAULT_ACCOUNTS: ReadonlyArray<{ code: string; name: string; group: AccountGroup }> = [
  { code: "CASH", name: "Cash", group: "CASH" },
  { code: "BANK", name: "Bank", group: "BANK" },
  { code: "SALES", name: "Sales Account", group: "SALES" },
  { code: "MAKING", name: "Making Charges", group: "SALES" },
  { code: "PURCHASE", name: "Purchase Account", group: "PURCHASE" },
  { code: "GST_OUT", name: "GST Output (payable)", group: "DUTIES" },
  { code: "GST_IN", name: "GST Input (receivable)", group: "DUTIES" },
  { code: "CAPITAL", name: "Capital", group: "CAPITAL" },
];

const round2 = (v: Decimal) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export interface DraftLine {
  accountId: string;
  dr?: NumericInput;
  cr?: NumericInput;
}

export interface PostedLine {
  accountId: string;
  dr: string;
  cr: string;
}

function amountOf(value: NumericInput | undefined, label: string): Decimal {
  const v = D(value ?? 0);
  if (v.isNaN()) throw new Error(`${label} is not a number`);
  if (v.lt(0)) throw new Error(`${label} cannot be negative`);
  if (v.decimalPlaces() > 2) throw new Error(`${label} must have at most 2 decimals`);
  return v;
}

/** Checks a voucher's lines and returns them in posted form. Refuses anything that does not balance. */
export function validateVoucherLines(lines: DraftLine[]): { lines: PostedLine[]; total: string } {
  if (lines.length < 2) throw new Error("A voucher needs at least two lines");
  let totalDr = D(0);
  let totalCr = D(0);
  const posted: PostedLine[] = [];
  lines.forEach((line, i) => {
    if (!line.accountId) throw new Error(`Line ${i + 1} has no account`);
    const dr = amountOf(line.dr, `Line ${i + 1} debit`);
    const cr = amountOf(line.cr, `Line ${i + 1} credit`);
    if (dr.gt(0) === cr.gt(0)) throw new Error(`Line ${i + 1} must have either a debit or a credit amount`);
    totalDr = totalDr.plus(dr);
    totalCr = totalCr.plus(cr);
    posted.push({ accountId: line.accountId, dr: dr.toFixed(2), cr: cr.toFixed(2) });
  });
  if (!totalDr.eq(totalCr)) {
    throw new Error(`Debit and credit do not match (difference ₹${totalDr.minus(totalCr).abs().toFixed(2)})`);
  }
  return { lines: posted, total: totalDr.toFixed(2) };
}

/** Drops zero-amount lines (e.g. a 0 GST line) so they are not posted. */
function withoutZeroLines(lines: DraftLine[]): DraftLine[] {
  return lines.filter((l) => D(l.dr ?? 0).gt(0) || D(l.cr ?? 0).gt(0));
}

/** Customer sale. Party is debited the full bill. GST is charged on goods + making, like the POS invoice. */
export function buildSalesLines(input: {
  partyAccountId: string;
  salesAccountId: string;
  makingAccountId: string;
  gstOutAccountId: string;
  goods: NumericInput;
  making: NumericInput;
  gstPct: NumericInput;
}) {
  const goods = amountOf(input.goods, "Goods value");
  const making = amountOf(input.making, "Making charge");
  const pct = D(input.gstPct);
  if (pct.lt(0) || pct.gt(28)) throw new Error("GST must be between 0 and 28");
  const taxable = goods.plus(making);
  const gst = round2(taxable.mul(pct).div(100));
  const total = taxable.plus(gst);
  return {
    lines: withoutZeroLines([
      { accountId: input.partyAccountId, dr: total },
      { accountId: input.salesAccountId, cr: goods },
      { accountId: input.makingAccountId, cr: making },
      { accountId: input.gstOutAccountId, cr: gst },
    ]),
    taxable: taxable.toFixed(2),
    gst: gst.toFixed(2),
    total: total.toFixed(2),
  };
}

/** Purchase from a supplier. Input GST is recorded as a receivable. */
export function buildPurchaseLines(input: {
  partyAccountId: string;
  purchaseAccountId: string;
  gstInAccountId: string;
  amount: NumericInput;
  gstPct: NumericInput;
}) {
  const amount = amountOf(input.amount, "Purchase amount");
  const pct = D(input.gstPct);
  if (pct.lt(0) || pct.gt(28)) throw new Error("GST must be between 0 and 28");
  const gst = round2(amount.mul(pct).div(100));
  const total = amount.plus(gst);
  return {
    lines: withoutZeroLines([
      { accountId: input.purchaseAccountId, dr: amount },
      { accountId: input.gstInAccountId, dr: gst },
      { accountId: input.partyAccountId, cr: total },
    ]),
    gst: gst.toFixed(2),
    total: total.toFixed(2),
  };
}

/** Money paid out to a party (supplier, karigar, expense payee), from cash or bank. */
export function buildPaymentLines(input: { partyAccountId: string; paidFromAccountId: string; amount: NumericInput }) {
  const amount = amountOf(input.amount, "Payment amount");
  return {
    lines: withoutZeroLines([
      { accountId: input.partyAccountId, dr: amount },
      { accountId: input.paidFromAccountId, cr: amount },
    ]),
  };
}

/** Money received from a party (customer), into cash or bank. */
export function buildReceiptLines(input: { partyAccountId: string; paidToAccountId: string; amount: NumericInput }) {
  const amount = amountOf(input.amount, "Receipt amount");
  return {
    lines: withoutZeroLines([
      { accountId: input.paidToAccountId, dr: amount },
      { accountId: input.partyAccountId, cr: amount },
    ]),
  };
}

export interface StatementRow {
  date: string;
  voucherNo: string;
  narration: string;
  dr: string;
  cr: string;
  balance: string;
  side: "Dr" | "Cr" | "Nil";
}

/**
 * Account statement with running balance. openingBalance is signed (positive = Dr).
 * entries must already be in date order.
 */
export function ledgerStatement(
  openingBalance: NumericInput,
  entries: Array<{ date: string; voucherNo: string; narration: string; dr: NumericInput; cr: NumericInput }>
): { rows: StatementRow[]; closing: string; closingSide: "Dr" | "Cr" | "Nil" } {
  let balance = D(openingBalance);
  const rows: StatementRow[] = entries.map((e) => {
    const dr = D(e.dr);
    const cr = D(e.cr);
    balance = balance.plus(dr).minus(cr);
    return {
      date: e.date,
      voucherNo: e.voucherNo,
      narration: e.narration,
      dr: dr.toFixed(2),
      cr: cr.toFixed(2),
      balance: balance.abs().toFixed(2),
      side: balance.isZero() ? "Nil" : balance.gt(0) ? "Dr" : "Cr",
    };
  });
  return {
    rows,
    closing: balance.abs().toFixed(2),
    closingSide: balance.isZero() ? "Nil" : balance.gt(0) ? "Dr" : "Cr",
  };
}

export interface TrialRow {
  accountId: string;
  code: string;
  name: string;
  group: AccountGroup;
  debit: string;
  credit: string;
}

/** Trial balance: every account's closing balance shown in the Debit or Credit column. */
export function trialBalance(
  accounts: Array<{ id: string; code: string; name: string; group: AccountGroup; openingBalance: NumericInput }>,
  lines: PostedLine[]
): { rows: TrialRow[]; totalDebit: string; totalCredit: string; balanced: boolean; difference: string } {
  const known = new Set(accounts.map((a) => a.id));
  const movement = new Map<string, Decimal>();
  for (const line of lines) {
    if (!known.has(line.accountId)) throw new Error(`Voucher line uses an unknown account ${line.accountId}`);
    movement.set(line.accountId, (movement.get(line.accountId) ?? D(0)).plus(D(line.dr)).minus(D(line.cr)));
  }
  let totalDebit = D(0);
  let totalCredit = D(0);
  const rows: TrialRow[] = accounts.map((a) => {
    const closing = D(a.openingBalance).plus(movement.get(a.id) ?? D(0));
    const debit = closing.gt(0) ? closing : D(0);
    const credit = closing.lt(0) ? closing.negated() : D(0);
    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
    return { accountId: a.id, code: a.code, name: a.name, group: a.group, debit: debit.toFixed(2), credit: credit.toFixed(2) };
  });
  return {
    rows,
    totalDebit: totalDebit.toFixed(2),
    totalCredit: totalCredit.toFixed(2),
    balanced: totalDebit.eq(totalCredit),
    difference: totalDebit.minus(totalCredit).abs().toFixed(2),
  };
}
