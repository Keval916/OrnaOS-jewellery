/**
 * Label programs for thermal printers. Only server-built programs are sent to printers.
 * All free text is reduced to safe characters first, so product names cannot inject printer commands.
 */

export interface LabelData {
  tagCode: string;
  productName: string;
  category: string;
  purityLabel: string;
  grossG: string;
  stoneG: string;
  netMetalG: string;
  fineGoldG: string;
  huid?: string | null;
  makingCharge?: string | null;
  widthMm: number;
  heightMm: number;
}

/** Keep letters, digits, spaces and a few separators. Removes printer control characters. */
export function safeText(input: string, max = 32): string {
  return String(input ?? "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[\^~\\"]/g, "")
    .trim()
    .slice(0, max);
}

function lines(d: LabelData): string[] {
  const out = [
    `${safeText(d.productName, 24)} ${safeText(d.purityLabel, 10)}`,
    `Gross ${d.grossG}g  Stone ${d.stoneG}g`,
    `Net ${d.netMetalG}g  Fine ${d.fineGoldG}g`,
  ];
  if (d.makingCharge) out.push(`Making ${safeText(d.makingCharge, 12)}`);
  if (d.huid) out.push(`HUID ${safeText(d.huid, 12)}`);
  return out;
}

export function zplLabel(d: LabelData): string {
  const dots = (mm: number) => Math.round((mm / 25.4) * 203);
  const w = dots(d.widthMm);
  const h = dots(d.heightMm);
  const code = safeText(d.tagCode, 24);
  const body = lines(d)
    .map((text, i) => `^FO16,${12 + i * 22}^A0N,20,20^FD${safeText(text, 40)}^FS`)
    .join("\n");
  return [
    "^XA",
    `^PW${w}^LL${h}`,
    body,
    `^FO16,${h - 62}^BY2^BCN,40,N,N,N^FD${code}^FS`,
    `^FO${w - 118},${h - 118}^BQN,2,3^FDQA,${code}^FS`,
    "^XZ",
  ].join("\n");
}

export function tsplLabel(d: LabelData): string {
  const code = safeText(d.tagCode, 24);
  const text = lines(d)
    .map((t, i) => `TEXT 16,${12 + i * 22},"2",0,1,1,"${safeText(t, 40)}"`)
    .join("\n");
  return [
    `SIZE ${d.widthMm} mm,${d.heightMm} mm`,
    "GAP 2 mm,0 mm",
    "DIRECTION 1",
    "CLS",
    text,
    `BARCODE 16,${d.heightMm * 8 - 40},"128",40,1,0,2,2,"${code}"`,
    `QRCODE ${d.widthMm * 8 - 80},${12},L,3,A,0,"${code}"`,
    "PRINT 1,1",
  ].join("\n");
}

export function labelProgram(language: "ZPL" | "TSPL", d: LabelData): string {
  return language === "TSPL" ? tsplLabel(d) : zplLabel(d);
}
