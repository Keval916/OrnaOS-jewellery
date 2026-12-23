import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OWNER", "SUPERADMIN"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner access is required to download this backup." }, { status: 403 });
  }

  const { id } = await params;
  const backup = await prisma.backupRecord.findFirst({
    where: { id, companyId: session.user.companyId },
    select: { fileName: true, fileData: true, status: true, accessRequest: { select: { requestedById: true, status: true } } },
  });
  if (!backup) return NextResponse.json({ error: "Backup not found for this company." }, { status: 404 });
  if (!backup.fileData || backup.status !== "TENANT_JSON_GZIP") {
    return NextResponse.json({ error: "This older backup cannot be downloaded because it was not created as a company-only archive." }, { status: 410 });
  }
  if (session.user.role === "OWNER" && (backup.accessRequest?.requestedById !== session.user.id || backup.accessRequest.status !== "USED")) {
    return NextResponse.json({ error: "Platform Superadmin approval is required to download this backup." }, { status: 403 });
  }

  const safeName = backup.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new NextResponse(new Uint8Array(backup.fileData), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Content-Length": String(backup.fileData.byteLength),
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
