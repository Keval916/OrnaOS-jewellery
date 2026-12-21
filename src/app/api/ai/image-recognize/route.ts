import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sha256Buffer } from "@/lib/storage";
import { ollamaVision } from "@/lib/ai/ollama";
import { requireApiPermission } from "@/lib/access";

const schema = z.object({
  imageBase64: z.string().min(20),
  fileName: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.vision.use", "showroom.catalogue.create");
  if (permissionDenied) return permissionDenied;
  if (!session.user.aiEnabled) {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) {
    return NextResponse.json({ error: "AI vision is not included in this license" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Image required" }, { status: 400 });

  const companyId = session.user.companyId;
  const raw = parsed.data.imageBase64.includes(",")
    ? parsed.data.imageBase64.split(",")[1]
    : parsed.data.imageBase64;
  const buf = Buffer.from(raw, "base64");
  const fileHash = sha256Buffer(buf);

  const duplicate = await prisma.productImage.findFirst({
    where: { fileHash, product: { companyId } },
    include: { product: { select: { id: true, code: true, name: true } } },
  });

  let category = "Ring";
  let designStyle = "Traditional Handcrafted";
  let suggestedName = "Artisan Gold Jewellery Piece";
  let description = "Jewellery piece uploaded for catalogue tagging. Verify weight and purity manually on certified scale.";
  let tags = ["gold", "jewellery", "showroom"];
  let usedVisionModel = false;

  if (session.user.aiEnabled) {
    const prompt = `Analyze this jewellery photograph and return JSON ONLY with keys:
- category: one of Ring, Necklace, Bangle, Earring, Chain, Bracelet, Pendant
- designStyle: short design characteristic (e.g. Filigree, Temple, Kundan, Solitaire, CNC Cut, Antique)
- suggestedName: concise product title
- description: 1-2 sentence visual description
- tags: array of 4-6 lowercase searchable tags
IMPORTANT: NEVER guess or output weight in grams, karat purity, gemstone authenticity, or hallmark verification.`;

    const vision = await ollamaVision(raw, prompt);
    if (vision.ok && vision.content) {
      try {
        const j = JSON.parse(vision.content) as {
          category?: string;
          designStyle?: string;
          suggestedName?: string;
          description?: string;
          tags?: string[];
        };
        category = j.category || category;
        designStyle = j.designStyle || designStyle;
        suggestedName = j.suggestedName || suggestedName;
        description = j.description || description;
        tags = Array.isArray(j.tags) && j.tags.length ? j.tags : tags;
        usedVisionModel = true;
      } catch {
        // Fallback below
      }
    }
  }

  // Suggest related products in same category
  const related = await prisma.product.findMany({
    where: { companyId, category, status: "IN_STOCK" },
    select: { id: true, code: true, name: true, purityLabel: true },
    take: 4,
  });

  return NextResponse.json({
    category,
    designStyle,
    suggestedName,
    description,
    tags,
    usedVisionModel,
    notice: "Weight, purity, hallmark (HUID), and stone authenticity are NOT inferred from photos — enter verified measurements manually.",
    possibleDuplicate: duplicate ? duplicate.product : null,
    relatedProducts: related,
  });
}
