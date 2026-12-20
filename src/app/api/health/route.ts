import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, dbConnected: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, dbConnected: false, error: err instanceof Error ? err.message : "Database unreachable" },
      { status: 503 }
    );
  }
}
