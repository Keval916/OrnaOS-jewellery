import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const link = await prisma.goldLineageLink.findUnique({
    where: { certificateToken: token },
    include: {
      batch: { select: { batchCode: true, createdAt: true } },
      sourceExchange: { select: { itemDescription: true, fineWeightG: true, createdAt: true } },
      product: { select: { name: true, code: true, category: true, purityLabel: true } },
    },
  });
  if (!link) return NextResponse.json({ error: "Lineage certificate not found" }, { status: 404 });
  return NextResponse.json({ certificate: { batchCode: link.batch.batchCode, batchDate: link.batch.createdAt, sourceDescription: link.sourceExchange.itemDescription, sourceDate: link.sourceExchange.createdAt, sourceFineGrams: link.sourceExchange.fineWeightG, allocatedFineGrams: link.fineGrams, product: link.product } });
}
