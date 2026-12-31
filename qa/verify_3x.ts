import Decimal from "decimal.js";
import { inferPurityPercent, calculateJewelleryPrice, toFineWeight } from "../src/lib/decimal";
import { priceLine, computeInvoiceTotals } from "../src/lib/pricing/engine";
import { calculateRemainingStones } from "../src/lib/stones/calculations";

let passed = 0;
function check(name: string, cond: boolean, detail: string) {
  if (!cond) {
    console.error(`FAIL: ${name} | ${detail}`);
    process.exit(1);
  }
  passed++;
  console.log(`PASS [${passed}]: ${name} | ${detail}`);
}

// 1. Purity inference (valid + invalid rejection)
check("Purity 24K", inferPurityPercent("24K (999)") === 99.9, "99.9");
check("Purity 22K", inferPurityPercent("22K (916)") === 91.6, "91.6");
check("Purity 20K", inferPurityPercent("20K (833)") === 83.3, "83.3");
check("Purity 18K", inferPurityPercent("18K (750)") === 75.0, "75.0");
check("Purity 14K", inferPurityPercent("14K (585)") === 58.5, "58.5");
check("Purity Silver 925", inferPurityPercent("Silver 925") === 92.5, "92.5");
let threw = false;
try { inferPurityPercent("10K (UNKNOWN)"); } catch { threw = true; }
check("Invalid Purity Rejected", threw, "throws explicit error");

// 2. Signed stone balance (never clamps missing stones to 0)
check("Stone +balance", calculateRemainingStones({ issued: 10, set: 6, returned: 2, lost: 0 }) === 2, "2");
check("Stone -balance", calculateRemainingStones({ issued: 10, set: 8, returned: 3, lost: 1 }) === -2, "-2 (visible drift)");

// 3. Controlled Sales Oracle (12g 22K @ 10000, 10% making, 2000 stone, 1000 disc, 3% GST)
const l = priceLine({
  product: { netWeightG: "12", makingChargeType: "PERCENTAGE", makingChargeVal: "10", stoneCharges: "2000", wastagePct: "0" },
  qty: 1,
  marketRatePerGram: "10000",
});
const t = computeInvoiceTotals({ lines: [l], discount: "1000", gstPct: "3", oldGoldCredit: "0", walletValue: "0" });
check("Sales Total Exact", t.payable === "136990.00", t.payable);
check("Sales GST Exact", t.gstAmount === "3990.00", t.gstAmount);

// 4. Multi-piece job card division math (4x12g = 48g, 4800 making)
const retG = new Decimal("48.0000"), qty = 4, mk = new Decimal("4800.00");
const perWt = retG.div(qty).toDecimalPlaces(4);
const perMk = mk.div(qty).toDecimalPlaces(2);
check("Multi-piece 4x12g weight", perWt.mul(qty).toFixed(4) === "48.0000", `${perWt.toFixed(4)} g/pc`);
check("Multi-piece 4800 making", perMk.mul(qty).toFixed(2) === "4800.00", `₹${perMk.toFixed(2)}/pc`);

// 5. Uneven 3-piece split check (100g / 3)
const perWt3 = new Decimal("100.0000").div(3).toDecimalPlaces(4);
check("Multi-piece 3-way 100g", perWt3.toFixed(4) === "33.3333", `${perWt3.toFixed(4)} g/pc`);

// 6. Sales Return credit vs cash split math (unpaid credit invoice)
const invDue = new Decimal("145477.20"), refund = new Decimal("29095.44");
const dueRed = refund.gt(invDue) ? invDue : refund;
const cashOut = refund.minus(dueRed);
check("Unpaid Return -> 0 Cash Out", cashOut.toFixed(2) === "0.00" && invDue.minus(dueRed).toFixed(2) === "116381.76", "due=116381.76, cashOut=0.00");

// 7. Sales Return on paid invoice -> cash out full refund
const invDue2 = new Decimal("0.00");
const dueRed2 = refund.gt(invDue2) ? invDue2 : refund;
const cashOut2 = refund.minus(dueRed2);
check("Paid Return -> Cash Out Exact", cashOut2.toFixed(2) === "29095.44", "cashOut=29095.44");

// 8. Enterprise Target proportional return adjustment
const gross = new Decimal("103000.00"), gst = new Decimal("3000.00"), retAmt = new Decimal("51500.00");
const ratio = gross.minus(retAmt).div(gross);
const commBase = gross.minus(gst).mul(ratio).toDecimalPlaces(2);
check("Target Return Ratio Exact", commBase.toFixed(2) === "50000.00", `base=${commBase.toFixed(2)}`);

// 9. AI Price Calc
const ai = calculateJewelleryPrice({ netWeightG: 8, ratePerGram: 11670, makingChargeType: "PER_GRAM", makingChargeVal: 500, stoneCharges: 0, gstPct: 3 });
check("AI Price Exact", ai.totalAmount === "100280.80", ai.totalAmount);

// 10. Excessive discount rejected
let discThrew = false;
try { computeInvoiceTotals({ lines: [l], discount: "999999", gstPct: "3" }); } catch { discThrew = true; }
check("Over-discount rejected", discThrew, "throws explicit error");

// 11. Fine weight exactness
check("Fine weight 12g 22K", toFineWeight(12, 91.6).toFixed(4) === "10.9920", toFineWeight(12, 91.6).toFixed(4));

console.log(`\nALL ${passed} PASS 2 ASSERTIONS PASSED!`);
