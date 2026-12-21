import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateJobCardPdf } from "@/lib/pdf/generators";
import { requireApiPermission } from "@/lib/access";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "workshop.job_cards.view");
  if (permissionDenied) return permissionDenied;

  const { id } = await context.params;
  const jc = await prisma.jobCard.findFirst({
    where: { id, companyId: session.user.companyId },
    include: { productionOrder: true, karigar: true, company: true },
  });
  if (!jc) return NextResponse.json({ error: "Job card not found" }, { status: 404 });

  const pdfBuffer = await generateJobCardPdf({
    companyName: jc.company.name,
    jobCardNo: jc.jobCardNo,
    orderNo: jc.productionOrder.orderNo,
    title: jc.productionOrder.title,
    karigarName: jc.karigar?.name ?? "Unassigned",
    purityLabel: jc.purityLabel,
    batchQty: jc.batchQty,
    issuedGoldG: jc.issuedGoldG.toString(),
    currentStage: jc.currentStage,
    dueDate: jc.dueDate,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${jc.jobCardNo}.pdf"`,
    },
  });
}
