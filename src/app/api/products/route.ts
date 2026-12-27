import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, calculateJewelleryPrice, inferPurityPercent } from "@/lib/decimal";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";
import { generateDeterministicCode } from "@/lib/utils";
import { saveUploadedFile } from "@/lib/storage";
import { writeAuditLog } from "@/lib/ledger";
import { createOrGetContainer, postMovementEvent, registerTrackedEntity } from "@/lib/movement/command-service";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const category = (searchParams.get("category") || "").trim();

  const [products, autoRates] = await Promise.all([
    prisma.product.findMany({
      where: {
        companyId: session.user.companyId,
        ...(category ? { category } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: "insensitive" } },
                { barcodeValue: { contains: q, mode: "insensitive" } },
                { name: { contains: q, mode: "insensitive" } },
                { aiTags: { has: q.toLowerCase() } },
              ],
            }
          : {}),
      },
      include: { images: true },
      orderBy: { createdAt: "desc" },
    }),
    getOrAutoRefreshLiveRates(session.user.companyId, false),
  ]);

  const enrichedProducts = products.map((p) => {
    const rate =
      autoRates.ratesMap[p.purityLabel] ??
      (p.purityLabel.includes("24K")
        ? autoRates.ratesMap["24K (999)"]
        : p.purityLabel.includes("18K")
          ? autoRates.ratesMap["18K (750)"]
          : p.metalType === "SILVER"
            ? autoRates.ratesMap["Silver 999"]
            : autoRates.ratesMap["22K (916)"]) ??
      0;
    const calc =
      rate > 0
        ? calculateJewelleryPrice({
            netWeightG: p.netWeightG.toString(),
            ratePerGram: rate,
            makingChargeType: p.makingChargeType,
            makingChargeVal: p.makingChargeVal.toString(),
            stoneCharges: p.stoneCharges.toString(),
            wastagePct: p.wastagePct.toString(),
          })
        : null;
    return {
      ...p,
      liveRatePerGram: rate > 0 ? rate.toFixed(2) : null,
      liveEstimatedPrice: calc ? calc.totalAmount : null,
    };
  });

  return NextResponse.json({
    products: enrichedProducts,
    ratesMap: autoRates.ratesMap,
    ratesSource: autoRates.source,
  });
}

const createProductSchema = z.object({
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(64),
  metalType: z.enum(["GOLD", "SILVER", "PLATINUM"]).default("GOLD"),
  purityLabel: z.string().min(2).max(32),
  grossWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).default(0),
  makingChargeType: z.enum(["PER_GRAM", "FIXED", "PERCENTAGE"]).default("PER_GRAM"),
  makingChargeVal: z.number().min(0).default(550),
  stoneCharges: z.number().min(0).default(0),
  wastagePct: z.number().min(0).default(0),
  huidCode: z.string().max(16).optional(),
  locationTray: z.string().max(64).optional(),
  stockQty: z.number().int().min(1).default(1),
  reorderLevel: z.number().int().min(0).default(1),
  description: z.string().max(1000).optional(),
  aiTags: z.array(z.string().max(48)).max(20).default([]),
  aiDesignStyle: z.string().max(120).optional(),
  imageBase64: z.string().optional(),
  imageName: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = createProductSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const netWeight = D(d.grossWeightG).minus(D(d.stoneWeightG));
  if (netWeight.lte(0)) {
    return NextResponse.json({ error: "Net weight must be positive (gross > stone weight)" }, { status: 400 });
  }

  const count = await prisma.product.count({ where: { companyId } });
  let code = generateDeterministicCode("ORN", d.category, count + 1);
  const existingCode = await prisma.product.findFirst({ where: { companyId, code }, select: { id: true } });
  if (existingCode) {
    code = `${code}-${Date.now().toString(36).toUpperCase().slice(-3)}`;
  }
  const purityPct = inferPurityPercent(d.purityLabel);

  let imageCreate:
    | { create: { filePath: string; fileHash: string; isPrimary: boolean; aiCaption?: string } }
    | undefined;
  let duplicateImageWarning: string | null = null;

  if (d.imageBase64) {
    const raw = d.imageBase64.includes(",") ? d.imageBase64.split(",")[1] : d.imageBase64;
    const buf = Buffer.from(raw, "base64");
    const mimeMatch = d.imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const dataUrl = mimeMatch ? d.imageBase64 : `data:image/jpeg;base64,${raw}`;
    let filePath = dataUrl;
    let fileHash = "";
    try {
      const saved = await saveUploadedFile(companyId, "products", d.imageName || `${code}.png`, buf);
      filePath = saved.relativePath;
      fileHash = saved.fileHash;
    } catch {
      // Vercel / read-only filesystem fallback: store compact data URL directly
      const crypto = await import("node:crypto");
      fileHash = crypto.createHash("sha256").update(buf).digest("hex");
      filePath = dataUrl;
    }
    if (fileHash) {
      const existingDup = await prisma.productImage.findFirst({
        where: { fileHash, product: { companyId } },
        include: { product: { select: { code: true, name: true } } },
      });
      if (existingDup) {
        duplicateImageWarning = `Possible duplicate catalogue image matches ${existingDup.product.code} (${existingDup.product.name})`;
      }
    }
    imageCreate = {
      create: {
        filePath,
        fileHash,
        isPrimary: true,
        aiCaption: d.aiDesignStyle,
      },
    };
  }

  const product = await prisma.product.create({
    data: {
      companyId,
      code,
      barcodeValue: code,
      name: d.name,
      category: d.category,
      metalType: d.metalType,
      purityLabel: d.purityLabel,
      purityPct: purityPct.toFixed(4),
      grossWeightG: D(d.grossWeightG).toFixed(4),
      stoneWeightG: D(d.stoneWeightG).toFixed(4),
      netWeightG: netWeight.toFixed(4),
      makingChargeType: d.makingChargeType,
      makingChargeVal: D(d.makingChargeVal).toFixed(2),
      stoneCharges: D(d.stoneCharges).toFixed(2),
      wastagePct: D(d.wastagePct).toFixed(4),
      huidCode: d.huidCode,
      locationTray: d.locationTray,
      stockQty: d.stockQty,
      reorderLevel: d.reorderLevel,
      description: d.description,
      aiTags: d.aiTags,
      aiDesignStyle: d.aiDesignStyle,
      images: imageCreate,
      movements: {
        create: {
          movementType: "OPENING",
          qtyDelta: d.stockQty,
          referenceType: "PRODUCT_CREATE",
          referenceId: code,
          notes: "Added to showroom catalogue",
          createdBy: session.user.name || "Staff",
        },
      },
    },
    include: { images: true },
  });

  // Auto-sync newly created SKU into canonical Movement Control Journal (never silently untracked!)
  try {
    const trayCode = (d.locationTray?.trim() || "MAIN-COUNTER").toUpperCase().replace(/[^A-Z0-9_-]/g, "-").slice(0, 28);
    const container = await createOrGetContainer(prisma, {
      companyId,
      containerKind: d.locationTray ? "TRAY" : "COUNTER",
      code: trayCode,
      name: d.locationTray?.trim() || "Main Counter",
    });
    const tracked = await registerTrackedEntity(prisma, {
      companyId,
      permanentCode: product.code,
      displayName: product.name,
      entityKind: "PIECE",
      granularity: product.stockQty === 1 ? "SERIALISED" : "LOT",
      ownershipType: "COMPANY",
      locationId: container.id,
      category: product.category,
      grossWeightG: d.grossWeightG,
      netMetalWeightG: netWeight,
      stoneWeightG: d.stoneWeightG,
      purityPpt: D(purityPct).mul(10),
      purityBasis: "DECLARED_PENDING",
      purityVerified: false,
      qtyOnHand: d.stockQty,
      unit: "PCS",
      barcodeValue: product.barcodeValue,
      legacyProductId: product.id,
    });
    await postMovementEvent(prisma, {
      companyId,
      actorUserId: session.user.id,
      actorName: session.user.name || "Staff",
      idempotencyKey: `product-opening-${product.id}`,
      eventKind: "OPENING",
      reason: "Added to showroom catalogue",
      documentType: "PRODUCT",
      documentId: product.id,
      lines: [
        {
          entityId: tracked.id,
          qtyDelta: 0,
          toLocationId: container.id,
          nextCommercialStatus: "AVAILABLE",
          grossWeightG: d.grossWeightG,
          netMetalWeightG: netWeight,
          stoneWeightG: d.stoneWeightG,
        },
      ],
    });
  } catch (err) {
    console.warn("[movement-sync] Failed to auto-register product in journal:", err);
  }

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "CREATE_PRODUCT",
    entityType: "Product",
    entityId: product.id,
    summary: `Added product ${product.code} (${product.name})`,
  });

  return NextResponse.json({ product, duplicateImageWarning });
}

const updateProductSchema = z.object({
  id: z.string(),
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(64),
  purityLabel: z.string().min(2).max(32),
  grossWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).default(0),
  makingChargeType: z.enum(["PER_GRAM", "FIXED", "PERCENTAGE"]),
  makingChargeVal: z.number().min(0),
  stoneCharges: z.number().min(0).default(0),
  wastagePct: z.number().min(0).default(0),
  huidCode: z.string().max(16).optional().nullable(),
  locationTray: z.string().max(64).optional().nullable(),
  stockQty: z.number().int().min(0),
  reorderLevel: z.number().int().min(0),
  description: z.string().max(1000).optional().nullable(),
});

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = updateProductSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const existing = await prisma.product.findFirst({ where: { id: d.id, companyId } });
  if (!existing) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const netWeight = D(d.grossWeightG).minus(D(d.stoneWeightG));
  if (netWeight.lte(0)) {
    return NextResponse.json({ error: "Net weight must be positive" }, { status: 400 });
  }

  const purityPct = inferPurityPercent(d.purityLabel);
  const product = await prisma.product.update({
    where: { id: d.id },
    data: {
      name: d.name,
      category: d.category,
      purityLabel: d.purityLabel,
      purityPct: purityPct.toFixed(4),
      grossWeightG: D(d.grossWeightG).toFixed(4),
      stoneWeightG: D(d.stoneWeightG).toFixed(4),
      netWeightG: netWeight.toFixed(4),
      makingChargeType: d.makingChargeType,
      makingChargeVal: D(d.makingChargeVal).toFixed(2),
      stoneCharges: D(d.stoneCharges).toFixed(2),
      wastagePct: D(d.wastagePct).toFixed(4),
      huidCode: d.huidCode ?? null,
      locationTray: d.locationTray ?? null,
      stockQty: d.stockQty,
      reorderLevel: d.reorderLevel,
      status: d.stockQty <= 0 ? "SOLD" : "IN_STOCK",
      description: d.description ?? null,
    },
    include: { images: true },
  });

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "UPDATE_PRODUCT",
    entityType: "Product",
    entityId: product.id,
    summary: `Updated product ${product.code} (${product.name})`,
  });

  return NextResponse.json({ product });
}

export async function DELETE(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Product id required" }, { status: 400 });

  const companyId = session.user.companyId;
  const existing = await prisma.product.findFirst({
    where: { id, companyId },
    include: { saleItems: { take: 1 }, purchaseItems: { take: 1 } },
  });
  if (!existing) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  if (existing.saleItems.length > 0 || existing.purchaseItems.length > 0) {
    return NextResponse.json(
      { error: `Cannot delete ${existing.code}: linked to existing sales/purchase invoices.` },
      { status: 400 }
    );
  }

  await prisma.product.delete({ where: { id: existing.id } });
  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "DELETE_PRODUCT",
    entityType: "Product",
    entityId: existing.id,
    summary: `Deleted product ${existing.code} (${existing.name})`,
  });

  return NextResponse.json({ ok: true });
}
