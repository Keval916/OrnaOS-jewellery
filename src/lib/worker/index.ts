import { prisma } from "@/lib/prisma";
import { runCompanyAutomations } from "@/lib/worker/engine";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes

async function tick() {
  try {
    const companies = await prisma.company.findMany({ select: { id: true, name: true } });
    for (const c of companies) {
      const res = await runCompanyAutomations(c.id);
      const ran = res.filter((r) => r.status === "SUCCESS").length;
      if (ran > 0) {
        console.log(`[OrnaOS Worker] ${c.name}: executed ${ran} automation rule(s) at ${new Date().toISOString()}`);
      }
    }
  } catch (err) {
    console.error("[OrnaOS Worker] Tick error:", err);
  }
}

console.log("[OrnaOS Worker] Background automation engine started.");
void tick();
setInterval(() => void tick(), POLL_INTERVAL_MS);
