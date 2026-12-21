import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { getVisionStatus, runRoboflowInference } from "@/lib/vision/roboflow";
import { requireApiPermission } from "@/lib/access";

const inferenceSchema = z.object({
  task: z.enum(["classification", "component_detection", "quality_inspection", "tray_counting"]),
  imageBase64: z.string().min(20).max(12 * 1024 * 1024),
  minConfidence: z.number().min(0.1).max(0.99).optional(),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.user.aiEnabled || !hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) {
    return NextResponse.json({ error: "AI Computer Vision is not licensed or enabled for this company" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.vision.use", "workshop.quality.view");
  if (permissionDenied) return permissionDenied;
  return NextResponse.json(getVisionStatus());
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.user.aiEnabled || !hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) {
    return NextResponse.json({ error: "AI Computer Vision is not licensed or enabled for this company" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.vision.use", "workshop.quality.run");
  if (permissionDenied) return permissionDenied;

  const parsed = inferenceSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = await runRoboflowInference(parsed.data);
  return NextResponse.json(result, { status: result.ok ? 200 : 200 });
}
