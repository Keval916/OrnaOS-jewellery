import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { requireApiPermission } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export type HardwareGuard =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getActiveSession>>> }
  | { ok: false; response: NextResponse };

/**
 * Shared guard for SmartWeigh routes: signed-in user, a licensed module (Showroom or Workshop),
 * and at least one of the listed permissions.
 */
export async function hardwareGuard(...keys: string[]): Promise<HardwareGuard> {
  const session = await getActiveSession();
  if (!session) return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const licensed = hasModuleAccess(session.user, "SHOWROOM") || hasModuleAccess(session.user, "MANUFACTURING");
  if (!licensed) {
    return { ok: false, response: NextResponse.json({ error: "SmartWeigh is not included in this license" }, { status: 403 }) };
  }
  const denied = requireApiPermission(session, ...keys);
  if (denied) return { ok: false, response: denied };
  return { ok: true, session };
}

/** Records a hardware event (connect, calibration, print, override) separately from the general audit log. */
export async function logDeviceEvent(
  companyId: string,
  event: string,
  detail: Record<string, unknown>,
  deviceId?: string | null,
  userId?: string | null,
) {
  await prisma.deviceAuditLog.create({
    data: { companyId, deviceId: deviceId ?? null, userId: userId ?? null, event, detail: detail as object },
  });
}

export function bad(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...(extra || {}) }, { status });
}
