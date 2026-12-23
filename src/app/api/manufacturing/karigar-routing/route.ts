import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { writeAuditLog } from "@/lib/ledger";

async function rankForStage(companyId: string, stageKey: string) {
  const [karigars, logs] = await Promise.all([
    prisma.karigar.findMany({ where: { companyId, isActive: true }, include: { jobCards: { where: { currentStage: { not: "COMPLETED" } }, select: { id: true } } } }),
    prisma.jobCardStageLog.findMany({ where: { toStage: stageKey, karigarId: { not: null }, jobCard: { companyId } }, select: { karigarId: true, incomingWtG: true, scrapWtG: true } }),
  ]);
  return karigars.map((karigar) => {
    const rows = logs.filter((row) => row.karigarId === karigar.id && D(row.incomingWtG).gt(0));
    const incoming = rows.reduce((sum, row) => sum.plus(D(row.incomingWtG)), D(0));
    const scrap = rows.reduce((sum, row) => sum.plus(D(row.scrapWtG)), D(0));
    const scrapPct = incoming.gt(0) ? scrap.div(incoming).mul(100).toNumber() : null;
    const active = karigar.jobCards.length;
    const capacityScore = Math.max(0, 1 - active / Math.max(1, karigar.maxConcurrentJobs));
    const specialty = `${karigar.karigarType} ${karigar.specialty}`.toLowerCase();
    const stageWords: Record<string, string[]> = { CASTING: ["cast"], STONE_SETTING: ["setting", "stone", "kundan", "meena"], POLISHING: ["polish", "finish"], FILING: ["filing", "making"], QUALITY_CHECK: ["qc", "quality"] };
    const specialtyMatch = (stageWords[stageKey] ?? [stageKey.toLowerCase()]).some((word) => specialty.includes(word));
    const qualityScore = scrapPct === null ? null : Math.max(0, 100 - Math.min(100, scrapPct * 10));
    const historyConfidence = Math.min(1, rows.length / 8);
    const score = qualityScore === null ? (specialtyMatch ? 35 : 20) + capacityScore * 40 : qualityScore * 0.7 + Math.min(100, rows.length * 5) * 0.2 + capacityScore * 10;
    return { id: karigar.id, name: karigar.name, code: karigar.code, stageKey, completedStageJobs: rows.length, scrapPct: scrapPct === null ? null : Number(scrapPct.toFixed(2)), activeJobs: active, capacity: karigar.maxConcurrentJobs, specialtyMatch, confidence: Number((historyConfidence * 100).toFixed(0)), score: Number(score.toFixed(2)), reason: rows.length ? `${rows.length} completed ${stageKey.replace(/_/g, " ")} stage(s), ${scrapPct?.toFixed(2)}% recorded stage scrap, ${active}/${karigar.maxConcurrentJobs} active jobs.` : `${specialtyMatch ? "Specialty matches this process; " : "No recorded process history; "}${active}/${karigar.maxConcurrentJobs} active jobs. Low confidence until this stage has measured history.` };
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") || !["OWNER", "SUPERADMIN", "MANAGER", "SUPERVISOR"].includes(session.user.role)) return NextResponse.json({ error: "Manufacturing manager access is required" }, { status: 403 });
  const jobCardId = new URL(req.url).searchParams.get("jobCardId") || "";
  const job = await prisma.jobCard.findFirst({ where: { id: jobCardId, companyId: session.user.companyId }, select: { id: true, jobCardNo: true, currentStage: true, karigarId: true } });
  if (!job) return NextResponse.json({ error: "Job card not found" }, { status: 404 });
  return NextResponse.json({ job, candidates: await rankForStage(session.user.companyId, job.currentStage) });
}

const routeSchema = z.object({ jobCardId: z.string() });
export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") || !["OWNER", "SUPERADMIN", "MANAGER", "SUPERVISOR"].includes(session.user.role)) return NextResponse.json({ error: "Manufacturing manager access is required" }, { status: 403 });
  const parsed = routeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const companyId = session.user.companyId;
  const job = await prisma.jobCard.findFirst({ where: { id: parsed.data.jobCardId, companyId, currentStage: { not: "COMPLETED" } }, select: { id: true, jobCardNo: true, currentStage: true } });
  if (!job) return NextResponse.json({ error: "Active job card not found" }, { status: 404 });
  const best = (await rankForStage(companyId, job.currentStage))[0];
  if (!best) return NextResponse.json({ error: "No active karigars are available" }, { status: 409 });
  const assigned = await prisma.$transaction(async (tx) => {
    await tx.jobCard.update({ where: { id: job.id }, data: { karigarId: best.id } });
    const route = await tx.karigarRouteAssignment.create({ data: { companyId, jobCardId: job.id, karigarId: best.id, stageKey: job.currentStage, score: best.score.toFixed(3), reason: best.reason, createdBy: session.user.name || "Owner" } });
    return { route, karigar: best };
  });
  await writeAuditLog(prisma, { companyId, userId: session.user.id, action: "AUTO_ROUTE_KARIGAR", entityType: "JobCard", entityId: job.id, summary: `Assigned ${job.jobCardNo} (${job.currentStage}) to ${best.name}: ${best.reason}` });
  return NextResponse.json({ assignment: assigned }, { status: 201 });
}
