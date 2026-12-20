import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({ language: z.enum(["en", "gu", "hi"]) });

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid language" }, { status: 400 });

  await prisma.user.update({
    where: { id: session.user.id },
    data: { preferredLanguage: parsed.data.language },
  });

  return NextResponse.json({ ok: true, language: parsed.data.language });
}
