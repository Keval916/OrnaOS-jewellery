import ExcelJS from "exceljs";
import { sanitizeSpreadsheetCell } from "@/lib/security";

export interface ExcelOptions {
  subtitle?: string;
  totalsRow?: Array<string | number>;
}

export async function buildExcelWorkbook(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  options?: ExcelOptions
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "OrnaOS by Nexovio Digital Solutions";
  wb.created = new Date();
  const ws = wb.addWorksheet(sheetName);

  // Title banner
  const titleRow = ws.addRow([`OrnaOS — ${sheetName}`]);
  titleRow.font = { bold: true, size: 13, color: { argb: "FF1E1B4B" } };
  if (options?.subtitle) {
    const subRow = ws.addRow([options.subtitle]);
    subRow.font = { italic: true, size: 10, color: { argb: "FF475569" } };
  }
  ws.addRow([]);

  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4F46E5" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };

  for (const row of rows) {
    const safeRow = row.map((cell) =>
      typeof cell === "number" ? cell : sanitizeSpreadsheetCell(cell)
    );
    ws.addRow(safeRow);
  }

  if (options?.totalsRow) {
    const totalRow = ws.addRow(options.totalsRow);
    totalRow.font = { bold: true, color: { argb: "FF1E293B" } };
    totalRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFEF3C7" }, // Soft champagne gold highlight
    };
  }

  ws.columns.forEach((col, idx) => {
    const headerLen = String(headers[idx] ?? "").length;
    col.width = Math.max(15, Math.min(34, headerLen + 6));
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
