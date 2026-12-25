import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { signedLicenseSchema, verifyCompanyLicense } from "@/lib/license";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Only the owner can view license details" }, { status: 403 });
  }

  const record = await prisma.licenseRecord.findUnique({ where: { companyId: session.user.companyId } });
  return NextResponse.json({
    status: session.user.licenseStatus,
    companyId: session.company.id,
    companyName: session.company.name,
    installationId: session.company.installationId,
    modules: session.user.licensedModules ?? [],
    aiFeatures: session.user.licensedAiFeatures ?? [],
    maxUsers: session.user.licenseMaxUsers ?? null,
    maxBranches: session.user.licenseMaxBranches ?? null,
    license: record ? record.payload : null,
    signedLicense: record ? { keyId: record.keyId, payload: record.payload, signature: record.signature } : null,
    importedAt: record?.importedAt ?? null,
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Only the owner can install a license" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const parsed = signedLicenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "This file is not a signed license. Upload the signed license file (with keyId, payload and signature), not the unsigned payload." },
      { status: 400 },
    );
  }

  const company = session.company;
  const verification = verifyCompanyLicense(parsed.data, {
    id: session.user.companyId,
    name: company.name,
    installationId: company.installationId,
  });
  if (verification.status !== "VALID") {
    return NextResponse.json({ error: "License signature, company binding, or validity dates are not valid" }, { status: 400 });
  }

  const envelope = parsed.data;
  const record = await prisma.licenseRecord.upsert({
    where: { companyId: session.user.companyId },
    create: {
      companyId: session.user.companyId,
      keyId: envelope.keyId,
      payload: envelope.payload as Prisma.InputJsonValue,
      signature: envelope.signature,
    },
    update: {
      keyId: envelope.keyId,
      payload: envelope.payload as Prisma.InputJsonValue,
      signature: envelope.signature,
      importedAt: new Date(),
    },
  });

  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: "INSTALL_LICENSE",
    entityType: "LicenseRecord",
    entityId: record.id,
    summary: `Installed signed ${envelope.payload.edition} license ${envelope.payload.licenseId}`,
  });

  return NextResponse.json({ ok: true, licenseId: envelope.payload.licenseId }, { status: 201 });
}
