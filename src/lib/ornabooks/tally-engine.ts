import { D } from "@/lib/decimal";

export type TallyVoucherType =
  | "SALES"
  | "PURCHASE"
  | "RECEIPT"
  | "PAYMENT"
  | "CONTRA"
  | "JOURNAL"
  | "DEBIT_NOTE"
  | "CREDIT_NOTE"
  | "JOB_ISSUE"
  | "JOB_RETURN";

export type TallyGroup =
  | "Capital Account"
  | "Cash-in-Hand"
  | "Bank Accounts"
  | "Sundry Debtors"
  | "Sundry Creditors"
  | "Sales Accounts"
  | "Purchase Accounts"
  | "Duties & Taxes"
  | "Direct Expenses"
  | "Indirect Expenses"
  | "Stock-in-Hand"
  | "Manufacturing Control";

export interface LedgerPosting {
  ledgerName: string;
  group: TallyGroup;
  debit: string;
  credit: string;
}

export interface VoucherForAccounting {
  id: string;
  voucherNo: string;
  voucherType: string;
  sourceType: string;
  partyName: string;
  amountINR: string | number | { toString(): string };
  gstAmountINR: string | number | { toString(): string };
  goldFineG?: string | number | { toString(): string };
  stoneCarat?: string | number | { toString(): string };
  narration: string;
  status: string;
  voucherDate: Date | string;
}

export interface LedgerMeta {
  group: TallyGroup;
  debit: ReturnType<typeof D>;
  credit: ReturnType<typeof D>;
}

const TALLY_LEDGER_GROUPS: Record<string, TallyGroup> = {
  Cash: "Cash-in-Hand",
  "Bank / UPI Account": "Bank Accounts",
  "Sales Account": "Sales Accounts",
  "Sales Return Account": "Sales Accounts",
  "Purchase Account": "Purchase Accounts",
  "Purchase Return Account": "Purchase Accounts",
  "CGST Output": "Duties & Taxes",
  "SGST Output": "Duties & Taxes",
  "CGST Input": "Duties & Taxes",
  "SGST Input": "Duties & Taxes",
  "Direct Expenses": "Direct Expenses",
  "Indirect Expenses": "Indirect Expenses",
  "Stone Stock-in-Hand": "Stock-in-Hand",
  "Gold Vault Stock": "Stock-in-Hand",
  "Job Work Control": "Manufacturing Control",
  "Capital Account": "Capital Account",
};

function money(val: ReturnType<typeof D>): string {
  return val.toDecimalPlaces(2).toFixed(2);
}

export interface ManualLedgerLine {
  ledgerName: string;
  group?: TallyGroup;
  side: "Dr" | "Cr";
  amount: string | number;
}

const MANUAL_TAG = "[[TALLY_LINES:";

export function encodeManualLinesNarration(humanNarration: string, lines: ManualLedgerLine[]): string {
  return `${humanNarration.trim()} ${MANUAL_TAG}${JSON.stringify(lines)}]]`;
}

export function extractManualLines(narration: string): { cleanNarration: string; lines: ManualLedgerLine[] | null } {
  const idx = narration.indexOf(MANUAL_TAG);
  if (idx === -1) return { cleanNarration: narration, lines: null };
  const endIdx = narration.lastIndexOf("]]");
  if (endIdx === -1 || endIdx <= idx) return { cleanNarration: narration, lines: null };
  const clean = narration.slice(0, idx).trim();
  try {
    const parsed = JSON.parse(narration.slice(idx + MANUAL_TAG.length, endIdx));
    if (Array.isArray(parsed) && parsed.length >= 2) {
      return { cleanNarration: clean || "Manual Tally Voucher", lines: parsed };
    }
  } catch {
    // Fallback to standard postings
  }
  return { cleanNarration: clean || narration, lines: null };
}

/**
 * Generates strictly balanced Double-Entry (Dr = Cr) postings for any Tally voucher.
 * Exact Decimal.js arithmetic — zero floating-point drift.
 */
export function buildVoucherPostings(v: VoucherForAccounting): {
  postings: LedgerPosting[];
  totalDebit: string;
  totalCredit: string;
  isBalanced: boolean;
} {
  const gross = D(v.amountINR).toDecimalPlaces(2);
  const gst = D(v.gstAmountINR).toDecimalPlaces(2);
  const halfGst = gst.div(2).toDecimalPlaces(2);
  // Ensure exact penny rounding reconciliation: sgst = gst - cgst
  const cgst = halfGst;
  const sgst = gst.minus(cgst);
  const taxable = gross.minus(gst).gte(0) ? gross.minus(gst) : gross;
  const party = v.partyName?.trim() || "Walk-in Party";

  // Manual multi-line Tally Dr/Cr voucher entry (exact accountant-entered lines)
  const manual = extractManualLines(v.narration || "");
  if (manual.lines) {
    let mDr = D(0);
    let mCr = D(0);
    const mPostings: LedgerPosting[] = manual.lines.map((l) => {
      const amt = D(l.amount).toDecimalPlaces(2);
      const dr = l.side === "Dr" ? amt : D(0);
      const cr = l.side === "Cr" ? amt : D(0);
      mDr = mDr.plus(dr);
      mCr = mCr.plus(cr);
      const name = l.ledgerName.trim() || "Misc Ledger";
      return {
        ledgerName: name,
        group: l.group ?? TALLY_LEDGER_GROUPS[name] ?? (l.side === "Dr" ? "Sundry Debtors" : "Sundry Creditors"),
        debit: money(dr),
        credit: money(cr),
      };
    });
    return {
      postings: mPostings,
      totalDebit: money(mDr),
      totalCredit: money(mCr),
      isBalanced: mDr.minus(mCr).abs().lte(D("0.01")),
    };
  }

  const raw: Array<{ ledgerName: string; group: TallyGroup; dr: ReturnType<typeof D>; cr: ReturnType<typeof D> }> = [];
  const type = v.voucherType.toUpperCase();

  if (type === "SALES") {
    raw.push({ ledgerName: party, group: "Sundry Debtors", dr: gross, cr: D(0) });
    raw.push({ ledgerName: "Sales Account", group: "Sales Accounts", dr: D(0), cr: taxable });
    if (gst.gt(0)) {
      raw.push({ ledgerName: "CGST Output", group: "Duties & Taxes", dr: D(0), cr: cgst });
      raw.push({ ledgerName: "SGST Output", group: "Duties & Taxes", dr: D(0), cr: sgst });
    }
  } else if (type === "PURCHASE") {
    raw.push({ ledgerName: "Purchase Account", group: "Purchase Accounts", dr: taxable, cr: D(0) });
    if (gst.gt(0)) {
      raw.push({ ledgerName: "CGST Input", group: "Duties & Taxes", dr: cgst, cr: D(0) });
      raw.push({ ledgerName: "SGST Input", group: "Duties & Taxes", dr: sgst, cr: D(0) });
    }
    raw.push({ ledgerName: party, group: "Sundry Creditors", dr: D(0), cr: gross });
  } else if (type === "RECEIPT") {
    raw.push({ ledgerName: "Cash", group: "Cash-in-Hand", dr: gross, cr: D(0) });
    raw.push({ ledgerName: party, group: "Sundry Debtors", dr: D(0), cr: gross });
  } else if (type === "PAYMENT") {
    raw.push({ ledgerName: party, group: "Sundry Creditors", dr: gross, cr: D(0) });
    raw.push({ ledgerName: "Bank / UPI Account", group: "Bank Accounts", dr: D(0), cr: gross });
  } else if (type === "CONTRA") {
    raw.push({ ledgerName: "Bank / UPI Account", group: "Bank Accounts", dr: gross, cr: D(0) });
    raw.push({ ledgerName: "Cash", group: "Cash-in-Hand", dr: D(0), cr: gross });
  } else if (type === "DEBIT_NOTE") {
    raw.push({ ledgerName: party, group: "Sundry Creditors", dr: gross, cr: D(0) });
    raw.push({ ledgerName: "Purchase Return Account", group: "Purchase Accounts", dr: D(0), cr: taxable });
    if (gst.gt(0)) {
      raw.push({ ledgerName: "CGST Input", group: "Duties & Taxes", dr: D(0), cr: cgst });
      raw.push({ ledgerName: "SGST Input", group: "Duties & Taxes", dr: D(0), cr: sgst });
    }
  } else if (type === "CREDIT_NOTE") {
    raw.push({ ledgerName: "Sales Return Account", group: "Sales Accounts", dr: taxable, cr: D(0) });
    if (gst.gt(0)) {
      raw.push({ ledgerName: "CGST Output", group: "Duties & Taxes", dr: cgst, cr: D(0) });
      raw.push({ ledgerName: "SGST Output", group: "Duties & Taxes", dr: sgst, cr: D(0) });
    }
    raw.push({ ledgerName: party, group: "Sundry Debtors", dr: D(0), cr: gross });
  } else if (type === "JOB_ISSUE") {
    raw.push({ ledgerName: party, group: "Manufacturing Control", dr: gross, cr: D(0) });
    raw.push({ ledgerName: "Job Work Control", group: "Manufacturing Control", dr: D(0), cr: gross });
  } else if (type === "JOB_RETURN") {
    raw.push({ ledgerName: "Job Work Control", group: "Manufacturing Control", dr: gross, cr: D(0) });
    raw.push({ ledgerName: party, group: "Manufacturing Control", dr: D(0), cr: gross });
  } else {
    // JOURNAL / EXPENSE / fallback
    raw.push({ ledgerName: "Indirect Expenses", group: "Indirect Expenses", dr: taxable, cr: D(0) });
    if (gst.gt(0)) {
      raw.push({ ledgerName: "CGST Input", group: "Duties & Taxes", dr: cgst, cr: D(0) });
      raw.push({ ledgerName: "SGST Input", group: "Duties & Taxes", dr: sgst, cr: D(0) });
    }
    raw.push({ ledgerName: party, group: "Sundry Creditors", dr: D(0), cr: gross });
  }

  let totalDr = D(0);
  let totalCr = D(0);
  const postings: LedgerPosting[] = raw.map((r) => {
    totalDr = totalDr.plus(r.dr);
    totalCr = totalCr.plus(r.cr);
    return {
      ledgerName: r.ledgerName,
      group: r.group,
      debit: money(r.dr),
      credit: money(r.cr),
    };
  });

  return {
    postings,
    totalDebit: money(totalDr),
    totalCredit: money(totalCr),
    isBalanced: totalDr.minus(totalCr).abs().lte(D("0.01")),
  };
}

export interface TrialBalanceRow {
  ledgerName: string;
  group: TallyGroup;
  totalDebit: string;
  totalCredit: string;
  closingAmount: string;
  closingSide: "Dr" | "Cr";
}

export function computeAccountingStatements(params: {
  vouchers: VoucherForAccounting[];
  stoneStockValueINR: string | number;
  goldStockValueINR?: string | number;
}) {
  const activeVouchers = params.vouchers.filter((v) => v.status !== "REJECTED");
  const ledgerMap = new Map<string, LedgerMeta>();

  function add(ledgerName: string, group: TallyGroup, dr: ReturnType<typeof D>, cr: ReturnType<typeof D>) {
    const existing = ledgerMap.get(ledgerName);
    if (existing) {
      existing.debit = existing.debit.plus(dr);
      existing.credit = existing.credit.plus(cr);
    } else {
      ledgerMap.set(ledgerName, { group: TALLY_LEDGER_GROUPS[ledgerName] ?? group, debit: dr, credit: cr });
    }
  }

  const dayBook = activeVouchers.map((v) => {
    const built = buildVoucherPostings(v);
    for (const p of built.postings) {
      add(p.ledgerName, p.group, D(p.debit), D(p.credit));
    }
    return {
      ...v,
      amountINR: money(D(v.amountINR)),
      gstAmountINR: money(D(v.gstAmountINR)),
      postings: built.postings,
      totalDebit: built.totalDebit,
      totalCredit: built.totalCredit,
      isBalanced: built.isBalanced,
    };
  });

  // Trial Balance
  let tbTotalDr = D(0);
  let tbTotalCr = D(0);
  const trialBalance: TrialBalanceRow[] = Array.from(ledgerMap.entries())
    .sort(([a, ga], [b, gb]) => ga.group.localeCompare(gb.group) || a.localeCompare(b))
    .map(([ledgerName, meta]) => {
      tbTotalDr = tbTotalDr.plus(meta.debit);
      tbTotalCr = tbTotalCr.plus(meta.credit);
      const diff = meta.debit.minus(meta.credit);
      return {
        ledgerName,
        group: meta.group,
        totalDebit: money(meta.debit),
        totalCredit: money(meta.credit),
        closingAmount: money(diff.abs()),
        closingSide: diff.gte(0) ? "Dr" : "Cr",
      };
    });

  // Helper to get net Dr-Cr or Cr-Dr for a ledger
  const getDr = (name: string) => (ledgerMap.get(name)?.debit ?? D(0)).minus(ledgerMap.get(name)?.credit ?? D(0));
  const getCr = (name: string) => (ledgerMap.get(name)?.credit ?? D(0)).minus(ledgerMap.get(name)?.debit ?? D(0));

  // Profit & Loss A/c
  const salesGross = getCr("Sales Account").gt(0) ? getCr("Sales Account") : D(0);
  const salesReturns = getDr("Sales Return Account").gt(0) ? getDr("Sales Return Account") : D(0);
  const netSales = salesGross.minus(salesReturns);

  const purchasesGross = getDr("Purchase Account").gt(0) ? getDr("Purchase Account") : D(0);
  const purchaseReturns = getCr("Purchase Return Account").gt(0) ? getCr("Purchase Return Account") : D(0);
  const netPurchases = purchasesGross.minus(purchaseReturns);

  const directExpenses = getDr("Direct Expenses").gt(0) ? getDr("Direct Expenses") : D(0);
  const indirectExpenses = getDr("Indirect Expenses").gt(0) ? getDr("Indirect Expenses") : D(0);

  const grossProfit = netSales.minus(netPurchases).minus(directExpenses);
  const netProfit = grossProfit.minus(indirectExpenses);

  // GST Summary (GSTR-1 / GSTR-3B Style)
  const outputCgst = getCr("CGST Output").gt(0) ? getCr("CGST Output") : D(0);
  const outputSgst = getCr("SGST Output").gt(0) ? getCr("SGST Output") : D(0);
  const outputTotal = outputCgst.plus(outputSgst);

  const inputCgst = getDr("CGST Input").gt(0) ? getDr("CGST Input") : D(0);
  const inputSgst = getDr("SGST Input").gt(0) ? getDr("SGST Input") : D(0);
  const inputTotal = inputCgst.plus(inputSgst);

  const netGstDiff = outputTotal.minus(inputTotal);

  // Balance Sheet (Trading + Assets vs Liabilities)
  const assets: Array<{ label: string; group: string; amount: string }> = [];
  const liabilities: Array<{ label: string; group: string; amount: string }> = [];

  for (const row of trialBalance) {
    if (["Cash-in-Hand", "Bank Accounts", "Sundry Debtors", "Stock-in-Hand"].includes(row.group) && row.closingSide === "Dr" && D(row.closingAmount).gt(0)) {
      assets.push({ label: row.ledgerName, group: row.group, amount: row.closingAmount });
    } else if (["Sundry Creditors", "Capital Account"].includes(row.group) && row.closingSide === "Cr" && D(row.closingAmount).gt(0)) {
      liabilities.push({ label: row.ledgerName, group: row.group, amount: row.closingAmount });
    }
  }

  const stoneStock = D(params.stoneStockValueINR || 0);
  const goldStock = D(params.goldStockValueINR || 0);
  if (stoneStock.gt(0)) assets.push({ label: "Closing Stone Stock (Weighted Avg)", group: "Stock-in-Hand", amount: money(stoneStock) });
  if (goldStock.gt(0)) assets.push({ label: "Closing Gold Stock (Estimated)", group: "Stock-in-Hand", amount: money(goldStock) });
  if (netGstDiff.lt(0)) {
    assets.push({ label: "GST Input Tax Credit (ITC)", group: "Duties & Taxes", amount: money(netGstDiff.abs()) });
  } else if (netGstDiff.gt(0)) {
    liabilities.push({ label: "Net GST Payable", group: "Duties & Taxes", amount: money(netGstDiff) });
  }

  if (netProfit.gte(0)) {
    liabilities.push({ label: "Profit & Loss A/c (Net Profit)", group: "Reserves & Surplus", amount: money(netProfit) });
  } else {
    assets.push({ label: "Profit & Loss A/c (Net Loss)", group: "Misc. Losses", amount: money(netProfit.abs()) });
  }

  const totalAssets = assets.reduce((a, r) => a.plus(D(r.amount)), D(0));
  const totalLiabilities = liabilities.reduce((a, r) => a.plus(D(r.amount)), D(0));

  return {
    dayBook,
    trialBalance: {
      rows: trialBalance,
      totalDebit: money(tbTotalDr),
      totalCredit: money(tbTotalCr),
      difference: money(tbTotalDr.minus(tbTotalCr).abs()),
      isBalanced: tbTotalDr.minus(tbTotalCr).abs().lte(D("0.01")),
    },
    profitAndLoss: {
      salesGross: money(salesGross),
      salesReturns: money(salesReturns),
      netSales: money(netSales),
      purchasesGross: money(purchasesGross),
      purchaseReturns: money(purchaseReturns),
      netPurchases: money(netPurchases),
      directExpenses: money(directExpenses),
      grossProfit: money(grossProfit),
      indirectExpenses: money(indirectExpenses),
      netProfit: money(netProfit),
    },
    balanceSheet: {
      assets,
      liabilities,
      totalAssets: money(totalAssets),
      totalLiabilities: money(totalLiabilities),
      difference: money(totalAssets.minus(totalLiabilities).abs()),
      note: "Closing stock values are included for live visibility; reconcile opening capital before statutory filing.",
    },
    gstSummary: {
      outputCgst: money(outputCgst),
      outputSgst: money(outputSgst),
      outputTotal: money(outputTotal),
      inputCgst: money(inputCgst),
      inputSgst: money(inputSgst),
      inputTotal: money(inputTotal),
      netPayable: netGstDiff.gt(0) ? money(netGstDiff) : "0.00",
      itcAvailable: netGstDiff.lt(0) ? money(netGstDiff.abs()) : "0.00",
    },
  };
}

function escapeXml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toTallyDate(date: Date | string): string {
  const d = new Date(date);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Generates TRUE double-entry Tally Prime / ERP 9 compatible XML with balanced
 * ALLLEDGERENTRIES.LIST (including CGST/SGST Output & Input ledgers).
 */
export function buildDoubleEntryTallyXml(companyName: string, vouchers: VoucherForAccounting[]): string {
  const tallyTypeMap: Record<string, string> = {
    SALES: "Sales",
    PURCHASE: "Purchase",
    RECEIPT: "Receipt",
    PAYMENT: "Payment",
    CONTRA: "Contra",
    DEBIT_NOTE: "Debit Note",
    CREDIT_NOTE: "Credit Note",
    JOB_ISSUE: "Material Out",
    JOB_RETURN: "Material In",
    JOURNAL: "Journal",
  };

  const messages = vouchers
    .map((v) => {
      const tType = tallyTypeMap[v.voucherType] ?? "Journal";
      const tDate = toTallyDate(v.voucherDate);
      const { postings } = buildVoucherPostings(v);
      const entriesXml = postings
        .map((p) => {
          const isDr = D(p.debit).gt(0);
          const amt = isDr ? `-${p.debit}` : p.credit;
          return `            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(p.ledgerName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${isDr ? "Yes" : "No"}</ISDEEMEDPOSITIVE>
              <AMOUNT>${amt}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>`;
        })
        .join("\n");

      return `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escapeXml(tType)}" ACTION="Create">
            <DATE>${tDate}</DATE>
            <VOUCHERNUMBER>${escapeXml(v.voucherNo)}</VOUCHERNUMBER>
            <VOUCHERTYPENAME>${escapeXml(tType)}</VOUCHERTYPENAME>
            <PARTYLEDGERNAME>${escapeXml(v.partyName)}</PARTYLEDGERNAME>
            <NARRATION>${escapeXml(extractManualLines(v.narration || "").cleanNarration)}</NARRATION>
${entriesXml}
          </VOUCHER>
        </TALLYMESSAGE>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${messages}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
