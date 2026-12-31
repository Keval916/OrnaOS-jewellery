import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, calculateJewelleryPrice, toFineWeight } from "@/lib/decimal";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";
import { runRoboflowInference } from "@/lib/vision/roboflow";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CREATE_WALLET_CREDIT"), customerId: z.string().min(1), itemDescription: z.string().trim().min(2).max(200), grossWeightG: z.number().positive().max(100000), meltedPurityPct: z.number().positive().max(100), deductionPct: z.number().min(0).max(20).default(0), branchId: z.string().optional() }),
  z.object({ action: z.literal("CREATE_LINEAGE_BATCH"), batchCode: z.string().trim().min(2).max(80), notes: z.string().max(500).optional(), allocations: z.array(z.object({ sourceExchangeId: z.string(), productId: z.string(), fineGrams: z.number().positive().max(100000) })).min(1).max(100) }),
  z.object({ action: z.literal("SAVE_TRAY_COUNT"), trayCode: z.string().trim().min(1).max(80), phase: z.enum(["OPEN", "CLOSE"]), imageBase64: z.string().min(100).max(8 * 1024 * 1024) }),
  z.object({ action: z.literal("SET_PRODUCT_COST"), productId: z.string(), inventoryCostInr: z.number().min(0).max(1000000000) }),
  z.object({ action: z.literal("CREATE_GIFT_PLAN"), customerId: z.string().optional(), personName: z.string().trim().min(2).max(120), relationship: z.string().trim().min(2).max(80), occasion: z.string().trim().min(2).max(100), occasionAt: z.string().datetime(), budgetInr: z.number().positive().max(100000000), preferences: z.array(z.string().trim().min(1).max(50)).max(12).default([]) }),
  z.object({ action: z.literal("UPDATE_VISIT_STATUS"), visitId: z.string(), status: z.enum(["BOOKED", "PREPARING", "ARRIVED", "COMPLETED", "CANCELLED"]) }),
  z.object({ action: z.literal("ENABLE_PUBLIC_BOOKING") }),
]);

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || !["OWNER", "SUPERADMIN", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager showroom access is required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [company, customers, exchanges, walletEntries, products, batches, traySessions, visits, giftPlans, certificates, rates, branches, jobs, karigars] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, publicBookingToken: true } }),
    prisma.customer.findMany({ where: { companyId }, select: { id: true, name: true, phone: true }, orderBy: { name: "asc" }, take: 1000 }),
    prisma.oldGoldExchange.findMany({ where: { companyId }, include: { customer: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.goldWalletEntry.findMany({ where: { companyId }, include: { customer: { select: { id: true, name: true, phone: true } }, branch: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.product.findMany({ where: { companyId }, select: { id: true, code: true, name: true, category: true, purityLabel: true, purityPct: true, netWeightG: true, makingChargeType: true, makingChargeVal: true, stoneCharges: true, wastagePct: true, stockQty: true, status: true, locationTray: true, inventoryCostInr: true, createdAt: true, lastSoldAt: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
    prisma.goldMeltBatch.findMany({ where: { companyId }, include: { links: { include: { sourceExchange: { select: { exchangeNo: true, itemDescription: true, createdAt: true } }, product: { select: { code: true, name: true } } } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.trayCountSession.findMany({ where: { companyId }, select: { id: true, trayCode: true, phase: true, expectedCount: true, observedCount: true, modelVersion: true, confidence: true, mismatch: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.showroomVisit.findMany({ where: { companyId }, orderBy: { startsAt: "asc" }, take: 100 }),
    prisma.familyGiftPlan.findMany({ where: { companyId }, include: { customer: { select: { id: true, name: true } } }, orderBy: { occasionAt: "asc" }, take: 100 }),
    prisma.stoneCertificate.findMany({ where: { companyId }, select: { id: true, productId: true, labName: true, certificateNo: true, carat: true, colorGrade: true, clarityGrade: true, cutGrade: true, shape: true, ocrConfidence: true, verifiedAt: true, createdAt: true, product: { select: { code: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.metalRate.findMany({ where: { companyId, metalType: "GOLD" }, orderBy: { effectiveAt: "desc" }, take: 100 }),
    prisma.branch.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    hasModuleAccess(session.user, "MANUFACTURING") ? prisma.jobCard.findMany({ where: { companyId, currentStage: { not: "COMPLETED" } }, select: { id: true, jobCardNo: true, currentStage: true, dueDate: true, karigarId: true, productionOrder: { select: { title: true, category: true } } }, orderBy: { dueDate: "asc" }, take: 200 }) : Promise.resolve([]),
    hasModuleAccess(session.user, "MANUFACTURING") ? prisma.karigar.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true, code: true, karigarType: true, specialty: true, maxConcurrentJobs: true, jobCards: { where: { currentStage: { not: "COMPLETED" } }, select: { id: true } } }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const balances = new Map<string, ReturnType<typeof D>>();
  for (const entry of walletEntries) balances.set(entry.customerId, (balances.get(entry.customerId) ?? D(0)).plus(D(entry.fineGrams)));
  const latest24k = rates.find((rate) => D(rate.purityPct).gte(99));
  const rateByLabel = new Map<string, number>();
  for (const rate of rates) if (!rateByLabel.has(rate.purityLabel)) rateByLabel.set(rate.purityLabel, Number(rate.ratePerGram));
  const agedStock = products.filter((p) => p.stockQty > 0 && p.status === "IN_STOCK" && Math.floor((Date.now() - (p.lastSoldAt ?? p.createdAt).getTime()) / 86_400_000) >= 120).map((p) => {
    const anchor = p.lastSoldAt ?? p.createdAt;
    const priceRate = rateByLabel.get(p.purityLabel) ?? (latest24k ? Number(latest24k.ratePerGram) * Number(p.purityPct) / 99.9 : 0);
    const quote = calculateJewelleryPrice({ netWeightG: p.netWeightG, ratePerGram: priceRate, makingChargeType: p.makingChargeType, makingChargeVal: p.makingChargeVal, stoneCharges: p.stoneCharges, wastagePct: p.wastagePct, gstPct: 0 });
    const fineGrams = D(p.netWeightG).mul(D(p.purityPct)).div(100).toDecimalPlaces(4);
    return { id: p.id, code: p.code, name: p.name, category: p.category, ageDays: Math.floor((Date.now() - anchor.getTime()) / 86_400_000), stockQty: p.stockQty, inventoryCostInr: p.inventoryCostInr?.toString() ?? null, estimatedHoldValueInr: quote.taxableAmount, estimatedMeltValueInr: latest24k ? fineGrams.mul(D(latest24k.ratePerGram)).mul("0.985").toFixed(2) : null };
  });
  const walletBalances = customers.map((customer) => ({ ...customer, fineGrams: (balances.get(customer.id) ?? D(0)).toDecimalPlaces(4).toFixed(4) }));
  return NextResponse.json({ company, customers, walletBalances, walletEntries, exchanges, products, batches, traySessions, visits, giftPlans, certificates, agedStock, liveRate24k: latest24k ? Number(latest24k.ratePerGram) : null, branches, jobs, karigars });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || !["OWNER", "SUPERADMIN", "MANAGER"].includes(session.user.role)) return NextResponse.json({ error: "Owner or Manager showroom access is required" }, { status: 403 });
  const parsed = actionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "CREATE_WALLET_CREDIT") {
    const customer = await prisma.customer.findFirst({ where: { id: d.customerId, companyId }, select: { id: true } });
    if (!customer) return NextResponse.json({ error: "Customer not found in this company" }, { status: 404 });
    if (d.branchId && !(await prisma.branch.findFirst({ where: { id: d.branchId, companyId, isActive: true } }))) return NextResponse.json({ error: "Branch is invalid" }, { status: 400 });
    const rate = await prisma.metalRate.findFirst({ where: { companyId, metalType: "GOLD", purityPct: { gte: 99 } }, orderBy: { effectiveAt: "desc" } });
    if (!rate) return NextResponse.json({ error: "A current 24K gold rate is required before fine-gram wallet credit can be posted." }, { status: 409 });
    if (d.deductionPct >= d.meltedPurityPct) {
      return NextResponse.json(
        { error: `Deduction (${d.deductionPct}%) must be strictly less than melted purity (${d.meltedPurityPct}%).` },
        { status: 400 }
      );
    }
    const effectivePct = d.meltedPurityPct - d.deductionPct;
    const fineGrams = toFineWeight(d.grossWeightG, effectivePct);
    const valueInr = fineGrams.mul(D(rate.ratePerGram)).toDecimalPlaces(2);
    const result = await prisma.$transaction(async (tx) => {
      const exchangeCount = await tx.oldGoldExchange.count({ where: { companyId } });
      const exchange = await tx.oldGoldExchange.create({ data: { companyId, exchangeNo: `OGX-${String(exchangeCount + 1).padStart(6, "0")}`, customerId: customer.id, itemDescription: d.itemDescription, grossWeightG: D(d.grossWeightG).toFixed(4), meltedPurityPct: D(d.meltedPurityPct).toFixed(4), deductionPct: D(d.deductionPct).toFixed(4), fineWeightG: fineGrams.toFixed(4), ratePerGram24k: rate.ratePerGram, creditValue: valueInr.toFixed(2), receivedBy: session.user.name || "Staff" } });
      const entry = await tx.goldWalletEntry.create({ data: { companyId, customerId: customer.id, branchId: d.branchId, sourceExchangeId: exchange.id, entryType: "OLD_GOLD_CREDIT", fineGrams: fineGrams.toFixed(4), ratePerGram24k: rate.ratePerGram, valueInr: valueInr.toFixed(2), note: `Old gold intake ${exchange.exchangeNo}: ${d.itemDescription}`, createdBy: session.user.name || "Staff" } });
      await appendMetalLedger(tx, { companyId, accountScope: "OLD_GOLD", direction: "IN", purityLabel: `${effectivePct.toFixed(1)}% Melted`, purityPct: effectivePct, grossWeightG: d.grossWeightG, referenceType: "OLD_GOLD", referenceId: exchange.id, description: `Wallet credit ${exchange.exchangeNo}`, idempotencyKey: `wallet-og-${exchange.id}`, createdBy: session.user.name || "Staff" });
      return { exchange, entry };
    });
    await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "GOLD_WALLET_CREDIT", entityType: "GoldWalletEntry", entityId: result.entry.id, summary: `Credited ${fineGrams.toFixed(4)} fine grams to customer wallet at ₹${D(rate.ratePerGram).toFixed(2)}/g` });
    return NextResponse.json(result, { status: 201 });
  }

  if (d.action === "CREATE_LINEAGE_BATCH") {
    const sourceIds = [...new Set(d.allocations.map((a) => a.sourceExchangeId))];
    const productIds = [...new Set(d.allocations.map((a) => a.productId))];
    const [sources, products] = await Promise.all([
      prisma.oldGoldExchange.findMany({ where: { companyId, id: { in: sourceIds } }, select: { id: true, fineWeightG: true } }),
      prisma.product.findMany({ where: { companyId, id: { in: productIds } }, select: { id: true, netWeightG: true, purityPct: true, stockQty: true } }),
    ]);
    if (sources.length !== sourceIds.length || products.length !== productIds.length) return NextResponse.json({ error: "One or more sources/products do not belong to this company." }, { status: 400 });
    const oldSourceLinks = await prisma.goldLineageLink.findMany({ where: { companyId, sourceExchangeId: { in: sourceIds } }, select: { sourceExchangeId: true, fineGrams: true } });
    const oldProductLinks = await prisma.goldLineageLink.findMany({ where: { companyId, productId: { in: productIds } }, select: { productId: true, fineGrams: true } });
    const sourceTotals = new Map<string, ReturnType<typeof D>>();
    const productTotals = new Map<string, ReturnType<typeof D>>();
    for (const a of d.allocations) {
      sourceTotals.set(a.sourceExchangeId, (sourceTotals.get(a.sourceExchangeId) ?? D(0)).plus(D(a.fineGrams)));
      productTotals.set(a.productId, (productTotals.get(a.productId) ?? D(0)).plus(D(a.fineGrams)));
    }
    const sourceUsed = new Map<string, ReturnType<typeof D>>();
    for (const link of oldSourceLinks) sourceUsed.set(link.sourceExchangeId, (sourceUsed.get(link.sourceExchangeId) ?? D(0)).plus(D(link.fineGrams)));
    const productUsed = new Map<string, ReturnType<typeof D>>();
    for (const link of oldProductLinks) productUsed.set(link.productId, (productUsed.get(link.productId) ?? D(0)).plus(D(link.fineGrams)));
    for (const source of sources) if ((sourceUsed.get(source.id) ?? D(0)).plus(sourceTotals.get(source.id) ?? D(0)).gt(source.fineWeightG)) return NextResponse.json({ error: `Allocated lineage exceeds the remaining fine gold in exchange ${source.id}.` }, { status: 409 });
    for (const product of products) {
      const capacity = D(product.netWeightG).mul(product.purityPct).div(100).mul(product.stockQty);
      if ((productUsed.get(product.id) ?? D(0)).plus(productTotals.get(product.id) ?? D(0)).gt(capacity)) return NextResponse.json({ error: `Allocated lineage exceeds the product's fine-gold capacity (${capacity.toFixed(4)}g).` }, { status: 409 });
    }
    const batch = await prisma.$transaction(async (tx) => {
      const row = await tx.goldMeltBatch.create({ data: { companyId, batchCode: d.batchCode, notes: d.notes, createdBy: session.user.name || "Staff" } });
      await tx.goldLineageLink.createMany({ data: d.allocations.map((a) => ({ companyId, batchId: row.id, sourceExchangeId: a.sourceExchangeId, productId: a.productId, fineGrams: D(a.fineGrams).toFixed(4), createdBy: session.user.name || "Staff" })) });
      return tx.goldMeltBatch.findUnique({ where: { id: row.id }, include: { links: true } });
    });
    await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "CREATE_GOLD_LINEAGE", entityType: "GoldMeltBatch", entityId: batch!.id, summary: `Created lineage batch ${d.batchCode} with ${d.allocations.length} allocation(s)` });
    return NextResponse.json({ batch }, { status: 201 });
  }

  if (d.action === "SAVE_TRAY_COUNT") {
    if (!session.user.aiEnabled || !hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) return NextResponse.json({ error: "AI Vision entitlement is required for tray counting." }, { status: 403 });
    const imageBuffer = Buffer.from(d.imageBase64.replace(/^data:image\/[\w.+-]+;base64,/, ""), "base64");
    if (imageBuffer.length > 5 * 1024 * 1024) return NextResponse.json({ error: "Tray image must be 5 MB or smaller." }, { status: 413 });
    const inference = await runRoboflowInference({ task: "tray_counting", imageBase64: d.imageBase64, minConfidence: 0.55 });
    if (!inference.ok || inference.estimatedPieceCount === undefined || inference.modelVersion === "rfdetr-base") return NextResponse.json({ error: inference.warnings.join(" ") || "A trained jewellery tray-count model is not configured. No count was saved." }, { status: 409 });
    const products = await prisma.product.findMany({ where: { companyId, locationTray: d.trayCode, status: { in: ["IN_STOCK", "RESERVED"] }, stockQty: { gt: 0 } }, select: { stockQty: true } });
    const expectedCount = products.reduce((total, item) => total + item.stockQty, 0);
    const sessionRow = await prisma.trayCountSession.create({ data: { companyId, trayCode: d.trayCode, phase: d.phase, expectedCount, observedCount: inference.estimatedPieceCount, imageData: imageBuffer, modelVersion: inference.modelVersion, confidence: inference.predictions.length ? Math.min(...inference.predictions.map((p) => p.confidence)) * 100 : null, mismatch: expectedCount !== inference.estimatedPieceCount, createdBy: session.user.name || "Staff" } });
    if (sessionRow.mismatch) await prisma.alertRecord.create({ data: { companyId, alertType: "TRAY_COUNT_MISMATCH", severity: "CRITICAL", title: `Tray ${d.trayCode} count mismatch`, message: `${d.phase} count found ${inference.estimatedPieceCount} piece(s), while stock records show ${expectedCount}. Review the saved tray photo.`, entityType: "TrayCountSession", entityId: sessionRow.id, actionUrl: "/vision" } });
    return NextResponse.json({ session: { id: sessionRow.id, trayCode: sessionRow.trayCode, phase: sessionRow.phase, expectedCount, observedCount: inference.estimatedPieceCount, mismatch: sessionRow.mismatch, modelVersion: sessionRow.modelVersion } }, { status: 201 });
  }

  if (d.action === "SET_PRODUCT_COST") {
    const product = await prisma.product.findFirst({ where: { id: d.productId, companyId }, select: { id: true } });
    if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    await prisma.product.update({ where: { id: product.id }, data: { inventoryCostInr: D(d.inventoryCostInr).toFixed(2) } });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "CREATE_GIFT_PLAN") {
    if (d.customerId && !(await prisma.customer.findFirst({ where: { id: d.customerId, companyId }, select: { id: true } }))) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    const plan = await prisma.familyGiftPlan.create({ data: { companyId, customerId: d.customerId, personName: d.personName, relationship: d.relationship, occasion: d.occasion, occasionAt: new Date(d.occasionAt), budgetInr: D(d.budgetInr).toFixed(2), preferences: d.preferences } });
    return NextResponse.json({ plan }, { status: 201 });
  }

  if (d.action === "UPDATE_VISIT_STATUS") {
    const visit = await prisma.showroomVisit.findFirst({ where: { id: d.visitId, companyId }, select: { id: true } });
    if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
    const updated = await prisma.showroomVisit.update({ where: { id: visit.id }, data: { status: d.status } });
    return NextResponse.json({ visit: updated });
  }

  if (d.action === "ENABLE_PUBLIC_BOOKING") {
    if (!["OWNER", "SUPERADMIN"].includes(session.user.role)) return NextResponse.json({ error: "Only the company Owner can create a public booking link." }, { status: 403 });
    const token = randomBytes(32).toString("base64url");
    const updated = await prisma.company.update({ where: { id: companyId }, data: { publicBookingToken: token }, select: { publicBookingToken: true } });
    await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "CREATE_PUBLIC_BOOKING_LINK", entityType: "Company", entityId: companyId, summary: "Created or rotated public showroom booking link" });
    return NextResponse.json({ token: updated.publicBookingToken });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
