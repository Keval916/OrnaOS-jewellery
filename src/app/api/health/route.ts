import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - started;
    return NextResponse.json({
      ok: true,
      dbConnected: true,
      dbLatencyMs,
      status: dbLatencyMs > 1500 ? "DEGRADED" : "HEALTHY",
    });
  } catch (err) {
    // Log internally only; never expose DB hosts, credentials, or schema errors publicly.
    console.error("Health check DB failure:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { ok: false, dbConnected: false, status: "UNAVAILABLE", error: "Database service unavailable" },
      { status: 503 }
    );
  }
}
