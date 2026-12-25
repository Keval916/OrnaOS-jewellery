import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { D, calculateJewelleryPrice } from "@/lib/decimal";

function getBookableSlots(now = new Date()) {
  const slots: Date[] = [];
  const istNow = new Date(now.getTime() + 330 * 60_000);
  const startDay = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
  for (let day = 0; day < 14; day += 1) {
    for (let hour = 10; hour < 18; hour += 1) {
      for (const minute of [0, 30]) {
        const utcMillis = startDay + day * 86_400_000 + (hour * 60 + minute - 330) * 60_000;
        const slot = new Date(utcMillis);
        if (slot.getTime() > now.getTime() + 60 * 60_000) slots.push(slot);
      }
    }
  }
  return slots;
}

async function resolvePublicCompany(token: string) {
  if (token.length < 32 || token.length > 128) return null;
  return prisma.company.findFirst({ where: { publicBookingToken: token, enableShowroom: true }, select: { id: true, name: true, city: true, phone: true, defaultGstPct: true } });
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") || "";
  const company = await resolvePublicCompany(token);
  if (!company) return NextResponse.json({ error: "This showroom booking link is invalid or disabled." }, { status: 404 });
  const now = new Date();
  const slots = getBookableSlots(now);
  const [products, rates, booked] = await Promise.all([
    prisma.product.findMany({ where: { companyId: company.id, status: "IN_STOCK", stockQty: { gt: 0 } }, select: { id: true, code: true, name: true, category: true, purityLabel: true, netWeightG: true, makingChargeType: true, makingChargeVal: true, stoneCharges: true, wastagePct: true, stockQty: true, images: { where: { isPrimary: true }, select: { filePath: true }, take: 1 } }, orderBy: { name: "asc" }, take: 300 }),
    prisma.metalRate.findMany({ where: { companyId: company.id, metalType: "GOLD" }, orderBy: { effectiveAt: "desc" }, take: 100 }),
    prisma.showroomVisit.findMany({ where: { companyId: company.id, startsAt: { in: slots }, status: { not: "CANCELLED" } }, select: { startsAt: true } }),
  ]);
  const rateByLabel = new Map<string, number>();
  for (const rate of rates) if (!rateByLabel.has(rate.purityLabel)) rateByLabel.set(rate.purityLabel, Number(rate.ratePerGram));
  const publicProducts = products.map((product) => {
    const rate = rateByLabel.get(product.purityLabel) ?? 0;
    const quote = rate ? calculateJewelleryPrice({ netWeightG: product.netWeightG, ratePerGram: rate, makingChargeType: product.makingChargeType, makingChargeVal: product.makingChargeVal, stoneCharges: product.stoneCharges, wastagePct: product.wastagePct, gstPct: company.defaultGstPct }) : null;
    return { id: product.id, code: product.code, name: product.name, category: product.category, purityLabel: product.purityLabel, availableQty: product.stockQty, imagePath: product.images[0]?.filePath ?? null, estimatedUnitPriceInr: quote?.totalAmount ?? null };
  });
  const bookedSet = new Set(booked.map((row) => row.startsAt.toISOString()));
  return NextResponse.json({ company: { name: company.name, city: company.city, phone: company.phone }, products: publicProducts, slots: slots.filter((slot) => !bookedSet.has(slot.toISOString())).map((slot) => slot.toISOString()), currency: "INR", priceNote: "Product estimates use the current store metal rate. The selected products and displayed estimates are locked for 24 hours after booking." });
}

const bookingSchema = z.object({ token: z.string().min(32).max(128), customerName: z.string().trim().min(2).max(120), customerPhone: z.string().trim().min(8).max(24), startsAt: z.string().datetime(), productIds: z.array(z.string()).max(10) });

export async function POST(req: Request) {
  const parsed = bookingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const company = await resolvePublicCompany(parsed.data.token);
  if (!company) return NextResponse.json({ error: "This showroom booking link is invalid or disabled." }, { status: 404 });
  const startsAt = new Date(parsed.data.startsAt);
  if (!getBookableSlots().some((slot) => slot.getTime() === startsAt.getTime())) return NextResponse.json({ error: "Please choose an available showroom slot in the next 14 days." }, { status: 400 });
  const uniqueIds = [...new Set(parsed.data.productIds)];
  if (uniqueIds.length !== parsed.data.productIds.length) return NextResponse.json({ error: "A product can be selected only once." }, { status: 400 });
  try {
    const [products, rates, existingCustomer] = await Promise.all([
      prisma.product.findMany({ where: { companyId: company.id, id: { in: uniqueIds }, status: "IN_STOCK", stockQty: { gt: 0 } }, select: { id: true, code: true, name: true, category: true, purityLabel: true, netWeightG: true, makingChargeType: true, makingChargeVal: true, stoneCharges: true, wastagePct: true, stockQty: true } }),
      prisma.metalRate.findMany({ where: { companyId: company.id, metalType: "GOLD" }, orderBy: { effectiveAt: "desc" }, take: 100 }),
      prisma.customer.findFirst({ where: { companyId: company.id, phone: parsed.data.customerPhone }, select: { id: true } }),
    ]);
    if (products.length !== uniqueIds.length) return NextResponse.json({ error: "One or more selected pieces are no longer available." }, { status: 409 });
    const rateByLabel = new Map<string, number>();
    for (const rate of rates) if (!rateByLabel.has(rate.purityLabel)) rateByLabel.set(rate.purityLabel, Number(rate.ratePerGram));
    const snapshot = products.map((product) => {
      const rate = rateByLabel.get(product.purityLabel);
      if (!rate) throw new Error(`No current store rate is available for ${product.purityLabel}.`);
      const quote = calculateJewelleryPrice({ netWeightG: product.netWeightG, ratePerGram: rate, makingChargeType: product.makingChargeType, makingChargeVal: product.makingChargeVal, stoneCharges: product.stoneCharges, wastagePct: product.wastagePct, gstPct: company.defaultGstPct });
      return { id: product.id, code: product.code, name: product.name, category: product.category, purityLabel: product.purityLabel, ratePerGram: rate, estimatedUnitPriceInr: Number(quote.totalAmount) };
    });
    const total = snapshot.reduce((sum, row) => sum + row.estimatedUnitPriceInr, 0);
    const visit = await prisma.showroomVisit.create({ data: { companyId: company.id, customerId: existingCustomer?.id, customerName: parsed.data.customerName, customerPhone: parsed.data.customerPhone, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000), productIds: uniqueIds, productSnapshot: snapshot, lockedTotalInr: D(total).toFixed(2) } });
    return NextResponse.json({ visit: { id: visit.id, companyName: company.name, startsAt: visit.startsAt, lockedTotalInr: visit.lockedTotalInr } }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "That slot was just booked. Please choose another time." }, { status: 409 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create the appointment." }, { status: 400 });
  }
}
