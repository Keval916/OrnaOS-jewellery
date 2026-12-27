import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  grossWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).optional(),
  category: z.string().optional(),
  purityLabel: z.string().optional(),
  toleranceG: z.number().min(0.01).max(10).default(0.5),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter valid gross weight" }, { status: 400 });

  const { grossWeightG, stoneWeightG, category, purityLabel, toleranceG } = parsed.data;
  const companyId = session.user.companyId;

  const products = await prisma.product.findMany({
    where: {
      companyId,
      ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
      ...(purityLabel ? { purityLabel } : {}),
    },
    include: { images: { select: { filePath: true }, take: 1 } },
    take: 200,
  });

  const ranked = products
    .map((p) => {
      const pGross = Number(p.grossWeightG);
      const pStone = Number(p.stoneWeightG);
      const wtDiff = Math.abs(pGross - grossWeightG);
      const stoneDiff = stoneWeightG !== undefined ? Math.abs(pStone - stoneWeightG) : 0;

      const matchingAttrs: string[] = [];
      const conflictingAttrs: string[] = [];
      let score = 0;

      if (wtDiff <= toleranceG) {
        score += 55 * (1 - wtDiff / Math.max(toleranceG, 0.01) * 0.5);
        matchingAttrs.push(`Weight within ±${wtDiff.toFixed(3)} g`);
      } else {
        conflictingAttrs.push(`Weight off by ${wtDiff.toFixed(3)} g`);
      }

      if (category && p.category.toLowerCase() === category.toLowerCase()) {
        score += 25;
        matchingAttrs.push(`Category: ${p.category}`);
      }
      if (purityLabel && p.purityLabel === purityLabel) {
        score += 15;
        matchingAttrs.push(`Purity: ${p.purityLabel}`);
      }
      if (stoneWeightG !== undefined && stoneDiff <= 0.25) {
        score += 5;
        matchingAttrs.push("Stone weight matches");
      }

      return {
        id: p.id,
        code: p.code,
        barcodeValue: p.barcodeValue,
        name: p.name,
        category: p.category,
        purityLabel: p.purityLabel,
        grossWeightG: p.grossWeightG.toString(),
        stoneWeightG: p.stoneWeightG.toString(),
        netWeightG: p.netWeightG.toString(),
        locationTray: p.locationTray || "Main Counter",
        imageUrl: p.images[0]?.filePath || null,
        weightDiffG: Number(wtDiff.toFixed(3)),
        matchScore: Math.min(100, Math.round(score)),
        matchingAttrs,
        conflictingAttrs,
      };
    })
    .filter((m) => m.weightDiffG <= Math.max(toleranceG * 3, 2))
    .sort((a, b) => b.matchScore - a.matchScore || a.weightDiffG - b.weightDiffG)
    .slice(0, 10);

  return NextResponse.json({
    query: { grossWeightG, stoneWeightG, category, purityLabel, toleranceG },
    candidateCount: ranked.length,
    candidates: ranked,
    disclaimer: "Attribute match assists Lost Tag Recovery only — always verify hallmark & physical piece manually before re-tagging.",
  });
}
