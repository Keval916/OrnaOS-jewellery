import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { inferPurityPercent } from "@/lib/decimal";
import { writeAuditLog } from "@/lib/ledger";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Live gold & silver rates are shared across ALL licensed modules (CORE access).
  if (!hasModuleAccess(session.user, "CORE") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Unauthorized module access" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const force = searchParams.get("force") === "1";

  // Live session heartbeat: update lastActiveAt so Superadmin sees real-time Online / Offline status
  void prisma.user
    .update({ where: { id: session.user.id }, data: { lastActiveAt: new Date() } })
    .catch(() => undefined);

  // Automatically check & persist changed live bullion rates — zero manual sync required!
  const auto = await getOrAutoRefreshLiveRates(session.user.companyId, force);
  const history = await prisma.metalRate.findMany({
    where: {
      companyId: session.user.companyId,
      ...(auto.region === "IN"
        ? {
            NOT: [
              { purityLabel: { contains: "21K" } },
              { notes: { contains: "DUBAI_" } },
            ],
          }
        : {}),
    },
    orderBy: { effectiveAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    latest: auto.latest,
    ratesMap: auto.ratesMap,
    autoUpdated: auto.updated,
    source: auto.source,
    region: auto.region,
    currency: auto.currency,
    taxLabel: auto.taxLabel,
    defaultTaxPct: auto.defaultTaxPct,
    history,
  });
}

const createRateSchema = z.object({
  metalType: z.enum(["GOLD", "SILVER", "PLATINUM"]),
  purityLabel: z.string().min(2),
  ratePerGram: z.number().positive(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const canUpdateRates =
    session.user.role === "OWNER" ||
    session.user.role === "SUPERADMIN" ||
    session.user.role === "MANAGER" ||
    hasModuleAccess(session.user, "SHOWROOM") ||
    hasModuleAccess(session.user, "MANUFACTURING") ||
    hasModuleAccess(session.user, "ACCOUNTS");
  if (!canUpdateRates) {
    return NextResponse.json({ error: "You do not have permission to update metal rates" }, { status: 403 });
  }

  const parsed = createRateSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const purityPct = inferPurityPercent(parsed.data.purityLabel);
  const created = await prisma.metalRate.create({
    data: {
      companyId: session.user.companyId,
      metalType: parsed.data.metalType,
      purityLabel: parsed.data.purityLabel,
      purityPct: purityPct.toFixed(4),
      ratePerGram: parsed.data.ratePerGram.toFixed(2),
      recordedBy: session.user.name || "Staff",
      notes: parsed.data.notes,
    },
  });

  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: "UPDATE_METAL_RATE",
    entityType: "MetalRate",
    entityId: created.id,
    summary: `Set ${created.purityLabel} rate to ${session.user.currency || "INR"} ${created.ratePerGram}/g`,
  });

  return NextResponse.json({ rate: created });
}
