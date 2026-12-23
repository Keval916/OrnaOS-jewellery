import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { LicenseIssueError, buildCompanyLicensePayload, signCompanyLicense } from "@/lib/license-issue";

// Generates a fresh signed licence for one company on every request. Platform Superadmin only.
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Forbidden: Platform Superadmin access only" }, { status: 403 });
  }

  const companyId = new URL(req.url).searchParams.get("companyId");
  if (!companyId) return NextResponse.json({ error: "companyId is required" }, { status: 400 });

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      installationId: true,
      enableShowroom: true,
      enableManufacturing: true,
      aiEnabled: true,
    },
  });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  try {
    const payload = buildCompanyLicensePayload(company, new Date());
    const license = signCompanyLicense(payload);
    await writeAuditLog(prisma, {
      companyId: company.id,
      userId: session.user.id,
      action: "SUPERADMIN_ISSUE_LICENSE",
      entityType: "License",
      entityId: payload.licenseId,
      summary: `Platform Superadmin issued licence ${payload.licenseId} (${payload.edition})`,
      metadata: { edition: payload.edition, moduleCount: payload.modules.length, aiFeatureCount: payload.aiFeatures.length },
    });
    return NextResponse.json({ license, fileName: `${payload.licenseId}.json` });
  } catch (error) {
    if (error instanceof LicenseIssueError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}
