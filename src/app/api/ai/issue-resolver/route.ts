import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { resolveAiIssues, runAiIssueDiagnostics } from "@/lib/ai/issue-resolver";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const report = await runAiIssueDiagnostics(session.user.companyId);
  return NextResponse.json(report);
}

const resolveSchema = z.object({
  issueIds: z.array(z.string()).optional(),
  createAlertsForManual: z.boolean().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    session.user.role !== "OWNER" &&
    session.user.role !== "SUPERADMIN" &&
    session.user.role !== "MANAGER" &&
    !session.user.canApproveSensitive
  ) {
    return NextResponse.json(
      { error: "Owner, Manager, or Approver access is required to auto-resolve issues." },
      { status: 403 }
    );
  }

  const parsed = resolveSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = await resolveAiIssues({
    companyId: session.user.companyId,
    userId: session.user.id,
    userName: session.user.name || "Owner",
    issueIds: parsed.data.issueIds,
    createAlertsForManual: parsed.data.createAlertsForManual ?? true,
  });

  return NextResponse.json(result);
}
