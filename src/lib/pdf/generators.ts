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

export type PdfTemplateStyle = "ROYAL_GOLD" | "MODERN_INDIGO" | "CLASSIC_MINIMAL" | "BOUTIQUE_LUXE";

export interface PdfInvoiceConfig {
  invoiceTitle?: string;
  footerText?: string;
  signatoryLabel?: string;
  logoPosition?: "LEFT" | "CENTER" | "RIGHT";
  showLogo?: boolean;
  showQr?: boolean;
  showBorder?: boolean;
  showAmountWords?: boolean;
  showTagline?: boolean;
  showNetWeight?: boolean;
  showSignatures?: boolean;
  showGstLine?: boolean;
  primaryColor?: string;
  accentColor?: string;
}

function decodeLogoBuffer(logoDataUrl?: string | null): Buffer | null {
  if (!logoDataUrl) return null;
  const trimmed = logoDataUrl.trim();
  const match = trimmed.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
  if (!match) return null;
  try {
    return Buffer.from(match[2], "base64");
  } catch {
    return null;
  }
}

function getTemplateTheme(style?: string | null, primaryOverride?: string | null, accentOverride?: string | null) {
  const s = (style || "ROYAL_GOLD").toUpperCase() as PdfTemplateStyle;
  if (s === "MODERN_INDIGO") {
    return {
      style: s,
      headerBg: primaryOverride || "#4F46E5",
      headerText: "#FFFFFF",
      headerSub: "#E0E7FF",
      accent: accentOverride || "#C9A35C",
      tableHeaderBg: "#EEF2FF",
      tableHeaderText: "#1E1B4B",
      totalBg: "#4F46E5",
      totalText: "#FFFFFF",
      border: "#CBD5E1",
      outerFrame: false,
    };
  }
  if (s === "BOUTIQUE_LUXE") {
    return {
      style: s,
      headerBg: "#0F172A",
      headerText: "#F5E1B8",
      headerSub: "#CBD5E1",
      accent: accentOverride || "#C9A35C",
      tableHeaderBg: "#1E293B",
      tableHeaderText: "#F8FAFC",
      totalBg: "#0F172A",
      totalText: "#F5E1B8",
      border: "#C9A35C",
      outerFrame: true,
    };
  }
  if (s === "CLASSIC_MINIMAL") {
    return {
      style: s,
      headerBg: "#FFFFFF",
      headerText: "#0F172A",
      headerSub: "#475569",
      accent: "#334155",
      tableHeaderBg: "#F8FAFC",
      tableHeaderText: "#0F172A",
      totalBg: "#F1F5F9",
      totalText: "#0F172A",
      border: "#94A3B8",
      outerFrame: true,
    };
  }
  // Default: ROYAL_GOLD
  return {
    style: "ROYAL_GOLD" as PdfTemplateStyle,
    headerBg: "#FFFBF2",
    headerText: "#1E1B4B",
    headerSub: "#57534E",
    accent: accentOverride || "#C9A35C",
    tableHeaderBg: "#FEF3C7",
    tableHeaderText: "#78350F",
    totalBg: "#FFFBEB",
    totalText: "#1E1B4B",
    border: "#D6C39E",
    outerFrame: true,
  };
}

export async function generateInvoicePdf(params: {
  companyName: string;
  companyTagline?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyGst?: string | null;
  companyLogoDataUrl?: string | null;
  pdfTemplate?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  pdfConfig?: PdfInvoiceConfig | null;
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
  const doc = new PDFDocument({ size: "A4", margin: 36 });
  const bufPromise = collectPdfBuffer(doc);
  const cfg: PdfInvoiceConfig = params.pdfConfig || {};
  const theme = getTemplateTheme(
    params.pdfTemplate,
    cfg.primaryColor || params.primaryColor,
    cfg.accentColor || params.accentColor
  );
  const logoBuf = cfg.showLogo === false ? null : decodeLogoBuffer(params.companyLogoDataUrl);
  const showBorder = cfg.showBorder !== undefined ? cfg.showBorder : theme.outerFrame;
  const showQr = cfg.showQr !== false;
  const showAmountWords = cfg.showAmountWords !== false;
  const showTagline = cfg.showTagline !== false;
  const showNetWeight = cfg.showNetWeight !== false;
  const showSignatures = cfg.showSignatures !== false;
  const showGstLine = cfg.showGstLine !== false;
  const logoPos = cfg.logoPosition || "LEFT";
  const invoiceTitle = (cfg.invoiceTitle || "GST TAX INVOICE").toUpperCase();
  const signatoryLabel = cfg.signatoryLabel || `For ${params.companyName}`;
  const footerText =
    cfg.footerText ||
    "Thank you for your business! Subject to local jurisdiction. Verify applicable GST / HUID compliance. Generated by OrnaOS — Nexovio Digital Solutions.";

  const pageL = 36;
  const pageR = 559;
  const pageW = pageR - pageL; // 523

  // Optional outer luxury border frame
  if (showBorder) {
    doc.rect(24, 24, 547, 794).strokeColor(theme.border).lineWidth(0.9).stroke();
  }

  // ---- 1. HEADER BAND (with Logo + Company Name + Tax Invoice Badge) ----
  const headerTop = 36;
  const headerH = 88;
  doc.rect(pageL, headerTop, pageW, headerH).fill(theme.headerBg);
  doc.moveTo(pageL, headerTop + headerH).lineTo(pageR, headerTop + headerH).strokeColor(theme.accent).lineWidth(2).stroke();

  let brandX = pageL + 14;
  let brandW = 290;
  if (logoBuf) {
    try {
      const logoX =
        logoPos === "RIGHT"
          ? pageR - 70
          : logoPos === "CENTER"
            ? pageL + pageW / 2 - 28
            : pageL + 12;
      if (theme.style === "MODERN_INDIGO" || theme.style === "BOUTIQUE_LUXE") {
        doc.rect(logoX, headerTop + 14, 56, 56).fill("#FFFFFF");
      }
      doc.image(logoBuf, logoX + 3, headerTop + 17, { fit: [50, 50], align: "center", valign: "center" });
      if (logoPos === "LEFT") {
        brandX = pageL + 78;
        brandW = 265;
      } else if (logoPos === "RIGHT") {
        brandX = pageL + 14;
        brandW = 250;
      } else {
        brandX = pageL + 14;
        brandW = 210;
      }
    } catch {
      brandX = pageL + 14;
    }
  }

  doc.font("Helvetica-Bold").fontSize(16.5).fillColor(theme.headerText).text(params.companyName, brandX, headerTop + 16, { width: brandW });
  if (showTagline && params.companyTagline) {
    doc.font("Helvetica").fontSize(8.3).fillColor(theme.headerSub).text(params.companyTagline, brandX, headerTop + 37, { width: brandW });
  }
  const contactLine = [
    showGstLine ? params.companyAddress : null,
    params.companyPhone ? `Ph: ${params.companyPhone}` : null,
    showGstLine && params.companyGst ? `GSTIN: ${params.companyGst}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  doc.font("Helvetica").fontSize(7.6).fillColor(theme.headerSub).text(contactLine || "Jewellery Showroom & Workshop", brandX, headerTop + 53, { width: brandW });

  // Right side of header: Invoice Title & Number (shifted cleanly if logo is RIGHT)
  const rightMetaX = logoBuf && logoPos === "RIGHT" ? pageR - 236 : pageR - 172;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(theme.accent === "#334155" ? theme.headerText : theme.accent).text(invoiceTitle, rightMetaX, headerTop + 16, { width: 158, align: "right" });
  doc.font("Helvetica-Bold").fontSize(11.5).fillColor(theme.headerText).text(params.invoiceNo, rightMetaX, headerTop + 32, { width: 158, align: "right" });
  doc.font("Helvetica").fontSize(7.8).fillColor(theme.headerSub).text("HSN: 7113  •  Original for Recipient", rightMetaX, headerTop + 50, { width: 158, align: "right" });

  // ---- 2. CUSTOMER & INVOICE META BOX ----
  let cursorY = headerTop + headerH + 16;
  doc.rect(pageL, cursorY, pageW, 44).fillAndStroke("#F8FAFC", "#E2E8F0");
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#64748B").text("BILLED TO", pageL + 12, cursorY + 8, { width: 250 });
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#0F172A").text(
    `${params.customerName}${params.customerPhone ? `  (${params.customerPhone})` : ""}`,
    pageL + 12,
    cursorY + 20,
    { width: 270 }
  );

  doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#64748B").text("INVOICE DETAILS", 340, cursorY + 8, { width: 205, align: "right" });
  doc.font("Helvetica").fontSize(8.5).fillColor("#0F172A").text(
    `Date: ${params.soldAt.toLocaleDateString("en-IN")}   |   Mode: ${params.paymentMode}`,
    320,
    cursorY + 21,
    { width: 225, align: "right" }
  );

  // ---- 3. LINE ITEMS TABLE ----
  cursorY += 58;
  doc.rect(pageL, cursorY, pageW, 22).fill(theme.tableHeaderBg);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(theme.tableHeaderText);
  doc.text("Code / Item Description (HSN 7113)", pageL + 8, cursorY + 7, { width: 190 });
  doc.text("Purity", 238, cursorY + 7, { width: 52 });
  doc.text("Net Wt", 292, cursorY + 7, { width: 52, align: "right" });
  doc.text("Rate / g", 348, cursorY + 7, { width: 60, align: "right" });
  doc.text("Making+Stone", 412, cursorY + 7, { width: 68, align: "right" });
  doc.text("Amount (INR)", 484, cursorY + 7, { width: 68, align: "right" });

  cursorY += 22;
  let totalNetWt = D(0);

  if (params.items.length === 0) {
    doc.font("Helvetica-Oblique").fontSize(8.5).fillColor("#64748B").text("No itemized rows attached to this invoice record.", pageL + 8, cursorY + 10, { width: pageW - 16 });
    cursorY += 28;
    doc.moveTo(pageL, cursorY).lineTo(pageR, cursorY).strokeColor("#E2E8F0").lineWidth(0.6).stroke();
  } else {
    for (let i = 0; i < params.items.length; i++) {
      const item = params.items[i];
      totalNetWt = totalNetWt.plus(D(item.netWeightG));
      const ms = D(item.makingCharge).plus(D(item.stoneCharge)).toFixed(2);
      const rowH = 26;

      if (i % 2 === 1) {
        doc.rect(pageL, cursorY, pageW, rowH).fill("#F8FAFC");
      }
      doc.font("Helvetica").fontSize(8.2).fillColor("#0F172A");
      doc.text(`${item.productCode} — ${item.productName}`, pageL + 8, cursorY + 8, { width: 190, ellipsis: true });
      doc.text(item.purityLabel, 238, cursorY + 8, { width: 52 });
      doc.text(`${D(item.netWeightG).toFixed(3)}g`, 292, cursorY + 8, { width: 52, align: "right" });
      doc.text(D(item.ratePerGram).toFixed(2), 348, cursorY + 8, { width: 60, align: "right" });
      doc.text(ms, 412, cursorY + 8, { width: 68, align: "right" });
      doc.font("Helvetica-Bold").text(D(item.lineTotal).toFixed(2), 484, cursorY + 8, { width: 68, align: "right" });

      cursorY += rowH;
      doc.moveTo(pageL, cursorY).lineTo(pageR, cursorY).strokeColor("#E2E8F0").lineWidth(0.5).stroke();
    }
  }

  // Metal weight strip
  if (showNetWeight) {
    cursorY += 8;
    doc.font("Helvetica-Bold").fontSize(8.2).fillColor("#475569").text(
      `Total Net Metal Weight: ${totalNetWt.toFixed(3)} g`,
      pageL + 8,
      cursorY,
      { width: 250 }
    );
  }

  // ---- 4. TWO-COLUMN NON-OVERLAPPING SUMMARY SECTION ----
  // Strictly track BOTH leftColEndY and rightColEndY and start signatures BELOW Math.max(...)
  cursorY += 20;
  const blockStartY = cursorY;

  // LEFT COLUMN (x = 36 .. 290): QR Code + Amount in Words
  let leftY = blockStartY;
  if (showQr) {
    try {
      const qrPayload = JSON.stringify({
        inv: params.invoiceNo,
        dt: params.soldAt.toISOString().slice(0, 10),
        tot: D(params.grandTotal).toFixed(2),
        gst: params.companyGst || undefined,
      });
      const qrBuf = await QRCode.toBuffer(qrPayload, { width: 92, margin: 1 });
      doc.rect(pageL, leftY, 86, 86).fillAndStroke("#FFFFFF", "#E2E8F0");
      doc.image(qrBuf, pageL + 4, leftY + 4, { width: 78 });
      doc.font("Helvetica").fontSize(7).fillColor("#64748B").text("Scan to verify invoice", pageL, leftY + 90, { width: 88, align: "center" });
      leftY += 106;
    } catch {
      leftY += 10;
    }
  }

  // Amount in Words box constrained strictly to left column width (250pt max)
  if (showAmountWords) {
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#64748B").text("AMOUNT IN WORDS", pageL, leftY, { width: 250 });
    leftY += 11;
    const wordsText = amountToIndianWords(params.grandTotal);
    const wordsHeight = doc.font("Helvetica-Bold").fontSize(8.5).heightOfString(wordsText, { width: 250 });
    doc.fillColor("#0F172A").text(wordsText, pageL, leftY, { width: 250 });
    leftY += wordsHeight + 10;
  }

  // RIGHT COLUMN (x = 310 .. 559): Exact-decimal Totals Table
  const totalGst = D(params.gstAmount);
  const cgst = totalGst.div(2).toDecimalPlaces(2);
  const sgst = totalGst.minus(cgst).toDecimalPlaces(2);
  const taxableValue = D(params.subtotal).minus(D(params.discountAmount)).toDecimalPlaces(2);

  const summaryRows: Array<{ label: string; value: string; highlight?: "TOTAL" | "DUE" }> = [
    { label: "Subtotal", value: `INR ${D(params.subtotal).toFixed(2)}` },
    { label: "Discount", value: `- INR ${D(params.discountAmount).toFixed(2)}` },
    { label: "Taxable Value", value: `INR ${taxableValue.toFixed(2)}` },
    { label: "CGST (1.5%)", value: `INR ${cgst.toFixed(2)}` },
    { label: "SGST (1.5%)", value: `INR ${sgst.toFixed(2)}` },
    { label: "Old Gold Exchange", value: `- INR ${D(params.oldGoldCredit).toFixed(2)}` },
    { label: "Grand Total", value: `INR ${D(params.grandTotal).toFixed(2)}`, highlight: "TOTAL" },
    { label: "Paid Amount", value: `INR ${D(params.paidAmount).toFixed(2)}` },
    { label: "Balance Due", value: `INR ${D(params.balanceDue).toFixed(2)}`, highlight: D(params.balanceDue).gt(0) ? "DUE" : undefined },
  ];

  let rightY = blockStartY;
  const rightX = 310;
  const rightW = pageR - rightX; // 249

  for (const row of summaryRows) {
    if (row.highlight === "TOTAL") {
      doc.rect(rightX, rightY - 2, rightW, 24).fillAndStroke(theme.totalBg, theme.accent);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(theme.totalText);
      doc.text(row.label, rightX + 10, rightY + 4, { width: 115 });
      doc.text(row.value, rightX + 125, rightY + 4, { width: 114, align: "right" });
      rightY += 28;
    } else {
      doc.font(row.highlight === "DUE" ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8.5)
        .fillColor(row.highlight === "DUE" ? "#DC2626" : "#334155");
      doc.text(row.label, rightX + 10, rightY, { width: 115 });
      doc.fillColor(row.highlight === "DUE" ? "#DC2626" : "#0F172A").text(row.value, rightX + 125, rightY, { width: 114, align: "right" });
      rightY += 17;
      doc.moveTo(rightX + 8, rightY - 3).lineTo(pageR - 8, rightY - 3).strokeColor("#F1F5F9").lineWidth(0.6).stroke();
    }
  }

  // ---- 5. SIGNATURES (Guaranteed Below Both Columns — ZERO Overlap!) ----
  let afterSigY = Math.max(leftY, rightY) + 24;
  if (showSignatures) {
    const sigY = Math.max(leftY, rightY) + 38;
    doc.moveTo(pageL, sigY).lineTo(pageL + 160, sigY).strokeColor("#64748B").lineWidth(0.8).stroke();
    doc.moveTo(pageR - 190, sigY).lineTo(pageR, sigY).strokeColor("#64748B").lineWidth(0.8).stroke();

    doc.font("Helvetica").fontSize(8).fillColor("#475569").text("Customer Signature", pageL, sigY + 6, { width: 160, align: "center" });
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#0F172A").text(signatoryLabel, pageR - 190, sigY + 6, { width: 190, align: "center" });
    doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text("(Authorized Signatory)", pageR - 190, sigY + 17, { width: 190, align: "center" });
    afterSigY = sigY + 46;
  }

  // ---- 6. FOOTER ----
  const footerY = Math.max(afterSigY, 756);
  doc.moveTo(pageL, footerY - 8).lineTo(pageR, footerY - 8).strokeColor("#E2E8F0").lineWidth(0.6).stroke();
  doc.font("Helvetica").fontSize(7.3).fillColor("#64748B").text(
    footerText,
    pageL,
    footerY,
    { width: pageW, align: "center" }
  );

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
