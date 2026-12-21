import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { D } from "@/lib/decimal";

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`.trim();
}

function amountToIndianWords(amountStr: string): string {
  const num = Math.max(0, Math.round(Number(amountStr) || 0));
  if (num === 0) return "Rupees Zero Only";
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;
  const parts: string[] = [];
  if (crore) parts.push(`${twoDigitsToWords(crore % 100)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));
  return `Rupees ${parts.join(" ")} Only`;
}

function collectPdfBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

export async function generateInvoicePdf(params: {
  companyName: string;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyGst?: string | null;
  invoiceNo: string;
  soldAt: Date;
  customerName: string;
  customerPhone?: string | null;
  paymentMode: string;
  items: Array<{
    productCode: string;
    productName: string;
    purityLabel: string;
    netWeightG: string;
    ratePerGram: string;
    makingCharge: string;
    stoneCharge: string;
    lineTotal: string;
  }>;
  subtotal: string;
  discountAmount: string;
  gstAmount: string;
  oldGoldCredit: string;
  grandTotal: string;
  paidAmount: string;
  balanceDue: string;
}): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  const bufPromise = collectPdfBuffer(doc);

  doc.fontSize(18).fillColor("#0F172A").text(params.companyName, { align: "left" });
  doc
    .fontSize(9)
    .fillColor("#475569")
    .text(
      [params.companyAddress, params.companyPhone ? `Ph: ${params.companyPhone}` : null, params.companyGst ? `GSTIN: ${params.companyGst}` : null]
        .filter(Boolean)
        .join(" | ")
    );
  doc.moveDown(0.5);
  doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor("#C9A35C").lineWidth(1.5).stroke();
  doc.moveDown(0.8);

  doc.fontSize(13).fillColor("#4F46E5").text(`GST TAX INVOICE: ${params.invoiceNo}`);
  doc
    .fontSize(9)
    .fillColor("#0F172A")
    .text(`Date: ${params.soldAt.toLocaleString("en-IN")}    Payment Mode: ${params.paymentMode}    HSN: 7113 (Jewellery)`);
  doc.text(`Customer: ${params.customerName}${params.customerPhone ? ` (${params.customerPhone})` : ""}`);
  doc.moveDown(1);

  // Header
  const y0 = doc.y;
  doc.rect(40, y0, 515, 20).fill("#F1F5F9");
  doc.fillColor("#0F172A").fontSize(8.2);
  doc.text("Code / Item (HSN 7113)", 46, y0 + 6, { width: 170 });
  doc.text("Purity", 220, y0 + 6, { width: 55 });
  doc.text("Net Wt", 275, y0 + 6, { width: 55, align: "right" });
  doc.text("Rate/g", 335, y0 + 6, { width: 60, align: "right" });
  doc.text("Making+Stone", 400, y0 + 6, { width: 70, align: "right" });
  doc.text("Total (INR)", 475, y0 + 6, { width: 74, align: "right" });
  doc.y = y0 + 24;

  let totalNetWt = D(0);
  for (const item of params.items) {
    const rowY = doc.y;
    totalNetWt = totalNetWt.plus(D(item.netWeightG));
    const ms = D(item.makingCharge).plus(D(item.stoneCharge)).toFixed(2);
    doc.fontSize(8.5).fillColor("#0F172A");
    doc.text(`${item.productCode} - ${item.productName}`, 46, rowY, { width: 170 });
    doc.text(item.purityLabel, 220, rowY, { width: 55 });
    doc.text(`${D(item.netWeightG).toFixed(3)}g`, 275, rowY, { width: 55, align: "right" });
    doc.text(D(item.ratePerGram).toFixed(2), 335, rowY, { width: 60, align: "right" });
    doc.text(ms, 400, rowY, { width: 70, align: "right" });
    doc.text(D(item.lineTotal).toFixed(2), 475, rowY, { width: 74, align: "right" });
    doc.moveDown(0.7);
  }

  doc.moveDown(0.5);
  doc.fontSize(8.5).fillColor("#475569").text(`Total Net Metal Weight: ${totalNetWt.toFixed(3)} g`, 46);
  doc.moveDown(0.3);
  doc.moveTo(310, doc.y).lineTo(555, doc.y).strokeColor("#CBD5E1").lineWidth(1).stroke();
  doc.moveDown(0.5);

  // Exact Decimal.js CGST / SGST half split
  const totalGst = D(params.gstAmount);
  const cgst = totalGst.div(2).toDecimalPlaces(2);
  const sgst = totalGst.minus(cgst).toDecimalPlaces(2);
  const taxableValue = D(params.subtotal).minus(D(params.discountAmount)).toDecimalPlaces(2);

  const summaryRows = [
    ["Subtotal", `INR ${D(params.subtotal).toFixed(2)}`],
    ["Discount", `- INR ${D(params.discountAmount).toFixed(2)}`],
    ["Taxable Value", `INR ${taxableValue.toFixed(2)}`],
    ["CGST (1.5%)", `INR ${cgst.toFixed(2)}`],
    ["SGST (1.5%)", `INR ${sgst.toFixed(2)}`],
    ["Old Gold Exchange", `- INR ${D(params.oldGoldCredit).toFixed(2)}`],
    ["Grand Total", `INR ${D(params.grandTotal).toFixed(2)}`],
    ["Paid Amount", `INR ${D(params.paidAmount).toFixed(2)}`],
    ["Balance Due", `INR ${D(params.balanceDue).toFixed(2)}`],
  ];

  const qrStartY = doc.y;
  for (const [k, v] of summaryRows) {
    const sy = doc.y;
    doc.fontSize(k === "Grand Total" ? 10 : 8.8).fillColor(k === "Grand Total" ? "#4F46E5" : k === "Balance Due" && D(params.balanceDue).gt(0) ? "#DC2626" : "#0F172A");
    doc.text(k, 320, sy, { width: 130 });
    doc.text(v, 455, sy, { width: 95, align: "right" });
    doc.moveDown(0.42);
  }

  // Embed verification QR code on the left side opposite the summary totals
  try {
    const qrPayload = JSON.stringify({
      inv: params.invoiceNo,
      dt: params.soldAt.toISOString().slice(0, 10),
      tot: D(params.grandTotal).toFixed(2),
      gst: params.companyGst || undefined,
    });
    const qrBuf = await QRCode.toBuffer(qrPayload, { width: 88, margin: 1 });
    doc.image(qrBuf, 46, qrStartY, { width: 78 });
    doc.fontSize(7).fillColor("#64748B").text("Scan to verify invoice", 46, qrStartY + 80, { width: 90 });
  } catch {
    // Non-fatal if QR fails
  }

  doc.moveDown(0.8);
  doc.fontSize(8.5).fillColor("#0F172A").text(`Amount in Words: ${amountToIndianWords(params.grandTotal)}`, 46);
  doc.moveDown(1.8);

  const sigY = doc.y;
  doc.moveTo(46, sigY).lineTo(190, sigY).strokeColor("#94A3B8").lineWidth(0.75).stroke();
  doc.moveTo(395, sigY).lineTo(545, sigY).strokeColor("#94A3B8").lineWidth(0.75).stroke();
  doc.fontSize(8).fillColor("#475569").text("Customer Signature", 46, sigY + 4, { width: 144, align: "center" });
  doc.text(`For ${params.companyName} (Authorized Signatory)`, 380, sigY + 4, { width: 175, align: "center" });

  doc.moveDown(1.6);
  doc.fontSize(7.5).fillColor("#64748B").text("Subject to local jurisdiction. Verify applicable GST/HUID compliance. Generated by OrnaOS — Nexovio Digital Solutions", { align: "center" });
  doc.end();
  return bufPromise;
}

export async function generateJobCardPdf(params: {
  companyName: string;
  jobCardNo: string;
  orderNo: string;
  title: string;
  karigarName: string;
  purityLabel: string;
  batchQty: number;
  issuedGoldG: string;
  currentStage: string;
  dueDate: Date;
}): Promise<Buffer> {
  const qrDataUrl = await QRCode.toDataURL(params.jobCardNo, { width: 110, margin: 1 });
  const qrBuffer = Buffer.from(qrDataUrl.split(",")[1], "base64");

  const doc = new PDFDocument({ size: "A5", margin: 30 });
  const bufPromise = collectPdfBuffer(doc);

  doc.fontSize(14).fillColor("#0F172A").text(params.companyName);
  doc.fontSize(11).fillColor("#4F46E5").text(`MANUFACTURING JOB CARD: ${params.jobCardNo}`);
  doc.moveDown(0.4);
  doc.image(qrBuffer, 300, 30, { width: 85 });

  doc.fontSize(9.5).fillColor("#0F172A");
  doc.text(`Production Order: ${params.orderNo}`);
  doc.text(`Item / Batch: ${params.title}`);
  doc.text(`Assigned Karigar: ${params.karigarName}`);
  doc.text(`Purity: ${params.purityLabel}    Batch Qty: ${params.batchQty}`);
  doc.text(`Issued Gold: ${Number(params.issuedGoldG).toFixed(3)} g`);
  doc.text(`Current Stage: ${params.currentStage}`);
  doc.text(`Due Date: ${params.dueDate.toISOString().slice(0, 10)}`);

  doc.moveDown(1.2);
  doc.fontSize(9).fillColor("#475569").text("Stage Weight Verification Log:");
  doc.moveDown(0.4);
  const stages = ["CASTING", "FILING", "STONE_SETTING", "POLISHING", "QUALITY_CHECK"];
  for (const s of stages) {
    doc.rect(30, doc.y, 355, 22).strokeColor("#CBD5E1").stroke();
    doc.fontSize(8).fillColor("#0F172A").text(`${s}   | In Wt: _______g   Out Wt: _______g   Scrap: _______g`, 36, doc.y + 7);
    doc.y += 26;
  }

  doc.end();
  return bufPromise;
}

export async function generateTagSheetPdf(
  companyName: string,
  products: Array<{
    code: string;
    name: string;
    purityLabel: string;
    grossWeightG: string;
    netWeightG: string;
  }>
): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 28 });
  const bufPromise = collectPdfBuffer(doc);

  doc.fontSize(13).fillColor("#0F172A").text(`${companyName} — Jewellery Tag Sheet`);
  doc.moveDown(0.6);

  let x = 28;
  let y = doc.y;
  for (const p of products) {
    const qrDataUrl = await QRCode.toDataURL(p.code, { width: 58, margin: 0 });
    const qrBuf = Buffer.from(qrDataUrl.split(",")[1], "base64");

    doc.rect(x, y, 172, 74).strokeColor("#CBD5E1").stroke();
    doc.image(qrBuf, x + 6, y + 8, { width: 52 });
    doc.fontSize(8).fillColor("#4F46E5").text(p.code, x + 64, y + 8, { width: 102 });
    doc.fontSize(7.5).fillColor("#0F172A").text(p.name.slice(0, 26), x + 64, y + 20, { width: 102 });
    doc.text(`Purity: ${p.purityLabel}`, x + 64, y + 34, { width: 102 });
    doc.text(`G: ${Number(p.grossWeightG).toFixed(2)}g | N: ${Number(p.netWeightG).toFixed(2)}g`, x + 64, y + 46, {
      width: 102,
    });

    x += 182;
    if (x > 420) {
      x = 28;
      y += 84;
      if (y > 740) {
        doc.addPage();
        y = 30;
      }
    }
  }

  doc.end();
  return bufPromise;
}
