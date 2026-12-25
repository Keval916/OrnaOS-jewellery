import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sha256Buffer } from "@/lib/storage";
import { ollamaVision } from "@/lib/ai/ollama";
import { runRoboflowInference } from "@/lib/vision/roboflow";

const schema = z.object({
  imageBase64: z.string().min(20),
  fileName: z.string().optional(),
  visualHints: z
    .object({
      metalTone: z.string().optional(),
      gemColors: z.array(z.string()).optional(),
      brightness: z.number().optional(),
      contrast: z.number().optional(),
      sharpness: z.number().optional(),
    })
    .optional(),
});

function inferCategoryFromFilename(fileName?: string): string | null {
  if (!fileName) return null;
  const n = fileName.toLowerCase();
  if (/bangle|patla|kada/.test(n)) return "Bangle";
  if (/mangalsutra/.test(n)) return "Mangalsutra";
  if (/necklace|choker|haar|har/.test(n)) return "Necklace";
  if (/jhumka|earring|stud|bali/.test(n)) return "Earring";
  if (/bracelet/.test(n)) return "Bracelet";
  if (/pendant|locket/.test(n)) return "Pendant";
  if (/chain/.test(n)) return "Chain";
  if (/coin/.test(n)) return "Coin";
  if (/ring|viti/.test(n)) return "Ring";
  return null;
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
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

  const hints = parsed.data.visualHints;
  const metalTone = hints?.metalTone || "Gold-Tone";
  const gemColors = Array.isArray(hints?.gemColors) ? hints!.gemColors.filter(Boolean) : [];

  let category = inferCategoryFromFilename(parsed.data.fileName) || "Jewellery";
  let designStyle = gemColors.length > 0 ? `Stone-Accented (${gemColors.join("/")})` : "Traditional Craft";
  let suggestedName = `${metalTone} ${category}`;
  let description = `Visual scan (${metalTone}${gemColors.length ? ` with ${gemColors.join(" & ")} accents` : ""}). Confirm exact category, weight, purity, and HUID physically before billing.`;
  const tagSet = new Set<string>(["jewellery", "showroom", ...metalTone.toLowerCase().split(/\s+/).filter(Boolean)]);
  for (const gc of gemColors) tagSet.add(gc.toLowerCase());
  if (category !== "Jewellery") tagSet.add(category.toLowerCase());

  let usedVisionModel = false;
  let sourceEngine = "local_pixel_analyzer";

  // 1. Try local Ollama Vision if available
  const prompt = `Analyze this jewellery photograph and return JSON ONLY with keys:
- category: one of Ring, Necklace, Bangle, Earring, Chain, Bracelet, Pendant, Mangalsutra, Coin
- designStyle: short design characteristic (e.g. Filigree, Temple, Kundan, Solitaire, Antique)
- suggestedName: concise product title
- description: 1-2 sentence visual description
- tags: array of 4-6 lowercase searchable tags
IMPORTANT: NEVER guess weight in grams, karat purity, gemstone authenticity, or hallmark verification.`;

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
      if (j.category) category = j.category;
      if (j.designStyle) designStyle = j.designStyle;
      if (j.suggestedName) suggestedName = j.suggestedName;
      if (j.description) description = j.description;
      if (Array.isArray(j.tags)) for (const t of j.tags) tagSet.add(String(t).toLowerCase());
      usedVisionModel = true;
      sourceEngine = "ollama_local_vision";
    } catch {
      // fall through to Roboflow / pixel analysis
    }
  }

  // 2. If Ollama is offline, enrich category using trained Roboflow classifier when available
  if (!usedVisionModel) {
    const rf = await runRoboflowInference({
      task: "classification",
      imageBase64: parsed.data.imageBase64,
      minConfidence: 0.4,
    });
    if (rf.ok && rf.predictions.length > 0) {
      category = rf.predictions[0].label;
      tagSet.add(category.toLowerCase());
      usedVisionModel = true;
      sourceEngine = `roboflow:${rf.modelVersion}`;
      suggestedName = `${metalTone} ${gemColors.length ? gemColors[0] + " " : ""}${category}`.replace(/\s+/g, " ").trim();
      description = `Classified as ${category} (${Math.round(rf.predictions[0].confidence * 100)}% confidence) with ${metalTone.toLowerCase()} appearance${gemColors.length ? ` and ${gemColors.join(", ")} stone tones` : ""}. Verify weight, purity & HUID physically.`;
    } else {
      suggestedName = `${metalTone} ${gemColors.length ? gemColors[0] + " " : ""}${category === "Jewellery" ? "Jewellery Piece" : category}`
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  const related = await prisma.product.findMany({
    where: {
      companyId,
      ...(category !== "Jewellery" ? { category: { contains: category.replace(/^(Ladies|Gents)\s+/i, ""), mode: "insensitive" } } : {}),
      status: "IN_STOCK",
    },
    select: { id: true, code: true, name: true, purityLabel: true },
    take: 4,
  });

  return NextResponse.json({
    category,
    designStyle,
    suggestedName,
    description,
    tags: Array.from(tagSet).slice(0, 8),
    usedVisionModel,
    sourceEngine,
    notice: "Weight, purity, hallmark (HUID), and stone authenticity are NOT inferred from photos — enter verified measurements manually.",
    possibleDuplicate: duplicate ? duplicate.product : null,
    relatedProducts: related,
  });
}
