import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { bridgeSecret, verifyReadingSignature } from "@/lib/hardware/signing";
import { can } from "@/lib/permissions";
import { D } from "@/lib/decimal";

const MAX_SKEW_MS = 120_000;

const signedSchema = z.object({
  source: z.enum(["HARDWARE", "SIMULATED"]),
  deviceId: z.string().min(1).max(64),
  grossG: z.string().regex(/^-?\d{1,8}(\.\d{1,4})?$/),
  unit: z.literal("g"),
  stable: z.literal(true),
  measuredAt: z.string().datetime(),
  nonce: z.string().min(8).max(80),
  raw: z.string().max(512),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
  stationId: z.string().nullable().optional(),
});

const manualSchema = z.object({
  source: z.literal("MANUAL"),
  deviceId: z.string().nullable().optional(),
  stationId: z.string().nullable().optional(),
  grossG: z.string().regex(/^\d{1,8}(\.\d{1,4})?$/),
  reason: z.string().trim().min(5).max(200),
});

const bodySchema = z.union([signedSchema, manualSchema]);

/** Recent measurements, optionally only the ones not yet used for a tag. */
export async function GET(req: Request) {
  const guard = await hardwareGuard("hardware.scale.view", "hardware.tags.create");
  if (!guard.ok) return guard.response;
  const { searchParams } = new URL(req.url);
  const onlyFree = searchParams.get("free") === "1";
  const rows = await prisma.weightMeasurement.findMany({
    where: { companyId: guard.session.user.companyId, ...(onlyFree ? { consumedByTagId: null } : {}) },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { device: { select: { name: true } }, overrides: { orderBy: { approvedAt: "desc" }, take: 1 } },
  });
  return NextResponse.json({
    measurements: rows.map((m) => ({ ...m, grossG: m.grossG.toString(), effectiveGrossG: m.effectiveGrossG.toString() })),
  });
}

/**
 * Stores one weight reading.
 * - HARDWARE / SIMULATED: must carry a valid bridge signature over the exact values. Each reading is stored once.
 * - MANUAL: needs the manual-weight permission and a reason. It is labelled MANUAL everywhere.
 */
export async function POST(req: Request) {
  const guard = await hardwareGuard("hardware.scale.capture", "hardware.scale.manual_weight");
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid measurement", 400, { details: parsed.error.flatten() });
  const body = parsed.data;

  if (body.source === "MANUAL") {
    if (!can(session.permissions, "hardware.scale.manual_weight")) {
      return bad("You do not have permission to enter weights manually", 403);
    }
    const weight = D(body.grossG);
    if (weight.lte(0)) return bad("Manual weight must be greater than zero");
    const measurement = await prisma.weightMeasurement.create({
      data: {
        companyId,
        source: "MANUAL",
        status: "ACCEPTED",
        grossG: weight.toFixed(4),
        effectiveGrossG: weight.toFixed(4),
        unit: "g",
        stable: false,
        measuredAt: new Date(),
        operatorUserId: session.user.id,
        operatorName: session.user.name || null,
        note: body.reason,
        deviceId: body.deviceId || null,
        stationId: body.stationId || null,
      },
    });
    await logDeviceEvent(companyId, "MANUAL_WEIGHT", { grossG: weight.toFixed(4), reason: body.reason }, body.deviceId || null, session.user.id);
    return NextResponse.json({ measurement });
  }

  // Hardware or simulated reading: verify the desktop bridge signature first.
  const secret = bridgeSecret();
  if (!secret) {
    return bad("The desktop SmartWeigh bridge is not running. Open OrnaOS desktop to use the scale, or enter the weight manually.", 503, { code: "BRIDGE_UNAVAILABLE" });
  }
  const { signature, ...signedBody } = body;
  if (!verifyReadingSignature(secret, { ...signedBody, grossG: body.grossG, raw: body.raw, stable: true, unit: "g", measuredAt: body.measuredAt, nonce: body.nonce, deviceId: body.deviceId }, signature)) {
    await logDeviceEvent(companyId, "READING_REJECTED_BAD_SIGNATURE", { deviceId: body.deviceId }, null, session.user.id);
    return bad("Weight reading failed verification. It was not recorded.", 422, { code: "BAD_SIGNATURE" });
  }

  const skew = Math.abs(Date.now() - new Date(body.measuredAt).getTime());
  if (!Number.isFinite(skew) || skew > MAX_SKEW_MS) {
    return bad("Weight reading is stale. Capture it again.", 422, { code: "STALE" });
  }

  const device = await prisma.hardwareDevice.findFirst({ where: { id: body.deviceId, companyId } });
  if (!device) return bad("Device not found", 404);
  if (!device.enabled) return bad("This device is disabled", 409);
  if (body.source === "SIMULATED" && device.connection !== "SIMULATED") {
    return bad("Simulated readings are only accepted from simulated devices", 422, { code: "SOURCE_MISMATCH" });
  }
  if (body.source === "HARDWARE" && device.connection === "SIMULATED") {
    return bad("A simulated device cannot produce hardware readings", 422, { code: "SOURCE_MISMATCH" });
  }

  const weight = D(body.grossG);
  if (weight.lt(0)) return bad("Negative weight cannot be recorded. Zero or tare the scale first.", 422, { code: "NEGATIVE" });
  if (weight.gt(D(device.maxCapacityG.toString()))) return bad("Weight is above the scale capacity", 422, { code: "OVERLOAD" });

  try {
    const measurement = await prisma.weightMeasurement.create({
      data: {
        companyId,
        deviceId: device.id,
        stationId: body.stationId || device.stationId || null,
        source: body.source,
        status: "ACCEPTED",
        grossG: weight.toFixed(4),
        effectiveGrossG: weight.toFixed(4),
        unit: "g",
        stable: true,
        rawResponse: body.raw.slice(0, 512),
        readingNonce: body.nonce,
        measuredAt: new Date(body.measuredAt),
        operatorUserId: session.user.id,
        operatorName: session.user.name || null,
      },
    });
    return NextResponse.json({ measurement });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      // Same reading submitted twice: the nonce is unique, so it is stored once.
      return bad("This reading was already recorded", 409, { code: "DUPLICATE" });
    }
    throw err;
  }
}
