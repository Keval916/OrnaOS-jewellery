import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const results = await prisma.purityTestResult.findMany({
    where: { companyId: session.user.companyId },
    orderBy: { testedAt: "desc" },
    take: 40,
  });

  return NextResponse.json({ results });
}

const createPuritySchema = z.object({
  deviceId: z.string().optional(),
  referenceType: z.string().max(60).optional(),
  referenceId: z.string().max(120).optional(),
  testMethod: z.enum(["XRF_SURFACE", "FIRE_ASSAY", "TOUCHSTONE", "HALLMARK_LAB"]).default("XRF_SURFACE"),
  instrumentId: z.string().min(1).max(100),
  measuredPurityPct: z.number().min(0).max(100),
  reportedKarat: z.string().max(30).optional(),
  rawReading: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createPuritySchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const companyId = session.user.companyId;
  const result = await prisma.purityTestResult.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      referenceType: d.referenceType || null,
      referenceId: d.referenceId || null,
      testMethod: d.testMethod,
      instrumentId: d.instrumentId,
      measuredPurityPct: d.measuredPurityPct.toFixed(4),
      reportedKarat: d.reportedKarat || null,
      rawReading: d.rawReading || null,
      operatorName: session.user.name || session.user.email || "Operator",
      isVerified: false,
    },
  });

  await prisma.deviceAuditLog.create({
    data: {
      companyId,
      deviceId: d.deviceId || null,
      action: "PURITY_TEST_LOGGED",
      summary: `Logged ${d.testMethod} reading (${d.measuredPurityPct.toFixed(2)}%) from ${d.instrumentId} — pending authorized verification`,
      actorName: session.user.name || "Operator",
    },
  });

  return NextResponse.json({ result });
}
