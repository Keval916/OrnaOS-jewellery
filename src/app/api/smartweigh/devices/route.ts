import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { parseScaleResponse, SCALE_PROTOCOL_PRESETS, type SupportedWeightUnit } from "@/lib/smartweigh/protocols";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const companyId = session.user.companyId;

  const [devices, stations, calibrations, auditLogs] = await Promise.all([
    prisma.hardwareDevice.findMany({
      where: { companyId },
      include: { station: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.weighingStation.findMany({
      where: { companyId },
      orderBy: { code: "asc" },
    }),
    prisma.calibrationRecord.findMany({
      where: { companyId },
      include: { device: { select: { name: true, model: true } } },
      orderBy: { calibratedAt: "desc" },
      take: 30,
    }),
    prisma.deviceAuditLog.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  return NextResponse.json({
    devices,
    stations,
    calibrations,
    auditLogs,
    presets: SCALE_PROTOCOL_PRESETS,
  });
}

const deviceActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_DEVICE"),
    name: z.string().min(2).max(120),
    deviceKind: z.enum(["WEIGHING_SCALE", "LABEL_PRINTER", "XRF_ANALYZER", "BARCODE_SCANNER"]).default("WEIGHING_SCALE"),
    manufacturer: z.string().min(1).max(120),
    model: z.string().min(1).max(120),
    connectionType: z.enum(["RS232_SERIAL", "USB_SERIAL", "USB_HID", "BLUETOOTH", "TCP_IP", "SIMULATED_DEV"]),
    portPath: z.string().max(120).optional(),
    baudRate: z.number().int().min(300).max(921600).default(9600),
    dataBits: z.number().int().min(5).max(8).default(8),
    stopBits: z.number().int().min(1).max(2).default(1),
    parity: z.enum(["none", "even", "odd"]).default("none"),
    flowControl: z.enum(["none", "hardware", "software"]).default("none"),
    defaultUnit: z.enum(["g", "mg", "ct", "tola", "oz"]).default("g"),
    resolutionG: z.number().positive().max(10).default(0.001),
    toleranceG: z.number().min(0).max(100).default(0.01),
    maxCapacityG: z.number().positive().max(1000000).default(600),
    stationId: z.string().optional(),
    isSimulated: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("TOGGLE_DEVICE"),
    deviceId: z.string().min(1),
    isEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal("CREATE_STATION"),
    code: z.string().min(2).max(32),
    name: z.string().min(2).max(100),
    moduleScope: z.enum(["SHOWROOM", "MANUFACTURING", "COMBINED"]).default("COMBINED"),
    branchName: z.string().min(1).max(100).default("Main Branch"),
    department: z.string().min(1).max(100).default("Counter 1"),
  }),
  z.object({
    action: z.literal("LOG_CALIBRATION"),
    deviceId: z.string().min(1),
    referenceWeightG: z.number().positive(),
    measuredWeightG: z.number().positive(),
    certificateNo: z.string().max(100).optional(),
    notes: z.string().max(400).optional(),
  }),
  z.object({
    action: z.literal("TEST_FRAME"),
    rawFrame: z.string().min(1).max(200),
    presetKey: z.string().optional(),
    defaultUnit: z.enum(["g", "mg", "ct", "tola", "oz"]).optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = deviceActionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const companyId = session.user.companyId;
  const actorName = session.user.name || session.user.email || "User";

  if (d.action === "TEST_FRAME") {
    const preset = SCALE_PROTOCOL_PRESETS.find((p) => p.key === d.presetKey);
    const result = parseScaleResponse(d.rawFrame, {
      regexPattern: preset?.regexPattern,
      stableToken: preset?.stableToken,
      unstableToken: preset?.unstableToken,
      overloadToken: preset?.overloadToken,
      defaultUnit: (d.defaultUnit ?? preset?.defaultUnit ?? "g") as SupportedWeightUnit,
    });
    return NextResponse.json(result);
  }

  // Mutations require Owner or Manager
  if (session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN" && session.user.role !== "MANAGER") {
    return NextResponse.json({ error: "Owner or Manager access is required to manage hardware devices." }, { status: 403 });
  }

  if (d.action === "CREATE_DEVICE") {
    const isSimulated = d.isSimulated ?? d.connectionType === "SIMULATED_DEV";
    const device = await prisma.hardwareDevice.create({
      data: {
        companyId,
        stationId: d.stationId || null,
        name: d.name,
        deviceKind: d.deviceKind,
        manufacturer: d.manufacturer,
        model: d.model,
        connectionType: d.connectionType,
        portPath: d.portPath || null,
        baudRate: d.baudRate,
        dataBits: d.dataBits,
        stopBits: d.stopBits,
        parity: d.parity,
        flowControl: d.flowControl,
        defaultUnit: d.defaultUnit,
        resolutionG: D(d.resolutionG).toFixed(4),
        toleranceG: D(d.toleranceG).toFixed(4),
        maxCapacityG: D(d.maxCapacityG).toFixed(4),
        isSimulated,
        lastStatus: isSimulated ? "SIMULATED_READY" : "DISCONNECTED",
      },
    });
    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        deviceId: device.id,
        action: "CREATE_DEVICE",
        summary: `Added ${device.deviceKind} "${device.name}" (${device.connectionType}${isSimulated ? " - SIMULATED DEV" : ""})`,
        actorName,
      },
    });
    return NextResponse.json({ device });
  }

  if (d.action === "TOGGLE_DEVICE") {
    const existing = await prisma.hardwareDevice.findFirst({ where: { id: d.deviceId, companyId } });
    if (!existing) return NextResponse.json({ error: "Device not found" }, { status: 404 });
    const device = await prisma.hardwareDevice.update({
      where: { id: existing.id },
      data: { isEnabled: d.isEnabled },
    });
    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        deviceId: device.id,
        action: d.isEnabled ? "ENABLE_DEVICE" : "DISABLE_DEVICE",
        summary: `${d.isEnabled ? "Enabled" : "Disabled"} device "${device.name}"`,
        actorName,
      },
    });
    return NextResponse.json({ device });
  }

  if (d.action === "CREATE_STATION") {
    const station = await prisma.weighingStation.create({
      data: {
        companyId,
        code: d.code.toUpperCase().trim(),
        name: d.name,
        moduleScope: d.moduleScope,
        branchName: d.branchName,
        department: d.department,
      },
    });
    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        action: "CREATE_STATION",
        summary: `Created weighing station ${station.code} (${station.name}, ${station.moduleScope})`,
        actorName,
      },
    });
    return NextResponse.json({ station });
  }

  if (d.action === "LOG_CALIBRATION") {
    const dev = await prisma.hardwareDevice.findFirst({ where: { id: d.deviceId, companyId } });
    if (!dev) return NextResponse.json({ error: "Device not found" }, { status: 404 });
    const refG = D(d.referenceWeightG);
    const measG = D(d.measuredWeightG);
    const devG = measG.minus(refG);
    const result = devG.abs().lte(D(dev.toleranceG)) ? "PASS" : "FAIL";
    const cal = await prisma.calibrationRecord.create({
      data: {
        companyId,
        deviceId: dev.id,
        referenceWeightG: refG.toFixed(4),
        measuredWeightG: measG.toFixed(4),
        deviationG: devG.toFixed(4),
        result,
        certificateNo: d.certificateNo || null,
        verifiedBy: actorName,
        notes: d.notes || null,
      },
    });
    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        deviceId: dev.id,
        action: "CALIBRATION_" + result,
        summary: `Calibration ${result}: ref ${refG.toFixed(3)}g, measured ${measG.toFixed(3)}g, dev ${devG.toFixed(4)}g`,
        actorName,
      },
    });
    return NextResponse.json({ calibration: cal });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
