import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent, toFineWeight } from "@/lib/decimal";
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

  const [karigars, ledger, allLedger] = await Promise.all([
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
    prisma.metalLedgerEntry.findMany({
      where: { companyId, accountScope: "KARIGAR", karigarId: { not: null } },
      select: { karigarId: true, direction: true, referenceType: true, fineWeightG: true },
    }),
  ]);

  // Exact ALL-time fine-gold summary per karigar (using Decimal.js, never capped to latest 100 rows)
  const summaryMap = new Map<
    string,
    { issued: ReturnType<typeof D>; returned: ReturnType<typeof D>; scrap: ReturnType<typeof D>; count: number }
  >();
  for (const row of allLedger) {
    if (!row.karigarId) continue;
    const prev = summaryMap.get(row.karigarId) ?? {
      issued: D(0),
      returned: D(0),
      scrap: D(0),
      count: 0,
    };
    const w = D(row.fineWeightG);
    if (row.direction === "IN") prev.issued = prev.issued.plus(w);
    else if (row.referenceType === "SCRAP") prev.scrap = prev.scrap.plus(w);
    else prev.returned = prev.returned.plus(w);
    prev.count += 1;
    summaryMap.set(row.karigarId, prev);
  }

  const enrichedKarigars = karigars.map((k) => {
    const s = summaryMap.get(k.id);
    const issued = s ? s.issued : D(0);
    const returned = s ? s.returned : D(0);
    const scrap = s ? s.scrap : D(0);
    const expected = issued.minus(returned).minus(scrap);
    const balance = D(k.goldBalanceFineG);
    const diff = balance.minus(expected);
    return {
      ...k,
      summary: {
        issuedFineG: issued.toFixed(4),
        returnedFineG: returned.toFixed(4),
        scrapFineG: scrap.toFixed(4),
        expectedPendingFineG: expected.toFixed(4),
        diffFineG: diff.toFixed(4),
        totalLedgerRows: s ? s.count : 0,
      },
    };
  });

  return NextResponse.json({ karigars: enrichedKarigars, ledger });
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
    action: z.literal("RECONCILE_KARIGAR_BALANCE"),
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

  if (d.action === "RECONCILE_KARIGAR_BALANCE") {
    if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
      return NextResponse.json({ error: "Only Owner, Manager, or Superadmin can sync cached ledger balance." }, { status: 403 });
    }
    const existing = await prisma.karigar.findFirst({
      where: { id: d.karigarId, companyId },
      select: { id: true, code: true, name: true, goldBalanceFineG: true },
    });
    if (!existing) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });

    const rows = await prisma.metalLedgerEntry.findMany({
      where: { companyId, accountScope: "KARIGAR", karigarId: existing.id },
      select: { direction: true, fineWeightG: true },
    });
    const exactBalance = rows.reduce(
      (acc, r) => (r.direction === "IN" ? acc.plus(D(r.fineWeightG)) : acc.minus(D(r.fineWeightG))),
      D(0)
    );
    const prevBalance = D(existing.goldBalanceFineG);

    await prisma.$transaction(async (tx) => {
      await tx.karigar.update({
        where: { id: existing.id },
        data: { goldBalanceFineG: exactBalance.toFixed(4) },
      });
      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: "RECONCILE_KARIGAR_BALANCE",
        entityType: "Karigar",
        entityId: existing.id,
        summary: `Synced ${existing.code} (${existing.name}) balance from ${prevBalance.toFixed(4)}g to authoritative ledger sum ${exactBalance.toFixed(4)}g`,
      });
    });

    return NextResponse.json({
      ok: true,
      previousBalanceFineG: prevBalance.toFixed(4),
      newBalanceFineG: exactBalance.toFixed(4),
    });
  }

  const karigar = await prisma.karigar.findFirst({
    where: { id: d.karigarId, companyId },
    select: { id: true, name: true, goldBalanceFineG: true },
  });
  if (!karigar) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });

  const purityPct = inferPurityPercent(d.purityLabel);

  // Strictly block receiving more gold than the karigar's current pending balance (no negative balance allowed)
  if (d.direction === "OUT") {
    const incomingFine = toFineWeight(d.grossWeightG, purityPct);
    const currentBalance = D(karigar.goldBalanceFineG);
    if (currentBalance.lte(0)) {
      return NextResponse.json(
        {
          error: `Cannot receive gold: ${karigar.name} has ${currentBalance.toFixed(4)} g pending balance (no gold due from this karigar).`,
        },
        { status: 400 }
      );
    }
    if (incomingFine.gt(currentBalance)) {
      const maxGross = D(purityPct).gt(0)
        ? currentBalance.mul(100).div(D(purityPct)).toFixed(3)
        : currentBalance.toFixed(3);
      return NextResponse.json(
        {
          error: `Cannot receive ${incomingFine.toFixed(4)} g fine (${D(d.grossWeightG).toFixed(3)} g @ ${d.purityLabel}): ${karigar.name} only has ${currentBalance.toFixed(4)} g fine pending. Maximum allowed is ${maxGross} g gross.`,
        },
        { status: 400 }
      );
    }
  }

  const entry = await prisma.$transaction(async (tx) => {
    if (d.direction === "OUT") {
      const fresh = await tx.karigar.findFirst({
        where: { id: d.karigarId, companyId },
        select: { goldBalanceFineG: true, name: true },
      });
      const incomingFine = toFineWeight(d.grossWeightG, purityPct);
      const currentBal = D(fresh?.goldBalanceFineG ?? 0);
      if (incomingFine.gt(currentBal)) {
        throw new Error(`INSUFFICIENT_KARIGAR_BALANCE:${currentBal.toFixed(4)}`);
      }
    }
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
  }).catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : "";
    if (msg.startsWith("INSUFFICIENT_KARIGAR_BALANCE:")) {
      return { error: `Cannot exceed pending balance (${msg.split(":")[1]} g fine remaining).` } as const;
    }
    throw err;
  });

  if ("error" in entry) {
    return NextResponse.json({ error: entry.error }, { status: 400 });
  }

  return NextResponse.json({ entry });
}
