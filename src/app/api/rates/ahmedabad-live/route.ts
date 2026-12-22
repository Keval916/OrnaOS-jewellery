import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Live gold & silver rates are accessible across ALL OrnaOS modules (CORE).
  if (!hasModuleAccess(session.user, "CORE") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Unauthorized module access" }, { status: 403 });
  }

  const live = await fetchAhmedabadLiveRates();
  return NextResponse.json(live);
}

export async function POST() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const canSyncRates =
    session.user.role === "OWNER" ||
    session.user.role === "SUPERADMIN" ||
    session.user.role === "MANAGER" ||
    hasModuleAccess(session.user, "SHOWROOM") ||
    hasModuleAccess(session.user, "MANUFACTURING") ||
    hasModuleAccess(session.user, "ACCOUNTS");
  if (!canSyncRates) {
    return NextResponse.json({ error: "You do not have permission to sync live metal rates" }, { status: 403 });
  }

  const live = await fetchAhmedabadLiveRates();
  if (!live.ok) {
    return NextResponse.json({ error: live.error || "Live Ahmedabad rate fetch failed", live }, { status: 502 });
  }

  const companyId = session.user.companyId;
  const recordedBy = `${session.user.name || "Owner"} (Ahmedabad Live Sync)`;
  const updates: Array<{ metalType: "GOLD" | "SILVER"; purityLabel: string; purityPct: string; ratePerGram: string }> = [];

  if (live.gold24kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: live.gold24kPerGram.toFixed(2) });
  }
  if (live.gold22kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: live.gold22kPerGram.toFixed(2) });
  }
  if (live.gold18kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: live.gold18kPerGram.toFixed(2) });
  }
  if (live.gold14kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "14K (585)", purityPct: "58.5000", ratePerGram: live.gold14kPerGram.toFixed(2) });
  }
  if (live.silverPerGram) {
    updates.push({ metalType: "SILVER", purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: live.silverPerGram.toFixed(2) });
  }

  for (const u of updates) {
    await prisma.metalRate.create({
      data: {
        companyId,
        ...u,
        recordedBy,
        notes: `Synced from ${live.source} at ${live.fetchedAt}`,
      },
    });
  }

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "SYNC_AHMEDABAD_LIVE_RATES",
    entityType: "MetalRate",
    entityId: companyId,
    summary: `Synced Ahmedabad live rates (24K: ₹${live.gold24kPerGram}/g, 22K: ₹${live.gold22kPerGram}/g)`,
  });

  return NextResponse.json({ ok: true, live, appliedCount: updates.length });
}
