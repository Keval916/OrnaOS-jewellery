import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CATEGORY_MAKING_DEFAULTS } from "@/lib/ai/tools";
import { calculateJewelleryPrice } from "@/lib/decimal";
import { requireApiPermission } from "@/lib/access";

const schema = z.object({
  category: z.string().min(2),
  purityLabel: z.string().min(2),
  netWeightG: z.number().positive(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.assistant.use", "showroom.catalogue.create", "sales.pos.create");
  if (permissionDenied) return permissionDenied;
  if (!session.user.aiEnabled) {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "AI_ASSISTANT") || !hasAiFeatureAccess(session.user, "AI_TEXT")) {
    return NextResponse.json({ error: "AI price assistance is not included in this license" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  const { category, purityLabel, netWeightG } = parsed.data;
  const companyId = session.user.companyId;

  const [company, latestRate] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } }),
    prisma.metalRate.findFirst({ where: { companyId, purityLabel }, orderBy: { effectiveAt: "desc" } }),
  ]);

  const ratePerGram = latestRate ? Number(latestRate.ratePerGram) : 7200;
  const def = CATEGORY_MAKING_DEFAULTS[category] ?? CATEGORY_MAKING_DEFAULTS.Ring;
  const gstPct = Number(company?.defaultGstPct ?? 3);

  const calc = calculateJewelleryPrice({
    netWeightG,
    ratePerGram,
    makingChargeType: def.makingChargeType,
    makingChargeVal: def.makingChargeVal,
    stoneCharges: 0,
    wastagePct: def.wastagePct,
    gstPct,
  });

  return NextResponse.json({
    makingChargeType: def.makingChargeType,
    makingChargeVal: def.makingChargeVal,
    wastagePct: def.wastagePct,
    reason: def.reason,
    ratePerGram,
    gstPct,
    breakdown: calc,
  });
}
