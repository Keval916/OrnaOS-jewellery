import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const querySchema = z.object({
  jobCardNo: z.string().min(1),
  defectSummary: z.string().min(3).max(400),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }

  const parsed = querySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide jobCardNo and defectSummary" }, { status: 400 });

  const { jobCardNo, defectSummary } = parsed.data;
  const companyId = session.user.companyId;

  const sourceJob = await prisma.jobCard.findFirst({
    where: { companyId, jobCardNo: { equals: jobCardNo.trim(), mode: "insensitive" } },
    include: { productionOrder: true, karigar: { select: { name: true } } },
  });

  if (!sourceJob) {
    return NextResponse.json({ error: `Job Card '${jobCardNo}' not found.` }, { status: 404 });
  }

  const dayStart = new Date(sourceJob.createdAt.getTime() - 2 * 86400000);
  const dayEnd = new Date(sourceJob.createdAt.getTime() + 2 * 86400000);

  const [relatedJobs, relatedProducts] = await Promise.all([
    prisma.jobCard.findMany({
      where: {
        companyId,
        id: { not: sourceJob.id },
        OR: [
          ...(sourceJob.karigarId ? [{ karigarId: sourceJob.karigarId }] : []),
          { createdAt: { gte: dayStart, lte: dayEnd } },
        ],
      },
      include: { productionOrder: true, karigar: { select: { name: true } } },
      take: 30,
    }),
    prisma.product.findMany({
      where: {
        companyId,
        category: sourceJob.productionOrder.category,
        purityLabel: sourceJob.productionOrder.purityLabel,
      },
      take: 25,
    }),
  ]);

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "QUALITY_INCIDENT_TRACE",
    entityType: "QualityIncident",
    entityId: sourceJob.id,
    summary: `Defect trace for ${sourceJob.jobCardNo}: ${defectSummary} (${relatedJobs.length} related jobs, ${relatedProducts.length} stock items)`,
  });

  return NextResponse.json({
    source: {
      jobCardNo: sourceJob.jobCardNo,
      orderTitle: sourceJob.productionOrder.title,
      category: sourceJob.productionOrder.category,
      purityLabel: sourceJob.productionOrder.purityLabel,
      karigarName: sourceJob.karigar?.name || "Unassigned",
      stage: sourceJob.currentStage,
    },
    defectSummary,
    relatedInManufacturing: relatedJobs
      .filter((j) => j.currentStage !== "COMPLETED")
      .map((j) => ({
        jobCardNo: j.jobCardNo,
        orderTitle: j.productionOrder.title,
        stage: j.currentStage,
        karigarName: j.karigar?.name || "Unassigned",
        reason: j.karigarId === sourceJob.karigarId ? "Same Karigar" : "Same Production Window (±2 days)",
        priority: j.karigarId === sourceJob.karigarId ? "HIGH" : "MEDIUM",
      })),
    relatedCompletedJobs: relatedJobs
      .filter((j) => j.currentStage === "COMPLETED")
      .map((j) => ({
        jobCardNo: j.jobCardNo,
        orderTitle: j.productionOrder.title,
        karigarName: j.karigar?.name || "Unassigned",
      })),
    relatedInStockProducts: relatedProducts.map((p) => ({
      code: p.code,
      name: p.name,
      stockQty: p.stockQty,
      locationTray: p.locationTray || "Main Counter",
      status: p.stockQty > 0 ? "IN_STOCK" : "SOLD",
    })),
    disclaimer: "Related records are flagged for inspection only — never automatically declared defective.",
  });
}
