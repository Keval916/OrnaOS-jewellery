import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { calculateWeightedAverageCost } from "@/lib/stones/calculations";

/**
 * Legacy /api/stones endpoint unified onto the canonical Stone & StoneMovement schema.
 * Delegates writes to /api/showroom/stones for single source of truth.
 */
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "INVENTORY")) {
    return NextResponse.json({ error: "Stone Store access denied" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get("status") || "";
  const companyId = session.user.companyId;
  const mappedStatus = statusFilter === "IN_STOCK" ? "AVAILABLE" : statusFilter;

  const [stones, movements] = await Promise.all([
    prisma.stone.findMany({
      where: {
        companyId,
        ...(mappedStatus && mappedStatus !== "ALL" ? { currentStatus: mappedStatus as never } : {}),
      },
      include: {
        supplier: { select: { name: true } },
        currentJobCard: { select: { jobCardNo: true, karigar: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.stoneMovement.findMany({
      where: { companyId },
      include: {
        stone: { select: { stoneNo: true, certificateNo: true, carat: true, shape: true } },
        recordedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  let totalCarat = D(0);
  let availableCarat = D(0);
  let withKarigarCarat = D(0);
  let onMemoCarat = D(0);
  let lostCarat = D(0);
  let totalCostINR = D(0);
  const statusCounts: Record<string, number> = {
    IN_STOCK: 0,
    AVAILABLE: 0,
    ON_MEMO: 0,
    WITH_KARIGAR: 0,
    SET: 0,
    RETURNED: 0,
    SOLD: 0,
    LOST: 0,
  };

  for (const s of stones) {
    statusCounts[s.currentStatus] = (statusCounts[s.currentStatus] ?? 0) + 1;
    if (s.currentStatus === "AVAILABLE") statusCounts.IN_STOCK += 1;
    if (s.currentStatus === "AVAILABLE" || s.currentStatus === "RETURNED") availableCarat = availableCarat.plus(D(s.carat));
    if (s.currentStatus === "WITH_KARIGAR") withKarigarCarat = withKarigarCarat.plus(D(s.carat));
    if (s.currentStatus === "ON_MEMO") onMemoCarat = onMemoCarat.plus(D(s.carat));
    if (s.currentStatus === "LOST") lostCarat = lostCarat.plus(D(s.carat));
    if (["AVAILABLE", "RETURNED", "ON_MEMO", "WITH_KARIGAR"].includes(s.currentStatus)) {
      totalCarat = totalCarat.plus(D(s.carat));
      totalCostINR = totalCostINR.plus(D(s.costInr));
    }
  }

  return NextResponse.json({
    stones: stones.map((s) => ({
      id: s.id,
      stockNo: s.stoneNo,
      certificateNo: s.certificateNo,
      lab: s.labName,
      lotNo: s.lotNo,
      stoneType: s.stoneType,
      shape: s.shape || "Round",
      carat: s.carat.toString(),
      colour: s.colorGrade,
      clarity: s.clarityGrade,
      cut: s.cutGrade,
      costINR: s.costInr.toString(),
      sellingPriceINR: s.costInr.toString(),
      ownership: s.ownershipType,
      status: s.currentStatus === "AVAILABLE" ? "IN_STOCK" : s.currentStatus,
      supplierName: s.supplier?.name || null,
      jobCardNo: s.currentJobCard?.jobCardNo || null,
      karigarName: s.currentJobCard?.karigar?.name || null,
      notes: s.notes,
      createdAt: s.createdAt,
    })),
    movements: movements.map((m) => ({
      id: m.id,
      movementType: m.movementType,
      fromStatus: m.fromStatus,
      toStatus: m.toStatus,
      referenceId: m.reference,
      notes: m.notes,
      createdBy: m.recordedBy?.name || "Staff",
      createdAt: m.createdAt,
      stone: {
        stockNo: m.stone.stoneNo,
        certificateNo: m.stone.certificateNo,
        carat: m.stone.carat.toString(),
        shape: m.stone.shape || "Round",
      },
    })),
    missingReport: stones
      .filter((s) => s.currentStatus === "LOST")
      .map((s) => ({
        stoneId: s.id,
        stockNo: s.stoneNo,
        certificateNo: s.certificateNo,
        carat: s.carat.toString(),
        shape: s.shape || "Round",
        karigarName: s.currentJobCard?.karigar?.name || "Unknown",
        jobCardNo: s.currentJobCard?.jobCardNo || "—",
        costINR: s.costInr.toString(),
      })),
    summary: {
      totalStones: stones.length,
      statusCounts,
      activeCarat: totalCarat.toFixed(4),
      availableCarat: availableCarat.toFixed(4),
      withKarigarCarat: withKarigarCarat.toFixed(4),
      onMemoCarat: onMemoCarat.toFixed(4),
      lostCarat: lostCarat.toFixed(4),
      activeCostINR: totalCostINR.toFixed(2),
      weightedAvgCostPerCarat: calculateWeightedAverageCost(totalCostINR, totalCarat),
    },
  });
}

export async function POST() {
  return NextResponse.json(
    { error: "Use /api/showroom/stones (Stone Store) for all new append-only stone movements." },
    { status: 410 },
  );
}
