import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { resolveSafeUploadPath } from "@/lib/storage";
import { can } from "@/lib/permissions";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path: segments } = await context.params;
  if (
    segments.length !== 3 ||
    segments[0] !== session.user.companyId ||
    !["products", "documents", "designs", "branding"].includes(segments[1])
  ) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
  const requiredModule = segments[1] === "designs"
    ? "MANUFACTURING"
    : segments[1] === "branding"
      ? "CORE"
      : "SHOWROOM";
  if (!hasModuleAccess(session.user, requiredModule)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
  const perms = session.permissions;
  const fileAllowed =
    segments[1] === "branding" ||
    (segments[1] === "designs" && can(perms, "workshop.designs.view")) ||
    (segments[1] === "products" &&
      (can(perms, "showroom.catalogue.view") || can(perms, "sales.pos.view") || can(perms, "showroom.inventory.view") || can(perms, "workshop.job_cards.view"))) ||
    (segments[1] === "documents" && can(perms, "showroom.purchases.view"));
  if (!fileAllowed) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const fullPath = resolveSafeUploadPath(segments);
  if (!fullPath) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }
  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    return new NextResponse(data, {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        ...(ext === ".svg"
          ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
          : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
