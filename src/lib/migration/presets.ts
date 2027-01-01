export type SoftwarePresetKey = "TALLY" | "MARG" | "ORNATE" | "JWELLY" | "EXCEL";

export interface SoftwarePreset {
  key: SoftwarePresetKey;
  label: string;
  acceptedExt: string;
  exportGuide: string;
  tip: string;
}

export const SOFTWARE_PRESETS: SoftwarePreset[] = [
  {
    key: "TALLY",
    label: "Tally Prime / ERP 9",
    acceptedExt: ".xml",
    exportGuide: "Tally → Gateway → Export (Alt+E) → Masters/Day Book → Format: XML → Upload here.",
    tip: "Directly imports Ledgers (Customers/Suppliers), Sales, Purchases & Expense Vouchers without any Excel template.",
  },
  {
    key: "MARG",
    label: "Marg Jewellery",
    acceptedExt: ".xlsx,.csv",
    exportGuide: "Marg → Reports → Export to Excel (.xlsx / .csv) → Upload directly.",
    tip: "Auto-recognizes Party Name, Mobile No, Gr Wt, Less/Stone Wt, Net Wt, Tunch/Touch, Closing Bal & Bill No.",
  },
  {
    key: "ORNATE",
    label: "Ornate Jewellery",
    acceptedExt: ".xlsx,.csv",
    exportGuide: "Ornate → Reports / Masters → Export Excel → Upload directly.",
    tip: "Normalizes 916/750/999 purities, ₹ commas, CGST+SGST splits, and DD/MM/YYYY dates for your approval.",
  },
  {
    key: "JWELLY",
    label: "Jwelly ERP",
    acceptedExt: ".xlsx,.csv",
    exportGuide: "Jwelly → List / Register → Save as Excel (.xlsx) or CSV → Upload directly.",
    tip: "AI checks every single row 1-by-1 like a jewellery accountant. Clean files import automatically; issues pause for your review.",
  },
  {
    key: "EXCEL",
    label: "Custom Excel / CSV",
    acceptedExt: ".xlsx,.csv",
    exportGuide: "Upload any jewellery Excel (.xlsx) or CSV — even with messy headers, commas, or DD/MM/YYYY dates.",
    tip: "Strict All-or-Nothing audit: AI never guesses unknown weights, dates, or missing parties.",
  },
];
