import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertLicenseSigningConfigured, issueCompanyLicense } from "@/lib/license-issuer";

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
    canDeleteCompanies: canDeleteCompanies(session.user.email),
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

<<<<<<< HEAD
  const enableShowroom = d.edition === "COMBINED" || d.edition === "SHOWROOM_ONLY";
  const enableManufacturing = d.edition === "COMBINED" || d.edition === "MANUFACTURING_ONLY";
  try {
    assertLicenseSigningConfigured();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "License signing is unavailable." }, { status: 503 });
  }
=======
  // Every new customer gets the full product; owners pick menus per user in their own dashboard.
  const enableShowroom = true;
  const enableManufacturing = true;
>>>>>>> ffe5bf7a5c7e2b2c80dc1148f42a4f41530dd9a8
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
    const license = issueCompanyLicense({
      companyId: company.id,
      companyName: company.name,
      installationId: company.installationId,
      edition: d.edition,
      aiEnabled: d.aiEnabled,
    });
    await tx.licenseRecord.create({
      data: {
        companyId: company.id,
        keyId: license.keyId,
        payload: license.payload,
        signature: license.signature,
      },
    });
    return { company, owner, license };
  });

  return NextResponse.json(created, { status: 201 });
}

const patchTenantSchema = z.object({
  companyId: z.string().min(1),
  name: z.string().min(2).optional(),
  enableShowroom: z.boolean().optional(),
  enableManufacturing: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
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
