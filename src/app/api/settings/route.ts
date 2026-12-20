import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { runDatabaseBackup } from "@/lib/worker/engine";
import bcrypt from "bcryptjs";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "Forbidden: Owner access required" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const [company, users, stages, backups] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId } }),
    prisma.user.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        preferredLanguage: true,
        canUseShowroom: true,
        canUseManufacturing: true,
        canApproveSensitive: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.productionStageConfig.findMany({
      where: { companyId },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.backupRecord.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  return NextResponse.json({
    company,
    users,
    stages,
    backups: backups.map((b) => ({ ...b, sizeBytes: b.sizeBytes.toString() })),
  });
}

const updateCompanySchema = z.object({
  action: z.enum(["UPDATE_COMPANY", "CREATE_USER", "RUN_BACKUP", "UPDATE_STAGES"]),
  name: z.string().optional(),
  tagline: z.string().optional(),
  gstNumber: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  enableShowroom: z.boolean().optional(),
  enableManufacturing: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  varianceTolerancePct: z.number().optional(),
  defaultGstPct: z.number().optional(),
  user: z
    .object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
      role: z.enum(["OWNER", "MANAGER", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]),
      canUseShowroom: z.boolean(),
      canUseManufacturing: z.boolean(),
    })
    .optional(),
  stages: z
    .array(
      z.object({
        stageKey: z.string(),
        stageName: z.string(),
        sortOrder: z.number(),
        isActive: z.boolean(),
      })
    )
    .optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "OWNER") {
    return NextResponse.json({ error: "Forbidden: Owner access required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = updateCompanySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "UPDATE_COMPANY") {
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.tagline !== undefined ? { tagline: d.tagline } : {}),
        ...(d.gstNumber !== undefined ? { gstNumber: d.gstNumber } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(d.enableShowroom !== undefined ? { enableShowroom: d.enableShowroom } : {}),
        ...(d.enableManufacturing !== undefined ? { enableManufacturing: d.enableManufacturing } : {}),
        ...(d.aiEnabled !== undefined ? { aiEnabled: d.aiEnabled } : {}),
        ...(d.varianceTolerancePct !== undefined ? { varianceTolerancePct: d.varianceTolerancePct.toFixed(4) } : {}),
        ...(d.defaultGstPct !== undefined ? { defaultGstPct: d.defaultGstPct.toFixed(4) } : {}),
      },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "UPDATE_COMPANY_SETTINGS",
      entityType: "Company",
      entityId: companyId,
      summary: `Updated company branding/module settings`,
    });
    return NextResponse.json({ company: updated });
  }

  if (d.action === "CREATE_USER" && d.user) {
    if (session.user.licenseMaxUsers !== null && session.user.licenseMaxUsers !== undefined) {
      const currentUsers = await prisma.user.count({ where: { companyId } });
      if (currentUsers >= session.user.licenseMaxUsers) {
        return NextResponse.json({ error: "The installed license user limit has been reached" }, { status: 403 });
      }
    }
    const passwordHash = await bcrypt.hash(d.user.password, 10);
    const created = await prisma.user.create({
      data: {
        companyId,
        name: d.user.name,
        email: d.user.email.toLowerCase(),
        passwordHash,
        role: d.user.role,
        canUseShowroom: d.user.canUseShowroom,
        canUseManufacturing: d.user.canUseManufacturing,
        canApproveSensitive: d.user.role === "OWNER" || d.user.role === "MANAGER",
      },
      select: { id: true, name: true, email: true, role: true },
    });
    return NextResponse.json({ user: created });
  }

  if (d.action === "UPDATE_STAGES" && d.stages) {
    for (const st of d.stages) {
      await prisma.productionStageConfig.upsert({
        where: { companyId_stageKey: { companyId, stageKey: st.stageKey } },
        update: { stageName: st.stageName, sortOrder: st.sortOrder, isActive: st.isActive },
        create: { companyId, ...st },
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (d.action === "RUN_BACKUP") {
    const record = await runDatabaseBackup(companyId, session.user.name || "Owner");
    return NextResponse.json({ backup: { ...record, sizeBytes: record.sizeBytes.toString() } });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
