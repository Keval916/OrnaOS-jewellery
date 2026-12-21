import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { geminiSynthesizeSpeech, isGeminiConfigured } from "@/lib/ai/gemini";
import { requireApiPermission } from "@/lib/access";

const schema = z.object({
  text: z.string().min(1).max(600),
  voiceName: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.user.aiEnabled) {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "AI_VOICE") || !hasAiFeatureAccess(session.user, "AI_VOICE_OUTPUT")) {
    return NextResponse.json({ error: "AI voice output is not included in this license" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.voice.use");
  if (permissionDenied) return permissionDenied;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid text (1-600 chars) is required" }, { status: 400 });
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json({ fallback: true, reason: "GEMINI_API_KEY not configured" }, { status: 200 });
  }

  const tts = await geminiSynthesizeSpeech(parsed.data.text, parsed.data.voiceName);
  if (!tts.ok || !tts.audioBuffer) {
    return NextResponse.json({ fallback: true, reason: tts.error || "Gemini TTS unavailable" }, { status: 200 });
  }

  return new NextResponse(new Uint8Array(tts.audioBuffer), {
    status: 200,
    headers: {
      "Content-Type": tts.mimeType || "audio/wav",
      "Cache-Control": "no-store",
      "X-TTS-Model": tts.modelUsed || "gemini",
      "X-TTS-Voice": tts.voiceUsed || "Aoede",
    },
  });
}
