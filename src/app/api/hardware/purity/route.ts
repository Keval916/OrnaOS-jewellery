import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { D } from "@/lib/decimal";

const recordSchema = z.object({
  action: z.literal("RECORD"),
  instrument: z.string().trim().min(2).max(80),
  instrumentId: z.string().trim().min(1).max(80),
  method: z.string().trim().min(2).max(120),
  operator: z.string().trim().min(2).max(80),
  purityPct: z.number().min(0).max(100),
  surfaceOnly: z.boolean().default(true),
  limitations: z.string().trim().min(10).max(400),
  productId: z.string().nullable().optional(),
});
const verifySchema = z.object({ action: z.literal("VERIFY"), id: z.string().min(1) });

export async function GET() {
  const guard = await hardwareGuard("hardware.purity.record", "hardware.purity.verify");
  if (!guard.ok) return guard.response;
  const rows = await prisma.purityTestResult.findMany({
    where: { companyId: guard.session.user.companyId },
    orderBy: { measuredAt: "desc" },
    take: 100,
  });
  return NextResponse.json({ results: rows.map((r) => ({ ...r, purityPct: r.purityPct.toString() })) });
}

/**
 * Purity results. Surface-only readings (XRF and similar) are never trusted for a tag by themselves.
 * A tag needs a result that an authorized person has verified.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const isVerify = body && body.action === "VERIFY";
  const guard = await hardwareGuard(isVerify ? "hardware.purity.verify" : "hardware.purity.record");
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;

  if (isVerify) {
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) return bad("Invalid request");
    const row = await prisma.purityTestResult.findFirst({ where: { id: parsed.data.id, companyId } });
    if (!row) return bad("Purity test not found", 404);
    const verified = await prisma.purityTestResult.update({
      where: { id: row.id },
      data: { verifiedBy: session.user.name || session.user.id, verifiedAt: new Date() },
    });
    await logDeviceEvent(companyId, "PURITY_VERIFIED", { purityPct: row.purityPct.toString(), instrument: row.instrument }, null, session.user.id);
    return NextResponse.json({ result: { ...verified, purityPct: verified.purityPct.toString() } });
  }

  const parsed = recordSchema.safeParse(body);
  if (!parsed.success) return bad("Invalid purity result", 400, { details: parsed.error.flatten() });
  const d = parsed.data;
  const row = await prisma.purityTestResult.create({
    data: {
      companyId,
      productId: d.productId || null,
      instrument: d.instrument,
      instrumentId: d.instrumentId,
      method: d.method,
      operator: d.operator,
      measuredAt: new Date(),
      purityPct: D(d.purityPct).toFixed(4),
      surfaceOnly: d.surfaceOnly,
      limitations: d.limitations,
    },
  });
  await logDeviceEvent(companyId, "PURITY_RECORDED", { instrument: d.instrument, instrumentId: d.instrumentId, surfaceOnly: d.surfaceOnly }, null, session.user.id);
  return NextResponse.json({ result: { ...row, purityPct: row.purityPct.toString() } });
}
