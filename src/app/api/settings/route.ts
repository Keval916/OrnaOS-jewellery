import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { runDatabaseBackup } from "@/lib/worker/engine";
import { sanitizeAppTabSelection, type AppTabAccess } from "@/lib/permissions/tabs";
import bcrypt from "bcryptjs";

function sanitizeAllowedTabs(hrefs: string[], access: AppTabAccess): string[] {
  return sanitizeAppTabSelection(hrefs, access);
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OWNER", "SUPERADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Owner access required" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const [company, users, stages, backups, auditLogs] = await Promise.all([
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
        canUseCadDesign: true,
        allowedTabs: true,
        canApproveSensitive: true,
        isActive: true,
        createdAt: true,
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
    prisma.auditLog.findMany({
      where: { companyId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return NextResponse.json({
    actor: {
      id: session.user.id,
      role: session.user.role,
      canUseShowroom: session.user.role === "SUPERADMIN" ? true : session.user.canUseShowroom,
      canUseManufacturing: session.user.role === "SUPERADMIN" ? true : session.user.canUseManufacturing,
      canUseCadDesign: session.user.role === "SUPERADMIN" ? true : Boolean(session.user.canUseCadDesign),
    },
    company,
    users,
    stages,
    backups: backups.map((b) => ({ ...b, sizeBytes: b.sizeBytes.toString() })),
    auditLogs,
  });
}

const updateCompanySchema = z.object({
  action: z.enum([
    "UPDATE_COMPANY",
    "CREATE_USER",
    "UPDATE_USER",
    "DELETE_USER",
    "RESET_PASSWORD",
    "RUN_BACKUP",
    "UPDATE_STAGES",
  ]),
  name: z.string().optional(),
  tagline: z.string().optional(),
  gstNumber: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  logoPath: z.string().nullable().optional(),
  pdfTemplate: z.enum(["ROYAL_GOLD", "MODERN_INDIGO", "CLASSIC_MINIMAL", "BOUTIQUE_LUXE"]).optional(),
  pdfConfig: z.record(z.string(), z.unknown()).nullable().optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  enableShowroom: z.boolean().optional(),
  enableManufacturing: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  varianceTolerancePct: z.number().optional(),
  defaultGstPct: z.number().optional(),
  maxDiscountWithoutApproval: z.number().min(0).optional(),
  maxReturnWithoutApproval: z.number().min(0).optional(),
  rateLockAlertDaysBefore: z.number().int().min(1).max(60).optional(),
  userId: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
  user: z
    .object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(8).max(128),
      role: z.enum(["OWNER", "MANAGER", "SUPERVISOR", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]),
      canUseShowroom: z.boolean(),
      canUseManufacturing: z.boolean(),
      canUseCadDesign: z.boolean().optional(),
      allowedTabs: z.array(z.string()).optional(),
      canApproveSensitive: z.boolean().optional(),
    })
    .optional(),
  userPatch: z
    .object({
      name: z.string().min(2).optional(),
      role: z.enum(["OWNER", "MANAGER", "SUPERVISOR", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]).optional(),
      canUseShowroom: z.boolean().optional(),
      canUseManufacturing: z.boolean().optional(),
      canUseCadDesign: z.boolean().optional(),
      allowedTabs: z.array(z.string()).optional(),
      canApproveSensitive: z.boolean().optional(),
      isActive: z.boolean().optional(),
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
  if (!["OWNER", "SUPERADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Owner access required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = updateCompanySchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`)
      .join("; ");
    return NextResponse.json({ error: message || "Settings request is invalid." }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "UPDATE_COMPANY") {
    const isSuper = session.user.role === "SUPERADMIN";
    const isOwner = session.user.role === "OWNER";
    if (!isSuper && (
      d.enableShowroom !== undefined ||
      d.enableManufacturing !== undefined ||
      d.aiEnabled !== undefined
    )) {
      return NextResponse.json(
        { error: "Only Platform Superadmin can change company module access." },
        { status: 403 },
      );
    }
    const touchesPdfBranding =
      d.logoPath !== undefined ||
      d.pdfTemplate !== undefined ||
      d.pdfConfig !== undefined ||
      d.primaryColor !== undefined ||
      d.accentColor !== undefined;
    if (touchesPdfBranding && !isOwner) {
      return NextResponse.json(
        { error: "Forbidden: Only the Company Owner can edit PDF Invoice Design & Company Logo." },
        { status: 403 }
      );
    }
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.tagline !== undefined ? { tagline: d.tagline } : {}),
        ...(d.gstNumber !== undefined ? { gstNumber: d.gstNumber } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(isOwner && d.logoPath !== undefined ? { logoPath: d.logoPath } : {}),
        ...(isOwner && d.pdfTemplate !== undefined ? { pdfTemplate: d.pdfTemplate } : {}),
        ...(isOwner && d.pdfConfig !== undefined ? { pdfConfig: d.pdfConfig as object } : {}),
        ...(isOwner && d.primaryColor !== undefined ? { primaryColor: d.primaryColor } : {}),
        ...(isOwner && d.accentColor !== undefined ? { accentColor: d.accentColor } : {}),
        // ONLY Platform SUPERADMIN can change licensed company module entitlements
        ...(isSuper && d.enableShowroom !== undefined ? { enableShowroom: d.enableShowroom } : {}),
        ...(isSuper && d.enableManufacturing !== undefined ? { enableManufacturing: d.enableManufacturing } : {}),
        ...(isSuper && d.aiEnabled !== undefined ? { aiEnabled: d.aiEnabled } : {}),
        ...(d.varianceTolerancePct !== undefined ? { varianceTolerancePct: d.varianceTolerancePct.toFixed(4) } : {}),
        ...(d.defaultGstPct !== undefined ? { defaultGstPct: d.defaultGstPct.toFixed(4) } : {}),
        ...(d.maxDiscountWithoutApproval !== undefined ? { maxDiscountWithoutApproval: d.maxDiscountWithoutApproval.toFixed(2) } : {}),
        ...(d.maxReturnWithoutApproval !== undefined ? { maxReturnWithoutApproval: d.maxReturnWithoutApproval.toFixed(2) } : {}),
        ...(d.rateLockAlertDaysBefore !== undefined ? { rateLockAlertDaysBefore: d.rateLockAlertDaysBefore } : {}),
      },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "UPDATE_COMPANY_SETTINGS",
      entityType: "Company",
      entityId: companyId,
      summary: "Updated company branding/module settings",
    });
    return NextResponse.json({ company: updated });
  }

  if (d.action === "CREATE_USER" && d.user) {
    const isSuper = session.user.role === "SUPERADMIN";
    if (!isSuper && d.user.role === "OWNER") {
      return NextResponse.json({ error: "Only Platform Superadmin can create Owner accounts." }, { status: 403 });
    }
    const grantShowroom = Boolean(
      d.user.canUseShowroom && session.user.enableShowroom && (isSuper || session.user.canUseShowroom),
    );
    const grantMfg = Boolean(
      d.user.canUseManufacturing && session.user.enableManufacturing && (isSuper || session.user.canUseManufacturing),
    );
    const grantCad = Boolean(
      d.user.canUseCadDesign && session.user.enableManufacturing && (isSuper || (session.user.canUseManufacturing && session.user.canUseCadDesign)),
    );
    const sanitizedTabs = sanitizeAllowedTabs(d.user.allowedTabs ?? [], {
      enableShowroom: session.user.enableShowroom,
      enableManufacturing: session.user.enableManufacturing,
      aiEnabled: session.user.aiEnabled,
      canUseShowroom: grantShowroom,
      canUseManufacturing: grantMfg,
      canUseCadDesign: grantCad,
    });

    if (session.user.licenseMaxUsers !== null && session.user.licenseMaxUsers !== undefined) {
      const currentUsers = await prisma.user.count({ where: { companyId } });
      if (currentUsers >= session.user.licenseMaxUsers) {
        return NextResponse.json({ error: "The installed license user limit has been reached" }, { status: 403 });
      }
    }
    const existingEmail = await prisma.user.findUnique({ where: { email: d.user.email.toLowerCase() } });
    if (existingEmail) {
      return NextResponse.json({ error: "A user with this email already exists." }, { status: 409 });
    }
    const passwordHash = await bcrypt.hash(d.user.password, 12);
    const created = await prisma.user.create({
      data: {
        companyId,
        name: d.user.name,
        email: d.user.email.toLowerCase(),
        passwordHash,
        role: d.user.role,
        canUseShowroom: grantShowroom,
        canUseManufacturing: grantMfg,
        canUseCadDesign: grantCad,
        allowedTabs: sanitizedTabs,
        canApproveSensitive: d.user.canApproveSensitive ?? (d.user.role === "OWNER" || d.user.role === "MANAGER"),
      },
      select: { id: true, name: true, email: true, role: true },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "CREATE_USER",
      entityType: "User",
      entityId: created.id,
      summary: `Created user ${created.email} (${created.role})`,
    });
    return NextResponse.json({ user: created });
  }

  if (d.action === "UPDATE_USER" && d.userId && d.userPatch) {
    const target = await prisma.user.findFirst({ where: { id: d.userId, companyId } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.role === "SUPERADMIN" && session.user.role !== "SUPERADMIN") {
      return NextResponse.json({ error: "Forbidden: Cannot modify Platform Superadmin account." }, { status: 403 });
    }
    if (target.id === session.user.id && d.userPatch.isActive === false) {
      return NextResponse.json({ error: "Owner cannot deactivate their own active account." }, { status: 400 });
    }
    const isSuper = session.user.role === "SUPERADMIN";
    if (d.userPatch.allowedTabs !== undefined) {
      if (target.id === session.user.id) {
        return NextResponse.json({ error: "You cannot assign sidebar menus to your own account." }, { status: 403 });
      }
      if (!isSuper && (target.role === "OWNER" || target.role === "SUPERADMIN")) {
        return NextResponse.json({ error: "Owners can assign sidebar menus only to their staff accounts." }, { status: 403 });
      }
    }
    if (!isSuper && d.userPatch.role === "OWNER" && target.role !== "OWNER") {
      return NextResponse.json({ error: "Only Platform Superadmin can promote a user to Owner." }, { status: 403 });
    }
    const patchShowroom = d.userPatch.canUseShowroom !== undefined
      ? Boolean(d.userPatch.canUseShowroom && session.user.enableShowroom && (isSuper || session.user.canUseShowroom))
      : undefined;
    const patchMfg = d.userPatch.canUseManufacturing !== undefined
      ? Boolean(d.userPatch.canUseManufacturing && session.user.enableManufacturing && (isSuper || session.user.canUseManufacturing))
      : undefined;
    const patchCad = d.userPatch.canUseCadDesign !== undefined
      ? Boolean(d.userPatch.canUseCadDesign && session.user.enableManufacturing && (isSuper || (session.user.canUseManufacturing && session.user.canUseCadDesign)))
      : undefined;
    const effectiveShowroom = patchShowroom ?? target.canUseShowroom;
    const effectiveMfg = patchMfg ?? target.canUseManufacturing;
    const effectiveCad = patchCad ?? target.canUseCadDesign;
    const patchTabs = d.userPatch.allowedTabs !== undefined
      ? sanitizeAllowedTabs(d.userPatch.allowedTabs, {
          enableShowroom: session.user.enableShowroom,
          enableManufacturing: session.user.enableManufacturing,
          aiEnabled: session.user.aiEnabled,
          canUseShowroom: effectiveShowroom,
          canUseManufacturing: effectiveMfg,
          canUseCadDesign: effectiveCad,
        })
      : undefined;
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(d.userPatch.name !== undefined ? { name: d.userPatch.name } : {}),
        ...(d.userPatch.role !== undefined ? { role: d.userPatch.role } : {}),
        ...(patchShowroom !== undefined ? { canUseShowroom: patchShowroom } : {}),
        ...(patchMfg !== undefined ? { canUseManufacturing: patchMfg } : {}),
        ...(patchCad !== undefined ? { canUseCadDesign: patchCad } : {}),
        ...(patchTabs !== undefined ? { allowedTabs: patchTabs } : {}),
        ...(d.userPatch.canApproveSensitive !== undefined ? { canApproveSensitive: d.userPatch.canApproveSensitive } : {}),
        ...(d.userPatch.isActive !== undefined ? { isActive: d.userPatch.isActive } : {}),
      },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "UPDATE_USER_PERMISSIONS",
      entityType: "User",
      entityId: updated.id,
      summary: `Updated permissions/status for ${updated.email} (${updated.role}, active=${updated.isActive})`,
    });
    return NextResponse.json({ user: updated });
  }

  if (d.action === "DELETE_USER" && d.userId) {
    const target = await prisma.user.findFirst({ where: { id: d.userId, companyId } });
    if (target && target.role === "SUPERADMIN") {
      return NextResponse.json({ error: "Forbidden: Platform Superadmin account cannot be deleted." }, { status: 403 });
    }
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.id === session.user.id) {
      return NextResponse.json({ error: "Owner cannot delete their own active account." }, { status: 400 });
    }
    if (target.role === "OWNER" && session.user.role !== "SUPERADMIN") {
      return NextResponse.json(
        { error: "Only Platform Superadmin can delete a Company Owner account." },
        { status: 403 },
      );
    }
    try {
      await prisma.user.delete({ where: { id: target.id } });
    } catch {
      // Fallback: preserve historical ledger/audit references by deactivating
      await prisma.user.update({ where: { id: target.id }, data: { isActive: false } });
    }
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "DELETE_USER",
      entityType: "User",
      entityId: target.id,
      summary: `${session.user.role} deleted/deactivated user ${target.email}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "RESET_PASSWORD" && d.userId && d.newPassword) {
    const target = await prisma.user.findFirst({ where: { id: d.userId, companyId } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.role === "SUPERADMIN" && session.user.role !== "SUPERADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Cannot reset the Platform Superadmin password." },
        { status: 403 }
      );
    }
    const passwordHash = await bcrypt.hash(d.newPassword, 12);
    await prisma.user.update({
      where: { id: target.id },
      data: { passwordHash },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "RESET_USER_PASSWORD",
      entityType: "User",
      entityId: target.id,
      summary: `Owner reset password for ${target.email}`,
    });
    return NextResponse.json({ ok: true });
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
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "MANUAL_BACKUP",
      entityType: "BackupRecord",
      entityId: record.id,
      summary: `Created database backup ${record.fileName}`,
    });
    return NextResponse.json({ backup: { ...record, sizeBytes: record.sizeBytes.toString() } });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
