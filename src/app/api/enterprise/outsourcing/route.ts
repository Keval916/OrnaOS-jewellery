import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

const createSchema = z.object({
  vendorName: z.string().min(1),
  vendorPhone: z.string().optional(),
  processType: z.enum(["PLATING", "SETTING", "CAD", "POLISHING", "ENGRAVING", "HALLMARK_PREP"]),
  itemDescription: z.string().min(2),
  purityLabel: z.string().default("22K (916)"),
  weightSentG: z.number().nonnegative(),
  ratePerG: z.number().nonnegative().default(0),
  flatChargeINR: z.number().nonnegative().default(0),
  dueDays: z.number().int().min(1).max(180).default(5),
  notes: z.string().optional(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  weightReceivedG: z.number().nonnegative().optional(),
  status: z.enum(["SENT", "PARTIAL", "RECEIVED", "SETTLED"]).optional(),
  notes: z.string().optional(),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  const jobs = await prisma.vendorOutsourceJob.findMany({
    where: { companyId: session.user.companyId },
    orderBy: { createdAt: "desc" },
  });
  const totalOutG = jobs
    .filter((j) => j.status === "SENT" || j.status === "PARTIAL")
    .reduce((acc, j) => acc.plus(D(j.weightSentG).minus(D(j.weightReceivedG))), D(0));
  const totalPayable = jobs
    .filter((j) => j.status !== "SETTLED")
    .reduce((acc, j) => acc.plus(D(j.totalChargeINR)), D(0));

  return NextResponse.json({
    jobs,
    summary: {
      openCount: jobs.filter((j) => j.status === "SENT" || j.status === "PARTIAL").length,
      weightWithVendorsG: totalOutG.toFixed(4),
      unsettledPayableINR: totalPayable.toFixed(2),
    },
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const count = await prisma.vendorOutsourceJob.count({ where: { companyId: session.user.companyId } });
  const challanNo = `OUT-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + d.dueDays);

  const totalCharge = D(d.weightSentG).mul(D(d.ratePerG)).plus(D(d.flatChargeINR));

  const job = await prisma.vendorOutsourceJob.create({
    data: {
      companyId: session.user.companyId,
      challanNo,
      vendorName: d.vendorName,
      vendorPhone: d.vendorPhone || null,
      processType: d.processType,
      itemDescription: d.itemDescription,
      purityLabel: d.purityLabel,
      weightSentG: D(d.weightSentG).toFixed(4),
      ratePerG: D(d.ratePerG).toFixed(2),
      flatChargeINR: D(d.flatChargeINR).toFixed(2),
      totalChargeINR: totalCharge.toFixed(2),
      status: "SENT",
      dueAt,
      notes: d.notes || null,
      createdBy: session.user.name || session.user.email || "Staff",
    },
  });
  return NextResponse.json({ job });
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const existing = await prisma.vendorOutsourceJob.findFirst({
    where: { id: parsed.data.id, companyId: session.user.companyId },
  });
  if (!existing) return NextResponse.json({ error: "Outsource job not found" }, { status: 404 });

  const receivedG =
    parsed.data.weightReceivedG !== undefined
      ? D(parsed.data.weightReceivedG)
      : D(existing.weightReceivedG);
  const processLossG = D(existing.weightSentG).minus(receivedG);
  const nextStatus = parsed.data.status || existing.status;

  const job = await prisma.vendorOutsourceJob.update({
    where: { id: existing.id },
    data: {
      weightReceivedG: receivedG.toFixed(4),
      processLossG: processLossG.toFixed(4),
      status: nextStatus,
      receivedAt: nextStatus === "RECEIVED" || nextStatus === "SETTLED" ? new Date() : existing.receivedAt,
      notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
    },
  });
  return NextResponse.json({ job });
}
