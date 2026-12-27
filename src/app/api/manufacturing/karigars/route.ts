import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent } from "@/lib/decimal";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const karigarType = (searchParams.get("type") || "").trim();
  const companyId = session.user.companyId;

  // High-security isolation: KARIGAR role cannot see other karigars, KYC, ledger, or gold held
  if (session.user.role === "KARIGAR") {
    const userName = (session.user.name || "").trim();
    const own = userName
      ? await prisma.karigar.findMany({
          where: {
            companyId,
            isActive: true,
            name: { equals: userName, mode: "insensitive" },
          },
          select: {
            id: true,
            code: true,
            name: true,
            phone: true,
            karigarType: true,
            specialty: true,
            maxConcurrentJobs: true,
            jobCards: {
              where: { currentStage: { not: "COMPLETED" } },
              select: { id: true },
            },
          },
        })
      : [];
    const masked = own.map((k) => ({
      ...k,
      aadhaarNumber: null,
      panNumber: null,
      address: null,
      city: null,
      state: null,
      pincode: null,
      emergencyContact: null,
      bankAccount: null,
      notes: null,
      wastageAllowancePct: "0",
      goldBalanceFineG: "0",
    }));
    return NextResponse.json({ karigars: masked, ledger: [], restricted: true });
  }

  const [karigars, ledger] = await Promise.all([
    prisma.karigar.findMany({
      where: {
        companyId,
        isActive: true,
        ...(karigarType && karigarType !== "ALL" ? { karigarType } : {}),
      },
      include: { jobCards: { where: { currentStage: { not: "COMPLETED" } } } },
      orderBy: { name: "asc" },
    }),
    prisma.metalLedgerEntry.findMany({
      where: { companyId, accountScope: "KARIGAR" },
      include: { karigar: { select: { name: true, code: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return NextResponse.json({ karigars, ledger });
}

const karigarFields = {
  name: z.string().min(2),
  phone: z.string().min(6),
  karigarType: z.string().min(2).default("Making"),
  specialty: z.string().min(2).default("General Gold Craft"),
  aadhaarNumber: z.string().optional().nullable(),
  panNumber: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  pincode: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  bankAccount: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  wastageAllowancePct: z.number().min(0).max(15).default(1.5),
  maxConcurrentJobs: z.number().int().min(1).max(30).default(5),
};

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_KARIGAR"),
    ...karigarFields,
  }),
  z.object({
    action: z.literal("UPDATE_KARIGAR"),
    karigarId: z.string(),
    ...karigarFields,
  }),
  z.object({
    action: z.literal("DELETE_KARIGAR"),
    karigarId: z.string(),
  }),
  z.object({
    action: z.literal("METAL_LEDGER_TX"),
    karigarId: z.string(),
    direction: z.enum(["IN", "OUT"]),
    purityLabel: z.string().min(2),
    grossWeightG: z.number().positive(),
    referenceType: z.enum(["JOB_ISSUE", "JOB_RETURN", "SCRAP", "ADJUSTMENT"]),
    description: z.string().min(2),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  if (!["SUPERADMIN", "OWNER", "MANAGER", "SUPERVISOR"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Only Superadmin, Owner, Manager, or Supervisor can add, edit, delete karigars or post gold entries." },
      { status: 403 }
    );
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "CREATE_KARIGAR") {
    const count = await prisma.karigar.count({ where: { companyId } });
    const code = `KAR-${String(count + 1).padStart(3, "0")}`;
    const karigar = await prisma.karigar.create({
      data: {
        companyId,
        code,
        name: d.name.trim(),
        phone: d.phone.trim(),
        karigarType: d.karigarType.trim(),
        specialty: d.specialty.trim(),
        aadhaarNumber: d.aadhaarNumber?.trim() || null,
        panNumber: d.panNumber?.trim().toUpperCase() || null,
        address: d.address?.trim() || null,
        city: d.city?.trim() || null,
        state: d.state?.trim() || null,
        pincode: d.pincode?.trim() || null,
        emergencyContact: d.emergencyContact?.trim() || null,
        bankAccount: d.bankAccount?.trim() || null,
        notes: d.notes?.trim() || null,
        wastageAllowancePct: D(d.wastageAllowancePct).toFixed(4),
        maxConcurrentJobs: d.maxConcurrentJobs,
      },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "CREATE_KARIGAR",
      entityType: "Karigar",
      entityId: karigar.id,
      summary: `Created Karigar ${karigar.code} (${karigar.name} • ${karigar.karigarType})`,
    });
    return NextResponse.json({ karigar });
  }

  if (d.action === "UPDATE_KARIGAR") {
    const existing = await prisma.karigar.findFirst({ where: { id: d.karigarId, companyId } });
    if (!existing) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });

    const karigar = await prisma.karigar.update({
      where: { id: d.karigarId },
      data: {
        name: d.name.trim(),
        phone: d.phone.trim(),
        karigarType: d.karigarType.trim(),
        specialty: d.specialty.trim(),
        aadhaarNumber: d.aadhaarNumber?.trim() || null,
        panNumber: d.panNumber?.trim().toUpperCase() || null,
        address: d.address?.trim() || null,
        city: d.city?.trim() || null,
        state: d.state?.trim() || null,
        pincode: d.pincode?.trim() || null,
        emergencyContact: d.emergencyContact?.trim() || null,
        bankAccount: d.bankAccount?.trim() || null,
        notes: d.notes?.trim() || null,
        wastageAllowancePct: D(d.wastageAllowancePct).toFixed(4),
        maxConcurrentJobs: d.maxConcurrentJobs,
      },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "UPDATE_KARIGAR",
      entityType: "Karigar",
      entityId: karigar.id,
      summary: `Updated Karigar ${karigar.code} (${karigar.name} • ${karigar.karigarType})`,
    });
    return NextResponse.json({ karigar });
  }

  if (d.action === "DELETE_KARIGAR") {
    const existing = await prisma.karigar.findFirst({
      where: { id: d.karigarId, companyId },
      include: {
        jobCards: { where: { currentStage: { not: "COMPLETED" } } },
        metalLedger: { take: 1 },
      },
    });
    if (!existing) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });

    if (existing.jobCards.length > 0) {
      return NextResponse.json(
        { error: `Cannot delete ${existing.name}: has ${existing.jobCards.length} active job card(s). Complete or reassign them first.` },
        { status: 400 }
      );
    }
    if (Math.abs(Number(existing.goldBalanceFineG)) > 0.001) {
      return NextResponse.json(
        { error: `Cannot delete ${existing.name}: holds ${Number(existing.goldBalanceFineG).toFixed(3)}g fine gold. Settle metal ledger first.` },
        { status: 400 }
      );
    }

    if (existing.metalLedger.length > 0) {
      await prisma.karigar.update({
        where: { id: existing.id },
        data: { isActive: false },
      });
    } else {
      await prisma.karigar.delete({ where: { id: existing.id } });
    }

    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "DELETE_KARIGAR",
      entityType: "Karigar",
      entityId: existing.id,
      summary: `Removed Karigar ${existing.code} (${existing.name})`,
    });
    return NextResponse.json({ ok: true });
  }

  const karigar = await prisma.karigar.findFirst({ where: { id: d.karigarId, companyId }, select: { id: true } });
  if (!karigar) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });

  const purityPct = inferPurityPercent(d.purityLabel);
  const entry = await prisma.$transaction(async (tx) => {
    const created = await appendMetalLedger(tx, {
      companyId,
      accountScope: "KARIGAR",
      karigarId: d.karigarId,
      metalType: "GOLD",
      direction: d.direction,
      purityLabel: d.purityLabel,
      purityPct,
      grossWeightG: d.grossWeightG,
      referenceType: d.referenceType,
      referenceId: `MANUAL-${Date.now()}`,
      description: d.description,
      createdBy: session.user.name || "Staff",
    });

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "KARIGAR_METAL_LEDGER",
      entityType: "MetalLedgerEntry",
      entityId: created.id,
      summary: `${d.direction} ${d.grossWeightG}g (${d.purityLabel}) for Karigar ${d.karigarId}`,
    });

    return created;
  });

  return NextResponse.json({ entry });
}
