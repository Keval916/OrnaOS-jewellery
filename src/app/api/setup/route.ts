import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ensureCompanyDefaults } from "@/lib/bootstrap";

const setupSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(120),
  ownerEmail: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
});

function hasConfiguredAuthSecret() {
  const secret = process.env.AUTH_SECRET?.trim() || "";
  return secret.length >= 32 && !/(change[-_]in[-_]production|replace[-_]me|development[-_]only)/i.test(secret);
}

export async function GET() {
  try {
    const [companyCount, userCount] = await Promise.all([
      prisma.company.count(),
      prisma.user.count(),
    ]);
    return NextResponse.json({
      needsSetup: companyCount === 0 && userCount === 0,
      authReady: hasConfiguredAuthSecret(),
    });
  } catch (err) {
    console.error("Setup status check failed:", err);
    return NextResponse.json(
      { error: "Database schema is not initialized yet. Run Prisma migrations against DATABASE_URL." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const [currentCompanyCount, currentUserCount] = await Promise.all([
    prisma.company.count(),
    prisma.user.count(),
  ]);
  if (currentCompanyCount > 0 || currentUserCount > 0) {
    return NextResponse.json({ error: "Initial setup is already complete" }, { status: 409 });
  }

  if (!hasConfiguredAuthSecret()) {
    return NextResponse.json(
      { error: "Set a unique AUTH_SECRET of at least 32 characters before creating the owner account." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [companyCount, userCount] = await Promise.all([
    prisma.company.count(),
    prisma.user.count(),
  ]);
  if (companyCount > 0 || userCount > 0) {
    return NextResponse.json({ error: "Initial setup is already complete" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const email = parsed.data.ownerEmail.toLowerCase();

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        const [existingCompanies, existingUsers] = await Promise.all([
          tx.company.count(),
          tx.user.count(),
        ]);
        if (existingCompanies > 0 || existingUsers > 0) return null;

        const company = await tx.company.create({
          data: {
            name: parsed.data.companyName,
            email,
            enableShowroom: true,
            enableManufacturing: true,
            aiEnabled: false,
            isDemo: false,
          },
        });
        const owner = await tx.user.create({
          data: {
            companyId: company.id,
            name: parsed.data.ownerName,
            email,
            passwordHash,
            role: "OWNER",
            canUseShowroom: true,
            canUseManufacturing: true,
            canApproveSensitive: true,
          },
          select: { id: true, name: true, email: true },
        });
        await tx.auditLog.create({
          data: {
            companyId: company.id,
            userId: owner.id,
            action: "INITIAL_OWNER_CREATED",
            entityType: "User",
            entityId: owner.id,
            summary: "Initial business owner account created during first-run setup",
          },
        });
        await ensureCompanyDefaults(tx, company.id);
        return { companyName: company.name, owner };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (!created) {
      return NextResponse.json({ error: "Initial setup is already complete" }, { status: 409 });
    }

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2002" || error.code === "P2034")
    ) {
      return NextResponse.json({ error: "Setup was completed by another request. Sign in with the owner account." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not complete first-run setup" }, { status: 500 });
  }
}
