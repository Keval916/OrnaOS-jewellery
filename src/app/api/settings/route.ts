import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { runDatabaseBackup } from "@/lib/worker/engine";
import bcrypt from "bcryptjs";
import { requireSuperAdmin } from "@/lib/access";
import {
  PERMISSION_CATALOG,
  SYSTEM_ROLE_TEMPLATES,
  hasAnyInModule,
  resolvePermissions,
  sanitizePermissionList,
} from "@/lib/permissions";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const ownerDenied = requireSuperAdmin(session);
  if (ownerDenied) return ownerDenied;

  const companyId = session.user.companyId;
  const [company, users, stages, backups, auditLogs, accessRoles] = await Promise.all([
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
        customRoleId: true,
        grantedPermissions: true,
        deniedPermissions: true,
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
    prisma.accessRole.findMany({
      where: { companyId },
      include: { _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    permissionCatalog: PERMISSION_CATALOG,
    roleTemplates: SYSTEM_ROLE_TEMPLATES,
    accessRoles: accessRoles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: r.permissions,
      userCount: r._count.users,
    })),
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
    "RESET_PASSWORD",
    "RUN_BACKUP",
    "UPDATE_STAGES",
    "CREATE_ROLE",
    "UPDATE_ROLE",
    "DELETE_ROLE",
    "SET_USER_ACCESS",
  ]),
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
  userId: z.string().optional(),
  roleId: z.string().optional(),
  roleData: z
    .object({
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(240).optional(),
      permissions: z.array(z.string().max(80)).max(200),
    })
    .optional(),
  userAccess: z
    .object({
      role: z.enum(["MANAGER", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]).optional(),
      customRoleId: z.string().nullable().optional(),
      grantedPermissions: z.array(z.string().max(80)).max(200).optional(),
      deniedPermissions: z.array(z.string().max(80)).max(200).optional(),
    })
    .optional(),
  newPassword: z.string().min(8).max(128).optional(),
  user: z
    .object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(8).max(128),
      role: z.enum(["OWNER", "MANAGER", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]),
      canUseShowroom: z.boolean(),
      canUseManufacturing: z.boolean(),
      canApproveSensitive: z.boolean().optional(),
    })
    .optional(),
  userPatch: z
    .object({
      name: z.string().min(2).optional(),
      role: z.enum(["OWNER", "MANAGER", "SALESPERSON", "KARIGAR", "ACCOUNTANT"]).optional(),
      canUseShowroom: z.boolean().optional(),
      canUseManufacturing: z.boolean().optional(),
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
  const ownerDenied = requireSuperAdmin(session);
  if (ownerDenied) return ownerDenied;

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
      summary: "Updated company branding/module settings",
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
        canUseShowroom: d.user.canUseShowroom,
        canUseManufacturing: d.user.canUseManufacturing,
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
    if (target.id === session.user.id && d.userPatch.isActive === false) {
      return NextResponse.json({ error: "Owner cannot deactivate their own active account." }, { status: 400 });
    }
    const losesOwnerAccess =
      target.role === "OWNER" &&
      ((d.userPatch.role !== undefined && d.userPatch.role !== "OWNER") || d.userPatch.isActive === false);
    if (losesOwnerAccess) {
      const otherOwners = await prisma.user.count({
        where: { companyId, role: "OWNER", isActive: true, id: { not: target.id } },
      });
      if (otherOwners === 0) {
        return NextResponse.json({ error: "At least one active owner is required." }, { status: 400 });
      }
    }
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(d.userPatch.name !== undefined ? { name: d.userPatch.name } : {}),
        ...(d.userPatch.role !== undefined ? { role: d.userPatch.role } : {}),
        ...(d.userPatch.canUseShowroom !== undefined ? { canUseShowroom: d.userPatch.canUseShowroom } : {}),
        ...(d.userPatch.canUseManufacturing !== undefined ? { canUseManufacturing: d.userPatch.canUseManufacturing } : {}),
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

  if (d.action === "CREATE_ROLE" || d.action === "UPDATE_ROLE") {
    if (!d.roleData) return NextResponse.json({ error: "Role details are required" }, { status: 400 });
    const requested = [...new Set(d.roleData.permissions)];
    const permissions = sanitizePermissionList(requested);
    if (permissions.length !== requested.length) {
      return NextResponse.json({ error: "One or more permissions are not recognised" }, { status: 400 });
    }
    const clash = await prisma.accessRole.findFirst({
      where: { companyId, name: { equals: d.roleData.name, mode: "insensitive" }, ...(d.roleId ? { id: { not: d.roleId } } : {}) },
      select: { id: true },
    });
    if (clash) return NextResponse.json({ error: "A role with this name already exists." }, { status: 409 });

    if (d.action === "CREATE_ROLE") {
      const role = await prisma.accessRole.create({
        data: { companyId, name: d.roleData.name, description: d.roleData.description ?? null, permissions },
      });
      await writeAuditLog(prisma, {
        companyId,
        userId: session.user.id,
        action: "CREATE_ACCESS_ROLE",
        entityType: "AccessRole",
        entityId: role.id,
        summary: `Created role "${role.name}" with ${permissions.length} permission(s)`,
        metadata: { permissions },
      });
      return NextResponse.json({ role });
    }

    if (!d.roleId) return NextResponse.json({ error: "roleId is required" }, { status: 400 });
    const existing = await prisma.accessRole.findFirst({ where: { id: d.roleId, companyId } });
    if (!existing) return NextResponse.json({ error: "Role not found" }, { status: 404 });
    const role = await prisma.accessRole.update({
      where: { id: existing.id },
      data: { name: d.roleData.name, description: d.roleData.description ?? null, permissions },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "UPDATE_ACCESS_ROLE",
      entityType: "AccessRole",
      entityId: role.id,
      summary: `Updated role "${role.name}" (${existing.permissions.length} -> ${permissions.length} permissions)`,
      metadata: { before: existing.permissions, after: permissions },
    });
    return NextResponse.json({ role });
  }

  if (d.action === "DELETE_ROLE" && d.roleId) {
    const existing = await prisma.accessRole.findFirst({
      where: { id: d.roleId, companyId },
      include: { _count: { select: { users: true } } },
    });
    if (!existing) return NextResponse.json({ error: "Role not found" }, { status: 404 });
    if (existing._count.users > 0) {
      return NextResponse.json(
        { error: `${existing._count.users} user(s) still use this role. Reassign them first.` },
        { status: 409 },
      );
    }
    await prisma.accessRole.delete({ where: { id: existing.id } });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "DELETE_ACCESS_ROLE",
      entityType: "AccessRole",
      entityId: existing.id,
      summary: `Deleted role "${existing.name}"`,
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "SET_USER_ACCESS" && d.userId && d.userAccess) {
    const target = await prisma.user.findFirst({ where: { id: d.userId, companyId } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.role === "OWNER") {
      return NextResponse.json(
        { error: "The owner is a super admin with full access. Access cannot be restricted." },
        { status: 400 },
      );
    }
    const a = d.userAccess;
    const granted = a.grantedPermissions ? sanitizePermissionList(a.grantedPermissions) : undefined;
    const denied = a.deniedPermissions ? sanitizePermissionList(a.deniedPermissions) : undefined;
    if (
      (a.grantedPermissions && granted!.length !== new Set(a.grantedPermissions).size) ||
      (a.deniedPermissions && denied!.length !== new Set(a.deniedPermissions).size)
    ) {
      return NextResponse.json({ error: "One or more permissions are not recognised" }, { status: 400 });
    }
    const nextRoleId = a.customRoleId !== undefined ? a.customRoleId : target.customRoleId;
    const nextRole = nextRoleId
      ? await prisma.accessRole.findFirst({ where: { id: nextRoleId, companyId }, select: { permissions: true } })
      : null;
    if (nextRoleId && !nextRole) return NextResponse.json({ error: "Role not found" }, { status: 404 });
    // Permissions are the source of truth. The legacy per-user module switches follow them,
    // so a user is never left with permissions that a stale switch silently cancels.
    const effective = resolvePermissions({
      role: a.role ?? target.role,
      customRolePermissions: nextRole?.permissions ?? null,
      grantedPermissions: granted ?? target.grantedPermissions,
      deniedPermissions: denied ?? target.deniedPermissions,
    });
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        canUseShowroom: hasAnyInModule(effective, "showroom") || hasAnyInModule(effective, "sales"),
        canUseManufacturing: hasAnyInModule(effective, "workshop"),
        ...(a.role !== undefined ? { role: a.role } : {}),
        ...(a.customRoleId !== undefined ? { customRoleId: a.customRoleId } : {}),
        ...(granted ? { grantedPermissions: granted } : {}),
        ...(denied ? { deniedPermissions: denied } : {}),
      },
      select: { id: true, email: true, role: true, customRoleId: true, grantedPermissions: true, deniedPermissions: true },
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SET_USER_ACCESS",
      entityType: "User",
      entityId: updated.id,
      summary: `Changed access for ${updated.email}`,
      metadata: {
        before: { role: target.role, customRoleId: target.customRoleId, granted: target.grantedPermissions, denied: target.deniedPermissions },
        after: { role: updated.role, customRoleId: updated.customRoleId, granted: updated.grantedPermissions, denied: updated.deniedPermissions },
      },
    });
    return NextResponse.json({ user: updated });
  }

  if (d.action === "RESET_PASSWORD" && d.userId && d.newPassword) {
    const target = await prisma.user.findFirst({ where: { id: d.userId, companyId } });
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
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
