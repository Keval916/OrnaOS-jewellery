export interface LabelTemplateData {
  tagCode: string;
  barcodeValue: string;
  itemName: string;
  category: string;
  purityLabel: string;
  grossWeightG: string;
  stoneWeightG: string;
  netMetalWeightG: string;
  fineGoldEqG: string;
  huid?: string | null;
  makingChargeText?: string | null;
  companyName?: string;
}

/**
 * Generate ZPL (Zebra Programming Language) payload for jewellery dumbbell/butterfly labels.
 * Dimensions assume standard 203 dpi 75mm x 15mm tag; adjust ^PW / ^LL per printer manual.
 */
export function generateZplLabel(data: LabelTemplateData): string {
  const clean = (v?: string | null) => String(v ?? "").replace(/[\^~]/g, " ").trim();
  return [
    "^XA",
    "^PW600",
    "^LL120",
    "^LH0,0",
    `^FO20,12^A0N,22,22^FD${clean(data.companyName || "OrnaOS")}^FS`,
    `^FO20,38^A0N,20,20^FD${clean(data.tagCode)} | ${clean(data.purityLabel)}^FS`,
    `^FO20,62^A0N,18,18^FDG:${Number(data.grossWeightG).toFixed(3)}g S:${Number(data.stoneWeightG).toFixed(3)}g N:${Number(data.netMetalWeightG).toFixed(3)}g^FS`,
    `^FO20,86^A0N,16,16^FD${clean(data.category)} ${data.huid ? "HUID:" + clean(data.huid) : ""}^FS`,
    `^FO340,14^BY2,2,50^BCN,50,N,N,N^FD${clean(data.barcodeValue)}^FS`,
    `^FO340,70^A0N,16,16^FDFine:${Number(data.fineGoldEqG).toFixed(3)}g ${clean(data.makingChargeText)}^FS`,
    "^XZ",
  ].join("\n");
}

/**
 * Generate TSPL (TSC / Godex / Argox compatible) payload for thermal jewellery tag printers.
 */
export function generateTsplLabel(data: LabelTemplateData): string {
  const clean = (v?: string | null) => String(v ?? "").replace(/["\\]/g, " ").trim();
  return [
    "SIZE 75 mm, 15 mm",
    "GAP 3 mm, 0 mm",
    "DIRECTION 1",
    "CLS",
    `TEXT 16,10,"2",0,1,1,"${clean(data.tagCode)} (${clean(data.purityLabel)})"`,
    `TEXT 16,36,"1",0,1,1,"G:${Number(data.grossWeightG).toFixed(3)}g N:${Number(data.netMetalWeightG).toFixed(3)}g F:${Number(data.fineGoldEqG).toFixed(3)}g"`,
    `TEXT 16,60,"1",0,1,1,"${clean(data.itemName)} ${data.huid ? "HUID:" + clean(data.huid) : ""}"`,
    `BARCODE 360,12,"128",48,1,0,2,2,"${clean(data.barcodeValue)}"`,
    "PRINT 1,1",
  ].join("\n");
}
