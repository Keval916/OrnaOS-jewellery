import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEFAULT_AUTOMATION_RULES } from "@/lib/bootstrap";
import { runCompanyAutomations } from "@/lib/worker/engine";

// The local worker process (npm run worker) never runs on Vercel, so Vercel Cron calls this
// route instead. Vercel sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companies = await prisma.company.findMany({ select: { id: true, name: true } });
  const results: Array<{ company: string; ran?: number; error?: string }> = [];

  for (const company of companies) {
    try {
      // Companies created before a rule existed were never seeded with it; add any missing rules.
      for (const rule of DEFAULT_AUTOMATION_RULES) {
        await prisma.automationSetting.upsert({
          where: { companyId_ruleKey: { companyId: company.id, ruleKey: rule.ruleKey } },
          update: {},
          create: {
            companyId: company.id,
            ruleKey: rule.ruleKey,
            label: rule.label,
            description: rule.description,
            cronHint: rule.cronHint,
            isEnabled: true,
          },
        });
      }
      const res = await runCompanyAutomations(company.id);
      results.push({ company: company.name, ran: res.filter((r) => r.status === "SUCCESS").length });
    } catch (err) {
      results.push({ company: company.name, error: err instanceof Error ? err.message : "failed" });
    }
  }

  return NextResponse.json({ ok: true, runAt: new Date().toISOString(), results });
}
