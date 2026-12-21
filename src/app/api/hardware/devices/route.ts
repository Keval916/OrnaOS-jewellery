import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { writeAuditLog } from "@/lib/ledger";
import { D } from "@/lib/decimal";
import { listBuiltInProfiles } from "@/lib/hardware/protocol-presets";

const deviceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.enum(["SCALE", "LABEL_PRINTER", "PURITY_TESTER"]).default("SCALE"),
  manufacturer: z.string().trim().max(80).default("Generic"),
  model: z.string().trim().max(80).default("Custom"),
  connection: z.enum(["SERIAL", "TCP", "SIMULATED"]).default("SERIAL"),
  protocolKey: z.string().max(80).nullable().optional(),
  customProfileId: z.string().nullable().optional(),
  serialPort: z.string().max(20).nullable().optional(),
  baudRate: z.number().int().default(9600),
  dataBits: z.number().int().default(8),
  stopBits: z.number().int().default(1),
  parity: z.enum(["none", "even", "odd"]).default("none"),
  flowControl: z.enum(["none", "hardware", "software"]).default("none"),
  tcpHost: z.string().max(253).nullable().optional(),
  tcpPort: z.number().int().min(1).max(65535).nullable().optional(),
  unit: z.enum(["g", "kg", "ct"]).default("g"),
  resolutionG: z.number().positive().default(0.001),
  maxCapacityG: z.number().positive().default(1000),
  stabilityReadings: z.number().int().min(2).max(50).default(5),
  stabilityWindowMs: z.number().int().min(200).max(10000).default(1500),
  stabilityTolG: z.number().min(0).max(10).default(0.01),
  toleranceG: z.number().min(0).max(10).default(0.02),
  printLanguage: z.enum(["ZPL", "TSPL"]).default("ZPL"),
  labelWidthMm: z.number().int().min(20).max(120).default(50),
  labelHeightMm: z.number().int().min(10).max(120).default(25),
  autoReconnect: z.boolean().default(true),
  stationId: z.string().nullable().optional(),
});

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CREATE_DEVICE"), device: deviceSchema }),
  z.object({ action: z.literal("UPDATE_DEVICE"), id: z.string(), device: deviceSchema.partial() }),
  z.object({ action: z.literal("SET_ENABLED"), id: z.string(), enabled: z.boolean() }),
  z.object({ action: z.literal("DELETE_DEVICE"), id: z.string() }),
  z.object({ action: z.literal("CREATE_STATION"), name: z.string().trim().min(2).max(80), branch: z.string().max(80).optional(), department: z.string().max(80).optional() }),
]);

function validateConnection(d: z.infer<typeof deviceSchema>): string | null {
  if (d.connection === "SERIAL") {
    if (!d.serialPort || !/^(COM\d{1,3}|\/dev\/(tty|cu)[A-Za-z0-9._-]{1,40})$/.test(d.serialPort)) return "Serial port must look like COM3 or /dev/ttyUSB0";
    if (![1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].includes(d.baudRate)) return "Unsupported baud rate";
  }
  if (d.connection === "TCP") {
    if (!d.tcpHost || !/^[A-Za-z0-9.-]{1,253}$/.test(d.tcpHost)) return "Enter a valid host name or IP address";
    if (!d.tcpPort) return "Enter the TCP port";
  }
  if (d.protocolKey && !listBuiltInProfiles().some((p) => p.key === d.protocolKey)) return "Unknown protocol profile";
  return null;
}

export async function GET() {
  const guard = await hardwareGuard("hardware.devices.view", "hardware.scale.view");
  if (!guard.ok) return guard.response;
  const companyId = guard.session.user.companyId;
  const [devices, stations, profiles] = await Promise.all([
    prisma.hardwareDevice.findMany({
      where: { companyId },
      orderBy: { name: "asc" },
      include: {
        station: { select: { id: true, name: true, branch: true, department: true } },
        calibrations: { orderBy: { performedAt: "desc" }, take: 5 },
      },
    }),
    prisma.weighingStation.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.deviceProtocolProfile.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
  ]);
  // Operators with view-only rights do not see device setup details.
  const canManage = guard.session.permissions.isSuperAdmin || guard.session.permissions.keys.has("hardware.devices.manage");
  return NextResponse.json({
    canManage,
    devices: devices.map((d) => ({
      ...d,
      resolutionG: d.resolutionG.toString(),
      maxCapacityG: d.maxCapacityG.toString(),
      stabilityTolG: d.stabilityTolG.toString(),
      toleranceG: d.toleranceG.toString(),
    })),
    stations,
    profiles,
    builtInProfiles: listBuiltInProfiles(),
  });
}

export async function POST(req: Request) {
  const guard = await hardwareGuard("hardware.devices.manage");
  if (!guard.ok) return guard.response;
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid request", 400, { details: parsed.error.flatten() });
  const { session } = guard;
  const companyId = session.user.companyId;
  const actor = session.user.name || "Owner";
  const a = parsed.data;

  if (a.action === "CREATE_STATION") {
    const station = await prisma.weighingStation.create({
      data: { companyId, name: a.name, branch: a.branch || null, department: a.department || null },
    });
    return NextResponse.json({ station });
  }

  if (a.action === "CREATE_DEVICE" || a.action === "UPDATE_DEVICE") {
    const input = a.action === "CREATE_DEVICE" ? a.device : a.device;
    if (a.action === "CREATE_DEVICE") {
      const err = validateConnection(input as z.infer<typeof deviceSchema>);
      if (err) return bad(err);
    }
    const data = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.manufacturer !== undefined ? { manufacturer: input.manufacturer } : {}),
      ...(input.model !== undefined ? { model: input.model } : {}),
      ...(input.connection !== undefined ? { connection: input.connection } : {}),
      ...(input.protocolKey !== undefined ? { protocolKey: input.protocolKey || null } : {}),
      ...(input.customProfileId !== undefined ? { customProfileId: input.customProfileId || null } : {}),
      ...(input.serialPort !== undefined ? { serialPort: input.serialPort || null } : {}),
      ...(input.baudRate !== undefined ? { baudRate: input.baudRate } : {}),
      ...(input.dataBits !== undefined ? { dataBits: input.dataBits } : {}),
      ...(input.stopBits !== undefined ? { stopBits: input.stopBits } : {}),
      ...(input.parity !== undefined ? { parity: input.parity } : {}),
      ...(input.flowControl !== undefined ? { flowControl: input.flowControl } : {}),
      ...(input.tcpHost !== undefined ? { tcpHost: input.tcpHost || null } : {}),
      ...(input.tcpPort !== undefined ? { tcpPort: input.tcpPort || null } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.resolutionG !== undefined ? { resolutionG: D(input.resolutionG).toFixed(4) } : {}),
      ...(input.maxCapacityG !== undefined ? { maxCapacityG: D(input.maxCapacityG).toFixed(4) } : {}),
      ...(input.stabilityReadings !== undefined ? { stabilityReadings: input.stabilityReadings } : {}),
      ...(input.stabilityWindowMs !== undefined ? { stabilityWindowMs: input.stabilityWindowMs } : {}),
      ...(input.stabilityTolG !== undefined ? { stabilityTolG: D(input.stabilityTolG).toFixed(4) } : {}),
      ...(input.toleranceG !== undefined ? { toleranceG: D(input.toleranceG).toFixed(4) } : {}),
      ...(input.printLanguage !== undefined ? { printLanguage: input.printLanguage } : {}),
      ...(input.labelWidthMm !== undefined ? { labelWidthMm: input.labelWidthMm } : {}),
      ...(input.labelHeightMm !== undefined ? { labelHeightMm: input.labelHeightMm } : {}),
      ...(input.autoReconnect !== undefined ? { autoReconnect: input.autoReconnect } : {}),
      ...(input.stationId !== undefined ? { stationId: input.stationId || null } : {}),
    };
    if (a.action === "CREATE_DEVICE") {
      const device = await prisma.hardwareDevice.create({ data: { companyId, ...data, name: input.name, connection: input.connection } as never });
      await logDeviceEvent(companyId, "DEVICE_CREATED", { name: device.name, connection: device.connection }, device.id, session.user.id);
      await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "CREATE_DEVICE", entityType: "HardwareDevice", entityId: device.id, summary: `${actor} added device ${device.name}` });
      return NextResponse.json({ device });
    }
    const existing = await prisma.hardwareDevice.findFirst({ where: { id: a.id, companyId } });
    if (!existing) return bad("Device not found", 404);
    const merged = { ...existing, ...input } as z.infer<typeof deviceSchema>;
    const err = validateConnection(merged);
    if (err) return bad(err);
    const device = await prisma.hardwareDevice.update({ where: { id: existing.id }, data: data as never });
    await logDeviceEvent(companyId, "DEVICE_UPDATED", { name: device.name, fields: Object.keys(input) }, device.id, session.user.id);
    await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "UPDATE_DEVICE", entityType: "HardwareDevice", entityId: device.id, summary: `${actor} changed device ${device.name}` });
    return NextResponse.json({ device });
  }

  if (a.action === "SET_ENABLED") {
    const existing = await prisma.hardwareDevice.findFirst({ where: { id: a.id, companyId } });
    if (!existing) return bad("Device not found", 404);
    const device = await prisma.hardwareDevice.update({ where: { id: existing.id }, data: { enabled: a.enabled } });
    await logDeviceEvent(companyId, a.enabled ? "DEVICE_ENABLED" : "DEVICE_DISABLED", { name: device.name }, device.id, session.user.id);
    return NextResponse.json({ device });
  }

  if (a.action === "DELETE_DEVICE") {
    const existing = await prisma.hardwareDevice.findFirst({ where: { id: a.id, companyId }, include: { _count: { select: { measurements: true } } } });
    if (!existing) return bad("Device not found", 404);
    if (existing._count.measurements > 0) {
      // Keep the measurement history: disable instead of deleting a device that produced weights.
      return bad("This device has weighing history. Disable it instead, so the history is kept.", 409);
    }
    await prisma.hardwareDevice.delete({ where: { id: existing.id } });
    await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "DELETE_DEVICE", entityType: "HardwareDevice", entityId: existing.id, summary: `${actor} deleted device ${existing.name}` });
    return NextResponse.json({ ok: true });
  }

  return bad("Unsupported action");
}


