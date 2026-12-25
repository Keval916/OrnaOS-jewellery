import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateInvoicePdf, type PdfInvoiceConfig } from "@/lib/pdf/generators";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json(
      { error: "Forbidden: Only the Company Owner can edit PDF Invoice Design & Company Logo." },
      { status: 403 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    companyName?: string;
    companyTagline?: string;
    companyAddress?: string;
    companyPhone?: string;
    companyGst?: string;
    companyLogoDataUrl?: string | null;
    pdfTemplate?: string;
    pdfConfig?: PdfInvoiceConfig;
  };

  const company = await prisma.company.findUnique({ where: { id: session.user.companyId } });
  const pdfBuffer = await generateInvoicePdf({
    companyName: body.companyName || company?.name || "OrnaOS Jewellers",
    companyTagline: body.companyTagline ?? company?.tagline ?? "Fine Jewellery & Craftsmanship",
    companyAddress: body.companyAddress ?? company?.address ?? "CG Road, Navrangpura, Ahmedabad",
    companyPhone: body.companyPhone ?? company?.phone ?? "9825012345",
    companyGst: body.companyGst ?? company?.gstNumber ?? "24AABCO1234F1Z5",
    companyLogoDataUrl: body.companyLogoDataUrl !== undefined ? body.companyLogoDataUrl : company?.logoPath,
    pdfTemplate: body.pdfTemplate || company?.pdfTemplate || "ROYAL_GOLD",
    pdfConfig: body.pdfConfig ?? ((company?.pdfConfig as PdfInvoiceConfig | null) || {}),
    primaryColor: company?.primaryColor,
    accentColor: company?.accentColor,
    invoiceNo: "INV-PREVIEW-001",
    soldAt: new Date(),
    customerName: "Rajanbhai Shah",
    customerPhone: "9825044556",
    paymentMode: "UPI",
    items: [
      {
        productCode: "ORN-RNG-0001",
        productName: "22K Bridal Floral Ring (HUID: AB12CD)",
        purityLabel: "22K (916)",
        netWeightG: "3.200",
        ratePerGram: "7200.00",
        makingCharge: "2400.00",
        stoneCharge: "1200.00",
        lineTotal: "26640.00",
      },
      {
        productCode: "ORN-EAR-0003",
        productName: "22K Classic Jhumka Pair (HUID: XY98ZT)",
        purityLabel: "22K (916)",
        netWeightG: "8.200",
        ratePerGram: "7200.00",
        makingCharge: "5740.00",
        stoneCharge: "0.00",
        lineTotal: "64780.00",
      },
    ],
    subtotal: "91420.00",
    discountAmount: "1420.00",
    gstAmount: "2700.00",
    oldGoldCredit: "15000.00",
    grandTotal: "77700.00",
    paidAmount: "77700.00",
    balanceDue: "0.00",
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="invoice-preview.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
