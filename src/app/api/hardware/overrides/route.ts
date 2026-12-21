import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { writeAuditLog } from "@/lib/ledger";
import { D } from "@/lib/decimal";

const schema = z.object({
  measurementId: z.string().min(1),
  newGrossG: z.string().regex(/^\d{1,8}(\.\d{1,4})?$/),
  reason: z.string().trim().min(10).max(300),
});

/**
 * Corrects a measurement. The original value is kept in the measurement row (grossG) and every
 * correction is a WeightOverride row. Only the effective weight changes, and only with approval.
 */
export async function POST(req: Request) {
  const guard = await hardwareGuard("hardware.overrides.approve");
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid correction", 400, { details: parsed.error.flatten() });

  const measurement = await prisma.weightMeasurement.findFirst({ where: { id: parsed.data.measurementId, companyId } });
  if (!measurement) return bad("Measurement not found", 404);
  if (measurement.consumedByTagId) return bad("This weight is already used by a tag. Void the tag before correcting it.", 409);

  const newG = D(parsed.data.newGrossG);
  if (newG.lte(0)) return bad("Corrected weight must be greater than zero");

  const previous = measurement.effectiveGrossG.toString();
  const [override] = await prisma.$transaction([
    prisma.weightOverride.create({
      data: {
        measurementId: measurement.id,
        previousG: previous,
        newG: newG.toFixed(4),
        reason: parsed.data.reason,
        requestedBy: session.user.name || session.user.id,
        approvedBy: session.user.name || session.user.id,
      },
    }),
    prisma.weightMeasurement.update({
      where: { id: measurement.id },
      data: { status: "OVERRIDDEN", effectiveGrossG: newG.toFixed(4) },
    }),
  ]);

  await logDeviceEvent(companyId, "WEIGHT_OVERRIDDEN", { measurementId: measurement.id, originalG: measurement.grossG.toString(), previousG: previous, newG: newG.toFixed(4), reason: parsed.data.reason }, measurement.deviceId, session.user.id);
  await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "WEIGHT_OVERRIDE", entityType: "WeightMeasurement", entityId: measurement.id, summary: `Corrected weight ${previous}g to ${newG.toFixed(4)}g (original ${measurement.grossG.toString()}g kept)` });
  return NextResponse.json({ override });
}
