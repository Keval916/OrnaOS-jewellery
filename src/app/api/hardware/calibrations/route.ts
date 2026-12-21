import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { D } from "@/lib/decimal";

const schema = z.object({
  deviceId: z.string().min(1),
  testWeightG: z.string().regex(/^\d{1,8}(\.\d{1,4})?$/),
  readingG: z.string().regex(/^-?\d{1,8}(\.\d{1,4})?$/),
  certificateRef: z.string().max(80).optional(),
  notes: z.string().max(300).optional(),
});

export async function GET(req: Request) {
  const guard = await hardwareGuard("hardware.devices.view");
  if (!guard.ok) return guard.response;
  const deviceId = new URL(req.url).searchParams.get("deviceId");
  const rows = await prisma.calibrationRecord.findMany({
    where: { companyId: guard.session.user.companyId, ...(deviceId ? { deviceId } : {}) },
    orderBy: { performedAt: "desc" },
    take: 100,
  });
  return NextResponse.json({ calibrations: rows });
}

/** Records a check of the scale against a known test weight. PASS only when within the device tolerance. */
export async function POST(req: Request) {
  const guard = await hardwareGuard("hardware.devices.calibrate");
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid calibration", 400, { details: parsed.error.flatten() });

  const device = await prisma.hardwareDevice.findFirst({ where: { id: parsed.data.deviceId, companyId } });
  if (!device) return bad("Device not found", 404);

  const error = D(parsed.data.readingG).minus(D(parsed.data.testWeightG));
  const pass = error.abs().lte(D(device.toleranceG.toString()));
  const record = await prisma.calibrationRecord.create({
    data: {
      companyId,
      deviceId: device.id,
      performedBy: session.user.name || session.user.id,
      testWeightG: D(parsed.data.testWeightG).toFixed(4),
      readingG: D(parsed.data.readingG).toFixed(4),
      errorG: error.toFixed(4),
      result: pass ? "PASS" : "FAIL",
      certificateRef: parsed.data.certificateRef || null,
      notes: parsed.data.notes || null,
    },
  });
  await logDeviceEvent(companyId, "CALIBRATION", { result: pass ? "PASS" : "FAIL", errorG: error.toFixed(4), testWeightG: parsed.data.testWeightG }, device.id, session.user.id);
  return NextResponse.json({ calibration: record, pass });
}
