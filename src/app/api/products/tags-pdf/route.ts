import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateTagSheetPdf } from "@/lib/pdf/generators";
import { requireApiPermission } from "@/lib/access";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "showroom.catalogue.print_labels");
  if (permissionDenied) return permissionDenied;

  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids");
  const ids = idsParam ? idsParam.split(",").filter(Boolean) : undefined;

  const products = await prisma.product.findMany({
    where: {
      companyId: session.user.companyId,
      ...(ids ? { id: { in: ids } } : { status: "IN_STOCK" }),
    },
    take: 36,
  });

  const pdfBuffer = await generateTagSheetPdf(
    session.user.companyName,
    products.map((p) => ({
      code: p.code,
      name: p.name,
      purityLabel: p.purityLabel,
      grossWeightG: p.grossWeightG.toString(),
      netWeightG: p.netWeightG.toString(),
    }))
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="ornaos-product-tags.pdf"',
    },
  });
}
