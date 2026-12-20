import ExcelJS from "exceljs";

export async function buildExcelWorkbook(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "OrnaOS by Nexovio Digital Solutions";
  const ws = wb.addWorksheet(sheetName);

  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4F46E5" },
  };

  for (const row of rows) {
    ws.addRow(row);
  }

  ws.columns.forEach((col) => {
    col.width = 18;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
