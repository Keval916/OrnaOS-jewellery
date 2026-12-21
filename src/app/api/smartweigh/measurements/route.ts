import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateAndComputeWeight } from "@/lib/smartweigh/weight-engine";
import { randomUUID } from "node:crypto";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const measurements = await prisma.weightMeasurement.findMany({
    where: { companyId: session.user.companyId },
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
  source: z.enum(["HARDWARE_SCALE", "MANUAL_ENTRY", "SIMULATED_DEMO"]).default("MANUAL_ENTRY"),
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

  const parsed = createMeasurementSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const companyId = session.user.companyId;
  const idempotencyKey = d.idempotencyKey || randomUUID();

  // Duplicate prevention
  const dup = await prisma.weightMeasurement.findUnique({
    where: { companyId_idempotencyKey: { companyId, idempotencyKey } },
  });
  if (dup) {
    return NextResponse.json({ measurement: dup, duplicatePrevented: true });
  }

  let maxCapacityG = "600";
  if (d.deviceId) {
    const device = await prisma.hardwareDevice.findFirst({ where: { id: d.deviceId, companyId } });
    if (!device) return NextResponse.json({ error: "Hardware device not found" }, { status: 404 });
    maxCapacityG = device.maxCapacityG.toString();
  }

  const check = validateAndComputeWeight({
    grossWeight: d.grossWeight,
    tareWeight: d.tareWeight ?? 0,
    stoneWeight: d.stoneWeight ?? 0,
    unit: d.unit,
    maxCapacityG,
    isStable: d.isStable,
    isOverload: d.isOverload,
    purityPct: d.purityPct,
  });

  if (!check.valid) {
    return NextResponse.json({ error: check.errors.join(" "), details: check }, { status: 400 });
  }

  const measurement = await prisma.weightMeasurement.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      stationId: d.stationId || null,
      idempotencyKey,
      source: d.source,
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

  await prisma.deviceAuditLog.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      action: "WEIGHT_CAPTURED",
      summary: `Captured ${check.grossWeightG}g gross / ${check.netWeightG}g net (${d.source}) for ${d.workflowType}`,
      actorName: session.user.name || "Operator",
    },
  });

  return NextResponse.json({ measurement, computed: check });
}
