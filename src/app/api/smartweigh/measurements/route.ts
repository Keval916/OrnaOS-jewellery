import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateAndComputeWeight } from "@/lib/smartweigh/weight-engine";
import { idempotencyPayloadMatches } from "@/lib/mission-safety";
import { randomUUID } from "node:crypto";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const scopes = (["SHOWROOM", "MANUFACTURING"] as const).filter(scope => hasModuleAccess(session.user, scope));
  if (!scopes.length) return NextResponse.json({ error: "Module access required" }, { status: 403 });
  const measurements = await prisma.weightMeasurement.findMany({
    where: { companyId: session.user.companyId, moduleScope: { in: scopes } },
    include: {
      device: { select: { name: true, model: true, isSimulated: true } },
      station: { select: { code: true, name: true } },
    },
    orderBy: { measuredAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ measurements });
}

const createMeasurementSchema = z.object({
  deviceId: z.string().optional(),
  stationId: z.string().optional(),
  idempotencyKey: z.string().min(4).max(120).optional(),
  source: z.enum(["HARDWARE_SCALE", "MANUAL_ENTRY"]).default("MANUAL_ENTRY"),
  moduleScope: z.enum(["SHOWROOM", "MANUFACTURING"]).default("SHOWROOM"),
  workflowType: z.string().min(2).max(60).default("TAGGING"),
  referenceType: z.string().max(60).optional(),
  referenceId: z.string().max(120).optional(),
  grossWeight: z.union([z.number(), z.string()]),
  tareWeight: z.union([z.number(), z.string()]).optional(),
  stoneWeight: z.union([z.number(), z.string()]).optional(),
  unit: z.enum(["g", "mg", "ct", "tola", "oz"]).default("g"),
  isStable: z.boolean().default(true),
  isOverload: z.boolean().default(false),
  rawResponse: z.string().max(250).optional(),
  purityPct: z.number().min(0).max(100).default(91.6),
  notes: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createMeasurementSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const companyId = session.user.companyId;
  const idempotencyKey = d.idempotencyKey || randomUUID();

  if (!hasModuleAccess(session.user, d.moduleScope)) return NextResponse.json({ error: "Module access required" }, { status: 403 });
  // A browser assertion is not trusted device attestation. Keep operator-confirmed
  // readings usable, but do not store them as verified hardware captures.
  const source = "MANUAL_ENTRY" as const;
  if (d.referenceType || d.referenceId) return NextResponse.json({ error: "Linked measurements require a verified workflow reference" }, { status: 400 });
  let maxCapacityG = "600";
  if (d.stationId) {
    const station = await prisma.weighingStation.findFirst({ where: { id: d.stationId, companyId, isActive: true, moduleScope: { in: [d.moduleScope, "COMBINED"] } } });
    if (!station) return NextResponse.json({ error: "Station not available for this module" }, { status: 404 });
  }
  if (d.deviceId) {
    const device = await prisma.hardwareDevice.findFirst({ where: { id: d.deviceId, companyId, isEnabled: true, deviceKind: "WEIGHING_SCALE" } });
    if (!device || !d.stationId || device.stationId !== d.stationId) return NextResponse.json({ error: "Device not available at this station" }, { status: 400 });
    maxCapacityG = device.maxCapacityG.toString();
  }

  let check;
  try { check = validateAndComputeWeight({
    grossWeight: d.grossWeight,
    tareWeight: d.tareWeight ?? 0,
    stoneWeight: d.stoneWeight ?? 0,
    unit: d.unit,
    maxCapacityG,
    isStable: d.isStable,
    isOverload: d.isOverload,
    purityPct: d.purityPct,
  }); } catch { return NextResponse.json({ error: "Invalid numeric weight" }, { status: 400 }); }

  if (!check.valid) {
    return NextResponse.json({ error: check.errors.join(" "), details: check }, { status: 400 });
  }

  const result = await prisma.$transaction(async tx => {
  await tx.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId} FOR UPDATE`;
  const dup = await tx.weightMeasurement.findUnique({ where: { companyId_idempotencyKey: { companyId, idempotencyKey } } });
  if (dup) {
    if (!idempotencyPayloadMatches(
      [dup.moduleScope, dup.workflowType, dup.source, dup.deviceId, dup.stationId, dup.operatorId, dup.grossWeightG.toFixed(4), dup.tareWeightG.toFixed(4), dup.netWeightG.toFixed(4), dup.originalUnit],
      [d.moduleScope, d.workflowType, source, d.deviceId ?? null, d.stationId ?? null, session.user.id, check.grossWeightG, check.tareWeightG, check.netWeightG, d.unit]
    )) return { conflict: true as const };
    return { measurement: dup, duplicatePrevented: true };
  }
  const measurement = await tx.weightMeasurement.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      stationId: d.stationId || null,
      idempotencyKey,
      source,
      moduleScope: d.moduleScope,
      workflowType: d.workflowType,
      referenceType: d.referenceType || null,
      referenceId: d.referenceId || null,
      grossWeightG: check.grossWeightG,
      tareWeightG: check.tareWeightG,
      netWeightG: check.netWeightG,
      originalUnit: d.unit,
      originalValue: String(d.grossWeight),
      isStable: d.isStable,
      isOverload: d.isOverload,
      rawResponse: d.rawResponse || null,
      operatorId: session.user.id,
      operatorName: session.user.name || session.user.email || "Operator",
      notes: d.notes || null,
    },
  });

  await tx.deviceAuditLog.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      action: "WEIGHT_CAPTURED",
      summary: `Captured ${check.grossWeightG}g gross / ${check.netWeightG}g net (${source}) for ${d.workflowType}`,
      actorName: session.user.name || "Operator",
    },
  });

  return { measurement, duplicatePrevented: false };
  });
  if ("conflict" in result) return NextResponse.json({ error: "Measurement idempotency conflict" }, { status: 409 });
  return NextResponse.json({ ...result, computed: check, provenance: "OPERATOR_CONFIRMED_UNVERIFIED" });
}
