import {
  analyzeSheetsAndProposeFixes,
  applyApprovedFixesAndValidate,
  inspectWorkbookRowByRow,
  parseTallyXmlToSheets,
  type AuditStreamEvent,
} from "../src/lib/migration/smart-assist";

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
  // 1. Clean Tally XML -> AI checks every row 1-by-1 -> autoImportReady === true!
  const tallyXml = `
  <ENVELOPE>
    <LEDGER NAME="Meera Patel">
      <NAME>Meera Patel</NAME>
      <PARENT>Sundry Debtors</PARENT>
      <LEDGERMOBILE>9876543210</LEDGERMOBILE>
      <STATENAME>Gujarat</STATENAME>
      <OPENINGBALANCE>-12500.00</OPENINGBALANCE>
    </LEDGER>
    <LEDGER NAME="Shree Bullion">
      <NAME>Shree Bullion</NAME>
      <PARENT>Sundry Creditors</PARENT>
      <LEDGERMOBILE>9825011223</LEDGERMOBILE>
      <PARTYGSTIN>24ABCDE1234F1Z5</PARTYGSTIN>
      <OPENINGBALANCE>0</OPENINGBALANCE>
    </LEDGER>
    <VOUCHER VCHTYPE="Sales">
      <VOUCHERNUMBER>TLY-001</VOUCHERNUMBER>
      <DATE>20261215</DATE>
      <PARTYLEDGERNAME>Meera Patel</PARTYLEDGERNAME>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>Meera Patel</LEDGERNAME>
        <AMOUNT>-103000.00</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>CGST</LEDGERNAME>
        <AMOUNT>1500.00</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>SGST</LEDGERNAME>
        <AMOUNT>1500.00</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
    </VOUCHER>
  </ENVELOPE>`;
  const tSheets = parseTallyXmlToSheets(tallyXml);
  const events: AuditStreamEvent[] = [];
  const tAudit = await inspectWorkbookRowByRow(tSheets, (e) => events.push(e));
  const rowEvents = events.filter((e) => e.type === "row_check");

  check("Tally XML Parsed", tSheets.length === 3, tSheets.map((s) => `${s.name}:${s.rows.length}`).join(", "));
  check("Row-by-Row Events Match Exact Rows", rowEvents.length === 3 && tAudit.totalRows === 3, `events=${rowEvents.length}, total=${tAudit.totalRows}`);
  check("Clean Tally XML Auto-Import Ready", tAudit.autoImportReady === true, tAudit.verdictMessage);
  check(
    "Tally Sales/GST Exact",
    tAudit.validation.totals.salesGrossInr === "103000.00" && tAudit.validation.totals.salesGstInr === "3000.00",
    JSON.stringify(tAudit.validation.totals)
  );

  // 2. Messy Marg/Ornate synonym headers + formatting + hisab + split CGST/SGST mismatch
  const messySheets = [
    {
      name: "Products",
      headers: ["code", "name", "category", "tunch", "gr_wt", "less_wt", "net_wt", "fn_wt", "pcs", "making_chg"],
      rows: [
        {
          code: "m-001",
          name: "22K Ring",
          category: "Ring",
          tunch: "916",
          gr_wt: "5.5",
          less_wt: "0.5",
          net_wt: "4.8",
          fn_wt: "4.58",
          pcs: "1",
          making_chg: "₹1,200",
        },
      ],
    },
    {
      name: "Sales_Invoices",
      headers: ["inv_no", "sold_date", "cust_name", "taxable", "discount_amount", "cgst", "sgst", "gst_amount", "old_gold_credit", "grand_total", "paid_amount", "balance_due", "payment_mode"],
      rows: [
        {
          inv_no: "S-001",
          sold_date: "15/12/2026",
          cust_name: "Meera Patel",
          taxable: "₹1,00,000",
          discount_amount: "0",
          cgst: "1500",
          sgst: "1500",
          gst_amount: "2900", // wrong! CGST+SGST = 3000
          old_gold_credit: "0",
          grand_total: "102999", // wrong! should be 103000
          paid_amount: "103000",
          balance_due: "0",
          payment_mode: "gpay",
        },
      ],
    },
    {
      name: "Customers",
      headers: ["party_name", "mob_no", "city", "closing_bal"],
      rows: [{ party_name: "Meera Patel", mob_no: "+91 98765-43210", city: "Ahmedabad", closing_bal: "₹12,500" }],
    },
  ];

  const mAudit = await inspectWorkbookRowByRow(messySheets);
  check("Synonym Headers Auto-Mapped", mAudit.headerMappings.length >= 8, `mapped=${mAudit.headerMappings.length}`);
  check("Messy File Stops Auto-Import", mAudit.autoImportReady === false, mAudit.verdictMessage);
  check(
    "AI Found Format + Split GST + Hisab Fixes",
    mAudit.formattingFixes.length >= 6 && mAudit.calculationFixes.length === 3,
    `fmt=${mAudit.formattingFixes.length}, calc=${mAudit.calculationFixes.length}`
  );

  // Legacy helper check
  const legacyProposals = analyzeSheetsAndProposeFixes(messySheets);
  check("Legacy Helper Compatible", legacyProposals.length >= 5, `legacy=${legacyProposals.length}`);

  // BEFORE approval: MUST be BLOCKED!
  const before = await applyApprovedFixesAndValidate(messySheets, [...mAudit.formattingFixes, ...mAudit.calculationFixes], []);
  check("Unapproved Messy File Blocked", before.validation.strictPassed === false, `rejected=${before.validation.rejectedCount}`);

  // AFTER Owner approves all proposed fixes: MUST PASS 100%!
  const allFixes = [...mAudit.formattingFixes, ...mAudit.calculationFixes];
  const after = await applyApprovedFixesAndValidate(
    mAudit.normalizedSheets,
    allFixes,
    allFixes.map((p) => p.id)
  );
  check(
    "Approved AI Fixes Pass Strictly",
    after.validation.strictPassed === true,
    `applied=${after.appliedCount}, errors=${after.validation.rejectedCount}`
  );
  check(
    "After-Fix Totals Exact",
    after.validation.totals.salesGrossInr === "103000.00" &&
      after.validation.totals.salesGstInr === "3000.00" &&
      after.validation.totals.customerDueInr === "12500.00" &&
      after.validation.totals.productFineG === "4.5800",
    JSON.stringify(after.validation.totals)
  );

  // 3. Dangerous / ambiguous data -> AI MUST REFUSE TO GUESS & raise HUMAN REVIEW BLOCKERS!
  const dangerousSheets = [
    {
      name: "Products",
      headers: ["code", "name", "purity_label", "gross_weight_g", "stone_weight_g", "net_weight_g", "huid", "stock_qty"],
      rows: [
        { code: "BAD-1", name: "Unknown Purity", purity_label: "mix gold", gross_weight_g: "10", stone_weight_g: "0", net_weight_g: "10", huid: "123", stock_qty: "1" },
        { code: "BAD-1", name: "Dup + Net>Gross", purity_label: "22K (916)", gross_weight_g: "5", stone_weight_g: "0", net_weight_g: "6", huid: "", stock_qty: "1" },
      ],
    },
    {
      name: "Suppliers",
      headers: ["name", "phone", "gstin", "balance_payable"],
      rows: [{ name: "Bad GST Vendor", phone: "9876543210", gstin: "INVALIDGST", balance_payable: "0" }],
    },
    {
      name: "Purchases",
      headers: ["purchase_no", "bill_date", "supplier_name", "subtotal", "gst_amount", "total_amount", "paid_amount"],
      rows: [
        {
          purchase_no: "P-99",
          bill_date: "2026-02-31", // impossible calendar date!
          supplier_name: "Ghost Supplier", // missing from Suppliers sheet!
          subtotal: "10000",
          gst_amount: "300",
          total_amount: "10300",
          paid_amount: "15000", // overpayment!
        },
      ],
    },
  ];
  const dAudit = await inspectWorkbookRowByRow(dangerousSheets);
  const blockers = dAudit.humanReviewIssues.filter((i) => i.severity === "BLOCKER");
  const warnings = dAudit.humanReviewIssues.filter((i) => i.severity === "WARNING");
  check("AI Refuses To Guess Dangerous Data", dAudit.autoImportReady === false && blockers.length >= 6, `blockers=${blockers.length}, warnings=${warnings.length}`);
  check(
    "Cross-Sheet Missing Supplier Caught",
    warnings.some((w) => w.reason.includes("Ghost Supplier")),
    warnings.map((w) => w.reason).join(" | ")
  );

  console.log(`\nALL ${passed} AI ACCOUNTANT AUDITOR ASSERTIONS PASSED!`);
}

void main();
