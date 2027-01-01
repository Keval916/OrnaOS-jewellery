import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { canManageSharedMovement, section7ExpectedStatus } from "@/lib/mission-safety";
import { prisma } from "@/lib/prisma";
import {
  allocateFamilyGold,
  checkChangeDeadline,
  checkWeightPromiseBreach,
  computeSmartPairs,
  forecastFinalWeight,
  parseWeightPromise,
  planChainCuts,
  summarizeWaitingIntervals,
} from "@/lib/movement/section7";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageSharedMovement(session.user.role, session.user.enableShowroom, session.user.enableManufacturing,
    hasModuleAccess(session.user, "SHOWROOM"), hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Owner or manager with all enabled module permissions required for shared movement control" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const capabilityKey = searchParams.get("capabilityKey")?.trim() || undefined;

  const records = await prisma.section7Record.findMany({
    where: {
      companyId: session.user.companyId,
      ...(capabilityKey ? { capabilityKey } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ records });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("PROMISE_CHECK"),
    title: z.string().min(2),
    promiseText: z.string().min(2),
    actualWeightG: z.number().min(0),
    entityRef: z.string().optional(),
  }),
  z.object({
    action: z.literal("SMART_PAIRING"),
    title: z.string().min(2),
    targetPairWeightG: z.number().positive(),
    maxSpreadG: z.number().positive(),
    items: z.array(z.object({
      id: z.string().min(1),
      weightG: z.number().positive(),
      sizeSpec: z.string().default("STD"),
      purityPpt: z.number().default(916),
      designCode: z.string().default("D1"),
      finishSpec: z.string().default("GLOSS"),
      ownershipType: z.string().default("COMPANY"),
    })).min(2),
  }),
  z.object({
    action: z.literal("CHAIN_CUT"),
    title: z.string().min(2),
    rollLengthMm: z.number().positive(),
    rollMassG: z.number().positive(),
    rollOwner: z.string().default("COMPANY"),
    cutAllowanceMm: z.number().min(0).default(2),
    cutRequestsMm: z.array(z.object({ id: z.string(), lengthMm: z.number().positive(), owner: z.string().default("COMPANY") })).min(1),
  }),
  z.object({
    action: z.literal("FAMILY_GOLD"),
    title: z.string().min(2),
    verifiedPoolFineG: z.number().positive(),
    childOrders: z.array(z.object({ id: z.string(), requestedFineG: z.number().positive() })).min(1),
  }),
  z.object({
    action: z.literal("WEIGHT_FORECAST"),
    title: z.string().min(2),
    currentWeightG: z.number().positive(),
    historicalRatios: z.array(z.number().positive()),
    budgetMaxWeightG: z.number().positive().optional(),
  }),
  z.object({
    action: z.literal("DEADLINE_CHECK"),
    title: z.string().min(2),
    currentStage: z.string().min(1),
    nextStage: z.string().min(1),
    approvalVersion: z.number().int().min(0),
    specVersion: z.number().int().min(1),
  }),
  z.object({
    action: z.literal("WAITING_TIME"),
    title: z.string().min(2),
    intervals: z.array(z.object({
      kind: z.enum(["ACTIVE", "QUEUE", "APPROVAL", "MATERIAL", "EXTERNAL", "HANDOVER"]),
      startMs: z.number().nullable(),
      endMs: z.number().nullable(),
    })).min(1),
  }),
  z.object({
    action: z.literal("REVIEW_RECORD"),
    id: z.string().min(1),
    status: z.enum(["APPROVED", "REJECTED", "REVERSED"]),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageSharedMovement(session.user.role, session.user.enableShowroom, session.user.enableManufacturing,
    hasModuleAccess(session.user, "SHOWROOM"), hasModuleAccess(session.user, "MANUFACTURING"))) {
    return NextResponse.json({ error: "Owner or manager with all enabled module permissions required for shared movement control" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Section 7 payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const actor = session.user.name || session.user.email || "Staff";
  const d = parsed.data;

  if (d.action === "REVIEW_RECORD") {
    if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
      return NextResponse.json({ error: "Owner or Manager role required to approve/reverse." }, { status: 403 });
    }
    const expected = section7ExpectedStatus(d.status);
    if (!expected) return NextResponse.json({ error: "Invalid transition" }, { status: 400 });
    const changed = await prisma.section7Record.updateMany({
      where: { id: d.id, companyId, status: expected },
      data: {
        status: d.status,
        ...(d.status === "APPROVED" ? { approvedBy: actor, approvedAt: new Date() } : {}),
        ...(d.status === "REVERSED" ? { reversedBy: actor, reversedAt: new Date() } : {}),
      },
    });
    if (changed.count !== 1) return NextResponse.json({ error: "Record unavailable or already reviewed" }, { status: 409 });
    const updated = await prisma.section7Record.findFirst({ where: { id: d.id, companyId } });
    return NextResponse.json({ record: updated });
  }

  let capabilityKey: string = d.action;
  let decision: unknown;
  let title = d.title;
  let entityRef: string | null = null;

  if (d.action === "PROMISE_CHECK") {
    capabilityKey = "PROMISE";
    entityRef = d.entityRef ?? null;
    const parsedPromise = parseWeightPromise(d.promiseText);
    const check = checkWeightPromiseBreach(parsedPromise, d.actualWeightG);
    decision = { parsedPromise, check };
  } else if (d.action === "SMART_PAIRING") {
    capabilityKey = "PAIRING";
    decision = computeSmartPairs(d.items, d.targetPairWeightG, d.maxSpreadG);
  } else if (d.action === "CHAIN_CUT") {
    decision = planChainCuts(d);
  } else if (d.action === "FAMILY_GOLD") {
    decision = allocateFamilyGold(d);
  } else if (d.action === "WEIGHT_FORECAST") {
    decision = forecastFinalWeight(d);
  } else if (d.action === "DEADLINE_CHECK") {
    capabilityKey = "DEADLINE";
    decision = checkChangeDeadline(d);
  } else if (d.action === "WAITING_TIME") {
    capabilityKey = "WAIT_TIME";
    decision = summarizeWaitingIntervals(d.intervals);
  }

  const record = await prisma.section7Record.create({
    data: {
      companyId,
      capabilityKey,
      entityRef,
      title,
      status: "DRAFT",
      inputsJson: d as unknown as Prisma.InputJsonValue,
      decisionJson: decision as Prisma.InputJsonValue,
      assumptionsJson: { deterministicLocalOnly: true, externalAiUsed: false } as Prisma.InputJsonValue,
      createdBy: actor,
    },
  });

  return NextResponse.json({ record, decision }, { status: 201 });
}
