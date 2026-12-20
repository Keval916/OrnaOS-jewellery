import Tesseract from "tesseract.js";
import { ollamaChat } from "@/lib/ai/ollama";

export interface ExtractedInvoiceData {
  supplierName: { value: string | null; confidence: number };
  supplierBillNo: { value: string | null; confidence: number };
  billDate: { value: string | null; confidence: number };
  totalAmount: { value: number | null; confidence: number };
  gstAmount: { value: number | null; confidence: number };
  items: Array<{
    itemName: string;
    category: string;
    purityLabel: string;
    netWeightG: number;
    qty: number;
    ratePerGram: number;
    confidence: number;
  }>;
  overallConfidence: number;
  uncertainFields: string[];
  rawText: string;
}

export async function runLocalOcr(imageBuffer: Buffer): Promise<{ text: string; confidence: number }> {
  const result = await Tesseract.recognize(imageBuffer, "eng", {
    logger: () => undefined,
  });
  return {
    text: result.data.text || "",
    confidence: Math.round(result.data.confidence || 0),
  };
}

function heuristicExtractFromOcr(rawText: string, ocrConfidence: number): ExtractedInvoiceData {
  const billMatch = rawText.match(/(?:inv(?:oice)?|bill)\s*(?:no\.?|#|:)?\s*([A-Z0-9\-\/]{3,20})/i);
  const dateMatch = rawText.match(/(\d{2}[\/\-]\d{2}[\/\-]\d{2,4})/);
  const totalMatch = rawText.match(/(?:grand\s*total|total\s*amount|net\s*payable|total)\s*[:₹Rs.\s]*([\d,]+\.\d{2}|[\d,]+)/i);
  const gstMatch = rawText.match(/(?:gst|cgst\+sgst|tax)\s*[:₹Rs.\s]*([\d,]+\.\d{2}|[\d,]+)/i);
  const wtMatch = rawText.match(/(\d+(?:\.\d{1,3})?)\s*(?:g|gm|grams)/i);
  const purityMatch = rawText.match(/(24K|22K|18K|14K|916|750|999)/i);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const supplierGuess = lines[0] && lines[0].length > 3 ? lines[0].slice(0, 60) : null;

  const totalAmount = totalMatch ? parseFloat(totalMatch[1].replace(/,/g, "")) : null;
  const gstAmount = gstMatch ? parseFloat(gstMatch[1].replace(/,/g, "")) : null;
  const weight = wtMatch ? parseFloat(wtMatch[1]) : 10.0;
  const purity = purityMatch ? (purityMatch[1].includes("916") || purityMatch[1].includes("22") ? "22K (916)" : purityMatch[1]) : "22K (916)";

  const uncertainFields: string[] = [];
  if (!supplierGuess) uncertainFields.push("supplierName");
  if (!billMatch) uncertainFields.push("supplierBillNo");
  if (!totalAmount) uncertainFields.push("totalAmount");
  if (!wtMatch) uncertainFields.push("items[0].netWeightG");

  return {
    supplierName: { value: supplierGuess, confidence: supplierGuess ? Math.min(ocrConfidence, 75) : 20 },
    supplierBillNo: { value: billMatch ? billMatch[1] : null, confidence: billMatch ? 80 : 25 },
    billDate: { value: dateMatch ? dateMatch[1] : null, confidence: dateMatch ? 75 : 30 },
    totalAmount: { value: totalAmount, confidence: totalAmount ? 82 : 20 },
    gstAmount: { value: gstAmount, confidence: gstAmount ? 75 : 30 },
    items: [
      {
        itemName: "Jewellery Bullion / Purchase Item",
        category: "Ring",
        purityLabel: purity,
        netWeightG: weight,
        qty: 1,
        ratePerGram: totalAmount && weight > 0 ? Math.round((totalAmount / weight) * 100) / 100 : 7200,
        confidence: wtMatch ? 72 : 35,
      },
    ],
    overallConfidence: ocrConfidence || 55,
    uncertainFields,
    rawText,
  };
}

export async function extractPurchaseDocument(
  rawText: string,
  ocrConfidence: number
): Promise<ExtractedInvoiceData> {
  const prompt = `Extract jewellery purchase invoice fields from this OCR text into strict JSON.
Never invent numbers that are not in the text; set null if missing.
Return JSON with keys:
- supplierName: { value: string|null, confidence: number }
- supplierBillNo: { value: string|null, confidence: number }
- billDate: { value: string|null, confidence: number }
- totalAmount: { value: number|null, confidence: number }
- gstAmount: { value: number|null, confidence: number }
- items: [{ itemName, category, purityLabel, netWeightG, qty, ratePerGram, confidence }]
- uncertainFields: string[]

OCR TEXT:
${rawText.slice(0, 3500)}`;

  const ai = await ollamaChat([{ role: "user", content: prompt }], { json: true, timeoutMs: 25000 });
  if (ai.ok && ai.content) {
    try {
      const parsed = JSON.parse(ai.content) as Partial<ExtractedInvoiceData>;
      if (parsed.supplierName && parsed.totalAmount) {
        return {
          supplierName: parsed.supplierName,
          supplierBillNo: parsed.supplierBillNo ?? { value: null, confidence: 20 },
          billDate: parsed.billDate ?? { value: null, confidence: 20 },
          totalAmount: parsed.totalAmount,
          gstAmount: parsed.gstAmount ?? { value: null, confidence: 20 },
          items: Array.isArray(parsed.items) && parsed.items.length ? parsed.items : [],
          overallConfidence: ocrConfidence || 75,
          uncertainFields: Array.isArray(parsed.uncertainFields) ? parsed.uncertainFields : [],
          rawText,
        };
      }
    } catch {
      // Fallback below
    }
  }

  return heuristicExtractFromOcr(rawText, ocrConfidence);
}
