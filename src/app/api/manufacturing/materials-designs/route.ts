import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent, toFineWeight } from "@/lib/decimal";
import { generateDocNo } from "@/lib/utils";
import { saveUploadedFile } from "@/lib/storage";
import {
  generateBlueprintSvg,
  generateCadConceptBatch,
  generateJewelleryMesh,
  parseCadPrompt,
  trianglesToAsciiStl,
} from "@/lib/cad/generator";
import { validateCadDesign } from "@/lib/cad/validation";
import { requireApiPermission } from "@/lib/access";
import { can } from "@/lib/permissions";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "workshop.materials.view", "workshop.designs.view", "workshop.scrap.view", "workshop.dispatch.view");
  if (permissionDenied) return permissionDenied;

  const companyId = session.user.companyId;
  const [rawMaterials, scrapRecoveries, designs, dispatches] = await Promise.all([
    prisma.rawMaterial.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.scrapRecovery.findMany({
      where: { companyId },
      include: { jobCard: { select: { jobCardNo: true } }, karigar: { select: { name: true } } },
      orderBy: { recoveredAt: "desc" },
      take: 50,
    }),
    prisma.designItem.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.dispatchRecord.findMany({ where: { companyId }, orderBy: { dispatchedAt: "desc" }, take: 50 }),
  ]);

  const perms = session.permissions;
  return NextResponse.json({
    rawMaterials: can(perms, "workshop.materials.view") ? rawMaterials : [],
    scrapRecoveries: can(perms, "workshop.scrap.view") ? scrapRecoveries : [],
    designs: can(perms, "workshop.designs.view") ? designs : [],
    dispatches: can(perms, "workshop.dispatch.view") ? dispatches : [],
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPSERT_RAW_MATERIAL"),
    id: z.string().optional(),
    name: z.string().min(2),
    materialType: z.string().min(2),
    purityLabel: z.string().optional(),
    unit: z.enum(["GRAM", "CARAT", "PIECE"]).default("GRAM"),
    stockQty: z.number().min(0),
    reorderLevel: z.number().min(0).default(10),
    avgCostPerUnit: z.number().min(0).default(0),
  }),
  z.object({
    action: z.literal("DELETE_RAW_MATERIAL"),
    id: z.string(),
  }),
  z.object({
    action: z.literal("CREATE_DESIGN"),
    name: z.string().min(2),
    category: z.string().min(2),
    style: z.string().optional(),
    targetWeightG: z.number().positive(),
    purityLabel: z.string().default("22K (916)"),
    estimatedHours: z.number().positive().default(6),
    notes: z.string().optional(),
    imageBase64: z.string().optional(),
    isAiConcept: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("UPDATE_DESIGN"),
    id: z.string(),
    name: z.string().min(2),
    category: z.string().min(2),
    style: z.string().optional().nullable(),
    targetWeightG: z.number().positive(),
    purityLabel: z.string(),
  }),
  z.object({
    action: z.literal("DELETE_DESIGN"),
    id: z.string(),
  }),
  z.object({
    action: z.literal("GENERATE_CONCEPT"),
    prompt: z.string().optional(),
    category: z.string().optional(),
    style: z.string().optional(),
    motif: z.string().optional(),
    ringDesignKey: z.string().optional(),
    designDirection: z.string().optional(),
    stoneCut: z.enum(["Round", "Oval", "Princess", "Marquise", "Pear", "Emerald"]).optional(),
    purityLabel: z.string().optional(),
    metalTone: z.enum(["Yellow Gold", "Rose Gold", "White Gold"]).optional(),
    secondaryMetalTone: z.enum(["Yellow Gold", "Rose Gold", "White Gold"]).optional(),
    twoToneProngs: z.boolean().optional(),
    innerDiameterMm: z.number().positive().optional(),
    bandWidthMm: z.number().positive().optional(),
    bandThicknessMm: z.number().positive().optional(),
    stoneDiameterMm: z.number().min(0).optional(),
    prongCount: z.number().int().min(0).optional(),
    hasHalo: z.boolean().optional(),
    hasPave: z.boolean().optional(),
    hasMilgrain: z.boolean().optional(),
    variationSeed: z.number().int().min(0).optional(),
    targetWeightG: z.number().positive().optional(),
  }),
  z.object({
    action: z.literal("GENERATE_MULTI_CONCEPTS"),
    prompt: z.string().min(2),
    batchSeed: z.number().int().min(0).optional(),
    count: z.number().int().min(1).max(200).optional(),
  }),
  z.object({
    action: z.literal("CREATE_DISPATCH"),
    recipientName: z.string().min(2),
    dispatchType: z.enum(["SHOWROOM_TRANSFER", "WHOLESALE_CLIENT", "CUSTOMER_DELIVERY"]),
    referenceOrderNo: z.string().optional(),
    totalPieces: z.number().int().min(1),
    totalNetWeightG: z.number().positive(),
    courierOrHandover: z.string().min(2),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("RECORD_SCRAP"),
    jobCardId: z.string(),
    scrapType: z.string().default("FILING_DUST"),
    grossWeightG: z.number().positive(),
    purityPct: z.number().positive().max(100).default(91.6),
  }),
]);

// Deny by default: an action missing from this map cannot be executed.
const ACTION_PERMISSIONS: Record<string, string[]> = {
  UPSERT_RAW_MATERIAL: ["workshop.materials.create", "workshop.materials.edit"],
  DELETE_RAW_MATERIAL: ["workshop.materials.edit"],
  CREATE_DESIGN: ["workshop.designs.create"],
  UPDATE_DESIGN: ["workshop.designs.edit"],
  DELETE_DESIGN: ["workshop.designs.edit"],
  GENERATE_CONCEPT: ["workshop.designs.create"],
  GENERATE_MULTI_CONCEPTS: ["workshop.designs.create"],
  CREATE_DISPATCH: ["workshop.dispatch.create"],
  RECORD_SCRAP: ["workshop.scrap.record"],
};

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const permissionDenied = requireApiPermission(session, ...(ACTION_PERMISSIONS[d.action] ?? []));
  if (permissionDenied) return permissionDenied;

  if (
    (d.action === "GENERATE_CONCEPT" || d.action === "GENERATE_MULTI_CONCEPTS" || (d.action === "CREATE_DESIGN" && d.isAiConcept)) &&
    (!hasModuleAccess(session.user, "CAD_DESIGN") || !hasAiFeatureAccess(session.user, "AI_CAD_GENERATION"))
  ) {
    return NextResponse.json({ error: "CAD Design is not included in this license" }, { status: 403 });
  }

  if (d.action === "UPSERT_RAW_MATERIAL") {
    const purityPct = d.purityLabel ? inferPurityPercent(d.purityLabel) : null;
    if (d.id) {
      const existing = await prisma.rawMaterial.findFirst({ where: { id: d.id, companyId }, select: { id: true } });
      if (!existing) return NextResponse.json({ error: "Raw material not found" }, { status: 404 });
      const mat = await prisma.rawMaterial.update({
        where: { id: d.id },
        data: {
          name: d.name,
          materialType: d.materialType,
          purityLabel: d.purityLabel,
          purityPct: purityPct ? purityPct.toFixed(4) : null,
          unit: d.unit,
          stockQty: D(d.stockQty).toFixed(4),
          reorderLevel: D(d.reorderLevel).toFixed(4),
          avgCostPerUnit: D(d.avgCostPerUnit).toFixed(2),
        },
      });
      return NextResponse.json({ rawMaterial: mat });
    }
    const count = await prisma.rawMaterial.count({ where: { companyId } });
    const code = `RM-${String(count + 1).padStart(4, "0")}`;
    const mat = await prisma.rawMaterial.create({
      data: {
        companyId,
        code,
        name: d.name,
        materialType: d.materialType,
        metalType: d.materialType.includes("GOLD") ? "GOLD" : d.materialType.includes("SILVER") ? "SILVER" : null,
        purityLabel: d.purityLabel,
        purityPct: purityPct ? purityPct.toFixed(4) : null,
        unit: d.unit,
        stockQty: D(d.stockQty).toFixed(4),
        reorderLevel: D(d.reorderLevel).toFixed(4),
        avgCostPerUnit: D(d.avgCostPerUnit).toFixed(2),
      },
    });
    return NextResponse.json({ rawMaterial: mat });
  }

  if (d.action === "DELETE_RAW_MATERIAL") {
    const existing = await prisma.rawMaterial.findFirst({ where: { id: d.id, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Raw material not found" }, { status: 404 });
    await prisma.rawMaterial.delete({ where: { id: d.id } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "UPDATE_DESIGN") {
    const existing = await prisma.designItem.findFirst({ where: { id: d.id, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Design not found" }, { status: 404 });
    const design = await prisma.designItem.update({
      where: { id: d.id },
      data: {
        name: d.name,
        category: d.category,
        style: d.style ?? null,
        targetWeightG: D(d.targetWeightG).toFixed(4),
        purityLabel: d.purityLabel,
      },
    });
    return NextResponse.json({ design });
  }

  if (d.action === "DELETE_DESIGN") {
    const existing = await prisma.designItem.findFirst({ where: { id: d.id, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Design not found" }, { status: 404 });
    await prisma.designItem.delete({ where: { id: d.id } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "GENERATE_MULTI_CONCEPTS") {
    const seed = d.batchSeed ?? 0;
    const { spec, concepts } = await generateCadConceptBatch(d.prompt.trim(), seed, d.count);
    return NextResponse.json({ spec, concepts, batchSeed: seed });
  }

  if (d.action === "GENERATE_CONCEPT") {
    const promptText =
      d.prompt?.trim() ||
      `${d.style || "Classic"} ${d.category || "Ring"}, ${d.purityLabel || "18K (750)"}, target ${d.targetWeightG || 2.8}g`;

    const hasOverrides =
      d.category !== undefined ||
      d.ringDesignKey !== undefined ||
      d.stoneCut !== undefined ||
      d.metalTone !== undefined ||
      d.secondaryMetalTone !== undefined ||
      d.twoToneProngs !== undefined ||
      d.innerDiameterMm !== undefined ||
      d.bandWidthMm !== undefined ||
      d.bandThicknessMm !== undefined ||
      d.stoneDiameterMm !== undefined ||
      d.prongCount !== undefined ||
      d.hasHalo !== undefined ||
      d.hasPave !== undefined ||
      d.hasMilgrain !== undefined ||
      d.variationSeed !== undefined;

    const cadParams = await parseCadPrompt(
      promptText,
      hasOverrides
        ? {
            category: d.category as Parameters<typeof parseCadPrompt>[1] extends infer T ? (T extends { category?: infer C } ? C : never) : never,
            style: d.style,
            motif: d.motif as Parameters<typeof parseCadPrompt>[1] extends infer T ? (T extends { motif?: infer M } ? M : never) : never,
            ringDesignKey: d.ringDesignKey as Parameters<typeof parseCadPrompt>[1] extends infer T ? (T extends { ringDesignKey?: infer K } ? K : never) : never,
            designDirection: d.designDirection,
            stoneCut: d.stoneCut,
            purityLabel: d.purityLabel,
            metalTone: d.metalTone,
            secondaryMetalTone: d.secondaryMetalTone,
            twoToneProngs: d.twoToneProngs,
            innerDiameterMm: d.innerDiameterMm,
            bandWidthMm: d.bandWidthMm,
            bandThicknessMm: d.bandThicknessMm,
            stoneDiameterMm: d.stoneDiameterMm,
            prongCount: d.prongCount,
            hasHalo: d.hasHalo,
            hasPave: d.hasPave,
            hasMilgrain: d.hasMilgrain,
            variationSeed: d.variationSeed,
            targetWeightG: d.targetWeightG,
          }
        : undefined
    );

    const triangles = generateJewelleryMesh(cadParams);
    const validation = validateCadDesign(cadParams, triangles);
    const stlContent = trianglesToAsciiStl(triangles, `OrnaOS_${cadParams.category}`);
    const blueprintSvg = generateBlueprintSvg(cadParams);
    const previewDataUrl = `data:image/svg+xml;base64,${Buffer.from(blueprintSvg, "utf-8").toString("base64")}`;

    return NextResponse.json({
      disclaimer:
        "AI Parametric Base CAD (.STL) & Blueprint — Verify stone seats, prong clearances & casting shrinkage in Rhino/MatrixGold before wax 3D printing.",
      cadParams,
      validation,
      triangles,
      stlContent,
      previewDataUrl,
      suggestedName: `${cadParams.style} ${cadParams.category} (${cadParams.estimatedWeightG}g ${cadParams.purityLabel})`,
    });
  }

  if (d.action === "CREATE_DESIGN") {
    const count = await prisma.designItem.count({ where: { companyId } });
    const designCode = `DSN-${String(count + 1).padStart(4, "0")}`;
    let imagePath: string | undefined;
    if (d.imageBase64) {
      const isSvg = d.imageBase64.includes("image/svg+xml");
      const raw = d.imageBase64.includes(",") ? d.imageBase64.split(",")[1] : d.imageBase64;
      const saved = await saveUploadedFile(
        companyId,
        "designs",
        `${designCode}.${isSvg ? "svg" : "png"}`,
        Buffer.from(raw, "base64")
      );
      imagePath = saved.relativePath;
    }
    const design = await prisma.designItem.create({
      data: {
        companyId,
        designCode,
        name: d.name,
        category: d.category,
        style: d.style,
        targetWeightG: D(d.targetWeightG).toFixed(4),
        purityLabel: d.purityLabel,
        estimatedHours: D(d.estimatedHours).toFixed(2),
        imagePath,
        isAiConcept: d.isAiConcept,
        notes: d.notes,
      },
    });
    return NextResponse.json({ design });
  }

  if (d.action === "CREATE_DISPATCH") {
    const count = await prisma.dispatchRecord.count({ where: { companyId } });
    const dispatchNo = generateDocNo("DSP", count + 1);
    const dispatch = await prisma.dispatchRecord.create({
      data: {
        companyId,
        dispatchNo,
        recipientName: d.recipientName,
        dispatchType: d.dispatchType,
        referenceOrderNo: d.referenceOrderNo,
        totalPieces: d.totalPieces,
        totalNetWeightG: D(d.totalNetWeightG).toFixed(4),
        courierOrHandover: d.courierOrHandover,
        dispatchedBy: session.user.name || "Staff",
        notes: d.notes,
      },
    });
    return NextResponse.json({ dispatch });
  }

  if (d.action === "RECORD_SCRAP") {
    const jc = await prisma.jobCard.findFirst({ where: { id: d.jobCardId, companyId } });
    if (!jc) return NextResponse.json({ error: "Job card not found" }, { status: 404 });
    const fine = toFineWeight(d.grossWeightG, d.purityPct);
    const scrap = await prisma.scrapRecovery.create({
      data: {
        companyId,
        jobCardId: jc.id,
        karigarId: jc.karigarId,
        scrapType: d.scrapType,
        grossWeightG: D(d.grossWeightG).toFixed(4),
        purityPct: D(d.purityPct).toFixed(4),
        fineWeightG: fine.toFixed(4),
        recordedBy: session.user.name || "Staff",
      },
    });
    return NextResponse.json({ scrap });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
