import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { simulateOrderProfitability } from "@/lib/manufacturing/profit-simulator";
import { requireApiPermission } from "@/lib/access";

const schema = z.object({
  metalOwnership: z.enum(["COMPANY_OWNED", "CUSTOMER_OWNED"]),
  quantity: z.number().int().min(1).max(10000),
  targetNetWeightG: z.number().positive(),
  purityPct: z.number().positive().max(100),
  goldRate24kPerGram: z.number().positive(),
  stoneWeightG: z.number().min(0).optional(),
  stoneCostPerPiece: z.number().min(0).optional(),
  labourChargeType: z.enum(["PER_GRAM", "PER_PIECE", "FIXED"]),
  labourChargeVal: z.number().min(0),
  expectedWastagePct: z.number().min(0).max(25),
  expectedRecoveryPct: z.number().min(0).max(100),
  additionalExpensesPerPiece: z.number().min(0).optional(),
  quotedMakingChargePerGram: z.number().min(0),
  quotedStoneChargePerPiece: z.number().min(0).optional(),
  gstPct: z.number().min(0).max(28).optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing module is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "workshop.gold_ledger.view");
  if (permissionDenied) return permissionDenied;

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = simulateOrderProfitability(parsed.data);
  return NextResponse.json({ simulation: result });
}
