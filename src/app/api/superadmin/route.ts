import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { LICENSE_AI_FEATURES, LICENSE_MODULES } from "@/lib/license";

function requireSuperadmin(role?: string) {
  return role === "SUPERADMIN";
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireSuperadmin(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }

  // Platform metadata only — never exposes confidential customer invoices, gold balances, or private ledgers
  const companies = await prisma.company.findMany({
    select: {
      id: true,
      installationId: true,
      name: true,
      city: true,
      manualModules: true,
      manualAiFeatures: true,
      phone: true,
      gstNumber: true,
      enableShowroom: true,
      enableManufacturing: true,
      aiEnabled: true,
      createdAt: true,
      _count: { select: { users: true } },
      users: {
        where: { role: { in: ["OWNER", "SUPERADMIN"] } },
        select: { id: true, name: true, email: true, role: true, isActive: true },
        take: 3,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const totalUsers = companies.reduce((sum, c) => sum + c._count.users, 0);
  return NextResponse.json({
    companies: companies.map((c) => ({
      ...c,
      userCount: c._count.users,
      edition:
        c.enableShowroom && c.enableManufacturing
          ? "COMBINED"
          : c.enableShowroom
            ? "SHOWROOM_ONLY"
            : c.enableManufacturing
              ? "MANUFACTURING_ONLY"
              : "CUSTOM",
    })),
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

  // Every new customer gets the full product; owners pick menus per user in their own dashboard.
  const enableShowroom = true;
  const enableManufacturing = true;
  const passwordHash = await bcrypt.hash(d.ownerPassword, 12);

  const created = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: d.companyName,
        city: d.city || null,
        phone: d.phone || null,
        gstNumber: d.gstNumber || null,
        enableShowroom,
        enableManufacturing,
        aiEnabled: true,
        // Owner starts with every menu; the Platform Superadmin can untick any of them.
        manualModules: [...LICENSE_MODULES],
        manualAiFeatures: [...LICENSE_AI_FEATURES],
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
    return { company, owner };
  });

  return NextResponse.json(created, { status: 201 });
}

const patchTenantSchema = z.object({
  companyId: z.string().min(1),
  name: z.string().min(2).optional(),
  enableShowroom: z.boolean().optional(),
  enableManufacturing: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  manualModules: z.array(z.enum(LICENSE_MODULES)).max(LICENSE_MODULES.length).optional(),
  manualAiFeatures: z.array(z.enum(LICENSE_AI_FEATURES)).max(LICENSE_AI_FEATURES.length).optional(),
});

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

  const { companyId, ...data } = parsed.data;
  const company = await prisma.company.update({
    where: { id: companyId },
    data,
  });

  if (data.manualModules !== undefined || data.manualAiFeatures !== undefined) {
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SUPERADMIN_UPDATE_MENU_ACCESS",
      entityType: "Company",
      entityId: companyId,
      summary: "Platform Superadmin updated menu access for this company",
      metadata: {
        modules: data.manualModules ?? null,
        aiFeatures: data.manualAiFeatures ?? null,
      },
    });
  }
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
