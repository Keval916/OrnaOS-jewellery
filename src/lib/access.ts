import { NextResponse } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { can, canAny, hasAnyInModule, type PermissionModuleKey } from "@/lib/permissions";

export type ActiveSession = NonNullable<Awaited<ReturnType<typeof getActiveSession>>>;

/** Areas map onto the licence/company toggles that already exist. Sales shares the Showroom licence. */
const AREA_LICENSE: Record<"showroom" | "sales" | "workshop", "SHOWROOM" | "MANUFACTURING"> = {
  showroom: "SHOWROOM",
  sales: "SHOWROOM",
  workshop: "MANUFACTURING",
};

/** Licence + company toggle + at least one permission in the area. Drives nav and segment layouts. */
export function hasAreaAccess(session: ActiveSession, area: keyof typeof AREA_LICENSE): boolean {
  return hasModuleAccess(session.user, AREA_LICENSE[area]) && hasAnyInModule(session.permissions, area as PermissionModuleKey);
}

/**
 * API guard. Allowed when the user holds ANY of the given permissions.
 * Returns a 403 response to return from the handler, or null when allowed.
 * Licence/company toggles are still checked by the route via hasModuleAccess.
 */
export function requireApiPermission(session: ActiveSession, ...keys: string[]): NextResponse | null {
  // Owner is a super admin: allowed everywhere, including actions not yet mapped to a key.
  if (session.permissions.isSuperAdmin) return null;
  if (canAny(session.permissions, keys)) return null;
  return NextResponse.json({ error: "You do not have permission to do this. Ask the owner to grant access." }, { status: 403 });
}

/** Owner-only guard for settings and access-control endpoints. */
export function requireSuperAdmin(session: ActiveSession): NextResponse | null {
  if (session.permissions.isSuperAdmin) return null;
  return NextResponse.json({ error: "Forbidden: Owner access required" }, { status: 403 });
}

/** Server-component guard for page segments. Unknown/forbidden pages render a 404. */
export async function guardPage(...keys: string[]): Promise<ActiveSession> {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!canAny(session.permissions, keys)) notFound();
  return session;
}

export { can, canAny };
