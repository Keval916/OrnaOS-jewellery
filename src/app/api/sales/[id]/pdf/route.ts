import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateInvoicePdf } from "@/lib/pdf/generators";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const { id } = await context.params;
  const invoice = await prisma.saleInvoice.findFirst({
    where: { id, companyId: session.user.companyId },
    include: { items: true, customer: true, company: true },
  });

  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  const pdfBuffer = await generateInvoicePdf({
    companyName: invoice.company.name,
    companyTagline: invoice.company.tagline,
    companyAddress: invoice.company.address,
    companyPhone: invoice.company.phone,
    companyGst: invoice.company.gstNumber,
    companyLogoDataUrl: invoice.company.logoPath,
    pdfTemplate: invoice.company.pdfTemplate,
    pdfConfig: (invoice.company.pdfConfig as Record<string, unknown> | null) ?? null,
    primaryColor: invoice.company.primaryColor,
    accentColor: invoice.company.accentColor,
    invoiceNo: invoice.invoiceNo,
    soldAt: invoice.soldAt,
    customerName: invoice.customer?.name ?? "Walk-in Customer",
    customerPhone: invoice.customer?.phone,
    paymentMode: invoice.paymentMode,
    items: invoice.items.map((i) => ({
      productCode: i.productCode,
      productName: i.productName,
      purityLabel: i.purityLabel,
      netWeightG: i.netWeightG.toString(),
      ratePerGram: i.ratePerGram.toString(),
      makingCharge: i.makingCharge.toString(),
      stoneCharge: i.stoneCharge.toString(),
      lineTotal: i.lineTotal.toString(),
    })),
    subtotal: invoice.subtotal.toString(),
    discountAmount: invoice.discountAmount.toString(),
    gstAmount: invoice.gstAmount.toString(),
    oldGoldCredit: invoice.oldGoldCredit.toString(),
    grandTotal: invoice.grandTotal.toString(),
    paidAmount: invoice.paidAmount.toString(),
    balanceDue: invoice.balanceDue.toString(),
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.invoiceNo}.pdf"`,
    },
  });
}
