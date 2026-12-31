import { D, type NumericInput } from "@/lib/decimal";

/**
 * Exact Decimal.js Jewellery & Stone Store Calculations
 *
 * Formulas:
 * - Remaining Stones = Issued - Set - Returned - Lost
 * - Remaining Fine Gold = Issued Fine - Returned Fine - Finished Goods Fine
 * - Fine Gold = Total Weight * (Purity % / 100)
 * - Loss % = (Issued - Returned - Scrap) / Issued * 100
 * - Shortage = Required - In Stock
 * - Weighted Average Cost = Total Cost / Total Weight
 */

export function calculateRemainingStones(params: {
  issued: number;
  set: number;
  returned: number;
  lost: number;
}): number {
  // Return signed balance so negative discrepancies (missing/over-consumed stones) are never hidden.
  return Math.round(params.issued - params.set - params.returned - params.lost);
}

export function calculateRemainingFineGold(params: {
  issuedFineG: NumericInput;
  returnedFineG: NumericInput;
  finishedGoodsFineG: NumericInput;
}): string {
  return D(params.issuedFineG)
    .minus(D(params.returnedFineG))
    .minus(D(params.finishedGoodsFineG))
    .toDecimalPlaces(4)
    .toFixed(4);
}

export function calculateFineGold(grossWeightG: NumericInput, purityPct: NumericInput): string {
  return D(grossWeightG)
    .mul(D(purityPct))
    .div(100)
    .toDecimalPlaces(4)
    .toFixed(4);
}

export function calculateLossPercent(params: {
  issuedG: NumericInput;
  returnedG: NumericInput;
  scrapG: NumericInput;
  tolerancePct: NumericInput;
}): {
  lossWeightG: string;
  lossPct: string;
  tolerancePct: string;
  isWithinTolerance: boolean;
  needsOwnerAlert: boolean;
} {
  const issued = D(params.issuedG);
  const returned = D(params.returnedG);
  const scrap = D(params.scrapG);
  const tolerance = D(params.tolerancePct);
  const lossWeight = issued.minus(returned).minus(scrap);
  const lossPct = issued.gt(0) ? lossWeight.div(issued).mul(100) : D(0);
  const within = lossPct.lte(tolerance);

  return {
    lossWeightG: lossWeight.toDecimalPlaces(4).toFixed(4),
    lossPct: lossPct.toDecimalPlaces(2).toFixed(2),
    tolerancePct: tolerance.toDecimalPlaces(2).toFixed(2),
    isWithinTolerance: within,
    needsOwnerAlert: !within && lossWeight.gt(0),
  };
}

export function calculateShortage(required: NumericInput, inStock: NumericInput): string {
  const diff = D(required).minus(D(inStock));
  return diff.gt(0) ? diff.toDecimalPlaces(4).toFixed(4) : "0.0000";
}

export function calculateWeightedAverageCost(totalCostINR: NumericInput, totalWeight: NumericInput): string {
  const wt = D(totalWeight);
  if (wt.lte(0)) return "0.00";
  return D(totalCostINR).div(wt).toDecimalPlaces(2).toFixed(2);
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
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

export interface TallyVoucherInput {
  voucherNo: string;
  voucherType: string;
  partyName: string;
  amountINR: string | number;
  narration: string;
  voucherDate: Date | string;
}

/**
 * Generates Tally Prime / Tally.ERP 9 compatible ENVELOPE XML for voucher import.
 * Always test imported vouchers in a staging Tally company before posting to live books.
 */
export function buildTallyXmlExport(companyName: string, vouchers: TallyVoucherInput[]): string {
  const tallyTypeMap: Record<string, string> = {
    SALES: "Sales",
    PURCHASE: "Purchase",
    RECEIPT: "Receipt",
    PAYMENT: "Payment",
    DEBIT_NOTE: "Debit Note",
    JOB_ISSUE: "Material Out",
    JOB_RETURN: "Material In",
    JOURNAL: "Journal",
  };

  const voucherXml = vouchers
    .map((v) => {
      const tType = tallyTypeMap[v.voucherType] ?? "Journal";
      const amt = D(v.amountINR).toFixed(2);
      const tDate = toTallyDate(v.voucherDate);
      return `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escapeXml(tType)}" ACTION="Create">
            <DATE>${tDate}</DATE>
            <VOUCHERNUMBER>${escapeXml(v.voucherNo)}</VOUCHERNUMBER>
            <VOUCHERTYPENAME>${escapeXml(tType)}</VOUCHERTYPENAME>
            <PARTYLEDGERNAME>${escapeXml(v.partyName)}</PARTYLEDGERNAME>
            <NARRATION>${escapeXml(v.narration)}</NARRATION>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(v.partyName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-${amt}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(tType)} Account</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${amt}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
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
${voucherXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
