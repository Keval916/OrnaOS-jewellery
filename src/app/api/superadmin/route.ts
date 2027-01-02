import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sanitizeAppTabSelection } from "@/lib/permissions/tabs";
import { writeAuditLog } from "@/lib/ledger";
import { computeTrialExpiry, getEffectiveAccessState, getTrialDaysRemaining } from "@/lib/trial";

function requireSuperadmin(role?: string) {
  return role === "SUPERADMIN";
}

const COMPANY_DELETE_ADMIN_EMAIL = "kevalsoni254@gmail.com";

function canDeleteCompanies(email?: string | null) {
  return email?.trim().toLowerCase() === COMPANY_DELETE_ADMIN_EMAIL;
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireSuperadmin(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }

  // Platform metadata only — never exposes confidential customer invoices, gold balances, or private ledgers
  const companies = await prisma.company.findMany({
    where: { id: { not: session.user.companyId } },
    select: {
      id: true,
      installationId: true,
      name: true,
      city: true,
      phone: true,
      gstNumber: true,
      enableShowroom: true,
      enableManufacturing: true,
      aiEnabled: true,
      enableTally: true,
      accountStatus: true,
      isTrial: true,
      trialUsed: true,
      trialStartedAt: true,
      trialEndsAt: true,
      suspendedReason: true,
      createdAt: true,
      _count: { select: { users: true } },
      users: {
        where: { role: "OWNER" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          lastActiveAt: true,
          allowedTabs: true,
          canUseShowroom: true,
          canUseManufacturing: true,
          canUseCadDesign: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const totalUsers = companies.reduce((sum, c) => sum + c._count.users, 0);
  const backupAccessRequests = await prisma.backupAccessRequest.findMany({
    where: { companyId: { not: session.user.companyId }, status: "PENDING" },
    include: {
      company: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return NextResponse.json({
    canDeleteCompanies: canDeleteCompanies(session.user.email),
    companies: companies.map((c) => {
      const nowMs = Date.now();
      const ownerLastSeen = c.users
        .map((u) => (u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0))
        .reduce((max, t) => Math.max(max, t), 0);
      const isOnline = ownerLastSeen > 0 && nowMs - ownerLastSeen <= 2 * 60 * 1000;
      return {
        ...c,
        userCount: c._count.users,
        isOnline,
        lastActiveAt: ownerLastSeen > 0 ? new Date(ownerLastSeen).toISOString() : null,
        effectiveAccessState: getEffectiveAccessState(c),
        trialDaysRemaining: getTrialDaysRemaining(c.trialEndsAt),
        edition:
          c.enableShowroom && c.enableManufacturing
            ? "COMBINED"
            : c.enableShowroom
              ? "SHOWROOM_ONLY"
              : c.enableManufacturing
                ? "MANUFACTURING_ONLY"
                : "CUSTOM",
      };
    }),
    backupAccessRequests,
    stats: {
      totalCompanies: companies.length,
      totalUsers,
      combinedCount: companies.filter((c) => c.enableShowroom && c.enableManufacturing).length,
      showroomOnlyCount: companies.filter((c) => c.enableShowroom && !c.enableManufacturing).length,
      mfgOnlyCount: companies.filter((c) => !c.enableShowroom && c.enableManufacturing).length,
    },
  });
}

const createTenantSchema = z.object({
  companyName: z.string().min(2),
  city: z.string().optional(),
  phone: z.string().optional(),
  gstNumber: z.string().optional(),
  ownerName: z.string().min(2),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(8).max(128),
  startFreeTrial: z.boolean().optional().default(false),
  enableShowroom: z.boolean().optional().default(true),
  enableManufacturing: z.boolean().optional().default(true),
  aiEnabled: z.boolean().optional().default(true),
  enableTally: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireSuperadmin(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }

  const parsed = createTenantSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const email = d.ownerEmail.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json({ error: `Account email "${email}" already exists.` }, { status: 409 });
  }

  const enableShowroom = Boolean(d.enableShowroom);
  const enableManufacturing = Boolean(d.enableManufacturing);
  const aiEnabled = Boolean(d.aiEnabled);
  const enableTally = Boolean(d.enableTally);
  if (!enableShowroom && !enableManufacturing) {
    return NextResponse.json(
      { error: "Please assign at least one core module (Showroom or Manufacturing)." },
      { status: 400 }
    );
  }
  const passwordHash = await bcrypt.hash(d.ownerPassword, 12);

  const created = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const isTrial = Boolean(d.startFreeTrial);
    const trialEndsAt = isTrial ? computeTrialExpiry(now) : null;
    const company = await tx.company.create({
      data: {
        name: d.companyName,
        city: d.city || null,
        phone: d.phone || null,
        gstNumber: d.gstNumber || null,
        enableShowroom,
        enableManufacturing,
        aiEnabled,
        enableTally,
        accountStatus: isTrial ? "TRIAL" : "ACTIVE",
        isTrial,
        trialUsed: isTrial,
        trialStartedAt: isTrial ? now : null,
        trialEndsAt,
      },
    });
    const owner = await tx.user.create({
      data: {
        companyId: company.id,
        name: d.ownerName,
        email,
        passwordHash,
        role: "OWNER",
        canUseShowroom: enableShowroom,
        canUseManufacturing: enableManufacturing,
        canUseCadDesign: enableManufacturing,
        canApproveSensitive: true,
        isActive: true,
      },
      select: { id: true, name: true, email: true, role: true },
    });
    const moduleList = [
      enableShowroom ? "Showroom" : null,
      enableManufacturing ? "Manufacturing" : null,
      aiEnabled ? "AI" : null,
      enableTally ? "Tally/OrnaBooks" : null,
    ].filter(Boolean).join(", ");
    await writeAuditLog(tx, {
      companyId: company.id,
      userId: session.user.id,
      action: isTrial ? "CREATE_COMPANY_TRIAL_15D" : "CREATE_COMPANY_ACTIVE",
      entityType: "Company",
      entityId: company.id,
      summary: isTrial
        ? `Created "${d.companyName}" on 15-day trial [${moduleList}] (expires ${trialEndsAt?.toISOString().slice(0, 10)})`
        : `Created "${d.companyName}" with Active License [${moduleList}]`,
    });
    return { company, owner };
  });

  return NextResponse.json(created, { status: 201 });
}

const patchTenantSchema = z.object({
  companyId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  backupAccessRequestId: z.string().min(1).optional(),
  decision: z.enum(["APPROVED", "DENIED"]).optional(),
  reviewNote: z.string().trim().max(500).optional(),
  allowedTabs: z.array(z.string()).optional(),
  name: z.string().min(2).optional(),
  enableShowroom: z.boolean().optional(),
  enableManufacturing: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  enableTally: z.boolean().optional(),
  trialAction: z.enum(["START_15_DAY_TRIAL", "ACTIVATE_FULL", "SUSPEND"]).optional(),
  suspendedReason: z.string().trim().max(300).optional(),
}).refine((data) => Boolean(data.companyId) || Boolean(data.userId) || Boolean(data.backupAccessRequestId), "companyId, userId or backupAccessRequestId is required");

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireSuperadmin(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }

  const parsed = patchTenantSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { companyId, userId, allowedTabs, backupAccessRequestId, decision, reviewNote, trialAction, suspendedReason, ...data } = parsed.data;
  if (backupAccessRequestId) {
    if (!decision) return NextResponse.json({ error: "An approve or deny decision is required." }, { status: 400 });
    const result = await prisma.$transaction(async (tx) => {
      const request = await tx.backupAccessRequest.findFirst({
        where: { id: backupAccessRequestId, companyId: { not: session.user.companyId }, status: "PENDING" },
        select: { id: true, companyId: true, requestedById: true, reason: true, status: true },
      });
      if (!request) return null;
      const updatedCount = await tx.backupAccessRequest.updateMany({
        where: { id: request.id, status: "PENDING" },
        data: { status: decision, reviewedById: session.user.id, reviewedAt: new Date(), reviewNote: reviewNote || null },
      });
      if (updatedCount.count !== 1) return null;
      await tx.auditLog.create({
        data: {
          companyId: request.companyId,
          userId: session.user.id,
          action: decision === "APPROVED" ? "APPROVE_BACKUP_ACCESS" : "DENY_BACKUP_ACCESS",
          entityType: "BackupAccessRequest",
          entityId: request.id,
          summary: `${decision === "APPROVED" ? "Approved" : "Denied"} Owner database backup request`,
          metadata: { reviewNote: reviewNote || "" },
        },
      });
      return request;
    });
    if (!result) return NextResponse.json({ error: "This request was already reviewed or no longer exists." }, { status: 409 });
    return NextResponse.json({ ok: true, decision, requestId: result.id });
  }
  if (userId) {
    if (!allowedTabs) return NextResponse.json({ error: "allowedTabs is required for user menu updates." }, { status: 400 });
    const target = await prisma.user.findFirst({
      where: { id: userId, role: "OWNER", companyId: { not: session.user.companyId } },
      select: {
        id: true,
        companyId: true,
        canUseShowroom: true,
        canUseManufacturing: true,
        canUseCadDesign: true,
        company: { select: { enableShowroom: true, enableManufacturing: true, aiEnabled: true } },
      },
    });
    if (!target) return NextResponse.json({ error: "Customer Owner not found." }, { status: 404 });
    const sanitizedTabs = sanitizeAppTabSelection(allowedTabs, {
      enableShowroom: target.company.enableShowroom,
      enableManufacturing: target.company.enableManufacturing,
      aiEnabled: target.company.aiEnabled,
      canUseShowroom: target.canUseShowroom,
      canUseManufacturing: target.canUseManufacturing,
      canUseCadDesign: target.canUseCadDesign,
    });
    const user = await prisma.user.update({ where: { id: target.id }, data: { allowedTabs: sanitizedTabs }, select: { id: true, allowedTabs: true } });
    return NextResponse.json({ user });
  }
  if (!companyId) return NextResponse.json({ error: "companyId is required." }, { status: 400 });
  if (trialAction) {
    const targetCompany = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, trialUsed: true, accountStatus: true },
    });
    if (!targetCompany) return NextResponse.json({ error: "Company not found." }, { status: 404 });

    if (trialAction === "START_15_DAY_TRIAL") {
      if (targetCompany.trialUsed) {
        return NextResponse.json(
          { error: `One-time 15-day free trial has already been used for "${targetCompany.name}". Activate a full license instead.` },
          { status: 400 }
        );
      }
      const now = new Date();
      const trialEndsAt = computeTrialExpiry(now);
      const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.company.update({
          where: { id: companyId },
          data: {
            accountStatus: "TRIAL",
            isTrial: true,
            trialUsed: true,
            trialStartedAt: now,
            trialEndsAt,
            suspendedReason: null,
          },
        });
        await writeAuditLog(tx, {
          companyId,
          userId: session.user.id,
          action: "START_15_DAY_TRIAL",
          entityType: "Company",
          entityId: companyId,
          summary: `Started ONE-TIME 15-day free trial for "${targetCompany.name}" (expires ${trialEndsAt.toISOString().slice(0, 10)})`,
        });
        return c;
      });
      return NextResponse.json({ company: updated });
    }

    if (trialAction === "ACTIVATE_FULL") {
      const updated = await prisma.$transaction(async (tx) => {
        const c = await tx.company.update({
          where: { id: companyId },
          data: {
            accountStatus: "ACTIVE",
            isTrial: false,
            suspendedReason: null,
          },
        });
        await writeAuditLog(tx, {
          companyId,
          userId: session.user.id,
          action: "ACTIVATE_FULL_LICENSE",
          entityType: "Company",
          entityId: companyId,
          summary: `Activated full license for "${targetCompany.name}" (all customer data preserved)`,
        });
        return c;
      });
      return NextResponse.json({ company: updated });
    }

    // SUSPEND — immediately force-logout all non-SUPERADMIN users while keeping 100% of data safe
    const updated = await prisma.$transaction(async (tx) => {
      const c = await tx.company.update({
        where: { id: companyId },
        data: {
          accountStatus: "SUSPENDED",
          suspendedReason: suspendedReason || "Account suspended by Platform Superadmin.",
        },
      });
      await tx.user.updateMany({
        where: { companyId, role: { not: "SUPERADMIN" } },
        data: { tokenVersion: { increment: 1 } },
      });
      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: "SUSPEND_COMPANY",
        entityType: "Company",
        entityId: companyId,
        summary: `Suspended "${targetCompany.name}" & logged out all users (all data preserved)`,
      });
      return c;
    });
    return NextResponse.json({ company: updated });
  }
  const company = await prisma.$transaction(async (tx) => {
    const updated = await tx.company.update({ where: { id: companyId }, data });
    // Keep all OWNER users in sync whenever Superadmin toggles company modules live!
    if (
      data.enableShowroom !== undefined ||
      data.enableManufacturing !== undefined ||
      data.aiEnabled !== undefined
    ) {
      await tx.user.updateMany({
        where: { companyId, role: "OWNER" },
        data: {
          ...(data.enableShowroom !== undefined ? { canUseShowroom: data.enableShowroom } : {}),
          ...(data.enableManufacturing !== undefined
            ? { canUseManufacturing: data.enableManufacturing, canUseCadDesign: data.enableManufacturing }
            : {}),
          // Clear stale restricted allowedTabs so newly enabled modules appear immediately
          ...(data.enableShowroom === true || data.enableManufacturing === true || data.aiEnabled === true
            ? { allowedTabs: [] }
            : {}),
        },
      });
    }
    if (data.enableTally !== undefined) {
      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: data.enableTally ? "TALLY_ENABLED" : "TALLY_DISABLED",
        entityType: "Company",
        entityId: companyId,
        summary: `Platform superadmin turned Tally books ${data.enableTally ? "ON" : "OFF"}`,
      });
    }
    return updated;
  });
  return NextResponse.json({ company });
}

const deleteTenantSchema = z.object({
  companyId: z.string().min(1),
  confirmName: z.string().min(1),
});

export async function DELETE(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireSuperadmin(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }
  if (!canDeleteCompanies(session.user.email)) {
    return NextResponse.json({ error: "Only the primary Platform Superadmin can delete customer companies." }, { status: 403 });
  }

  const parsed = deleteTenantSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const company = await prisma.company.findUnique({
    where: { id: parsed.data.companyId },
    select: { id: true, name: true, users: { select: { id: true, role: true } } },
  });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });
  if (company.name.trim() !== parsed.data.confirmName.trim()) {
    return NextResponse.json({ error: "Company name confirmation did not match" }, { status: 400 });
  }
  if (company.users.some((user) => user.id === session.user.id)) {
    return NextResponse.json({ error: "Cannot delete the company used by your current Platform Superadmin account." }, { status: 400 });
  }

  await prisma.company.delete({ where: { id: company.id } });
  return NextResponse.json({ deleted: true, companyId: company.id });
}
