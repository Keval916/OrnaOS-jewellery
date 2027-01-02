import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Marks the current user offline immediately when they click Sign Out,
 * so Superadmin live status flips from Online -> Offline in real time.
 */
export async function POST() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ ok: true });
  await prisma.user
    .update({
      where: { id: session.user.id },
      data: { lastActiveAt: null },
    })
    .catch(() => undefined);
  return NextResponse.json({ ok: true });
}
