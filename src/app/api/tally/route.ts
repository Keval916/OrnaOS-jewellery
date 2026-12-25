import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getActiveSession, hasTallyAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import {
  ACCOUNT_GROUPS,
  DEFAULT_ACCOUNTS,
  TALLY_VOUCHER_TYPES,
  buildPaymentLines,
  buildPurchaseLines,
  buildReceiptLines,
  buildSalesLines,
  ledgerStatement,
  trialBalance,
  validateVoucherLines,
  type AccountGroup,
  type DraftLine,
  type TallyVoucherType,
} from "@/lib/tally/books";

/** Books are append-only: vouchers are never edited or deleted here. A mistake is corrected by a new voucher. */

const VOUCHER_PREFIX: Record<TallyVoucherType, string> = { PAYMENT: "PMT", RECEIPT: "RCT", SALES: "SAL", PURCHASE: "PUR" };

async function guard() {
  const session = await getActiveSession();
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  if (!hasTallyAccess(session.user)) {
    return { error: NextResponse.json({ error: "Tally books are not enabled for this company" }, { status: 403 }) } as const;
  }
  return { session } as const;
}

async function ensureDefaultAccounts(companyId: string) {
  await prisma.ledgerAccount.createMany({
    data: DEFAULT_ACCOUNTS.map((a) => ({ companyId, code: a.code, name: a.name, group: a.group })),
    skipDuplicates: true,
  });
}

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export async function GET(req: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const companyId = g.session.user.companyId;
  await ensureDefaultAccounts(companyId);

  const accountId = new URL(req.url).searchParams.get("accountId");
  const [company, accounts, vouchers, sums, customers, suppliers] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } }),
    prisma.ledgerAccount.findMany({ where: { companyId }, orderBy: [{ group: "asc" }, { name: "asc" }] }),
    prisma.voucher.findMany({
      where: { companyId },
      include: { lines: { include: { account: { select: { name: true } } } } },
      orderBy: [{ voucherDate: "desc" }, { voucherNo: "desc" }],
      take: 300,
    }),
    // Trial balance uses database totals, so it covers every voucher, not just the latest 300.
    prisma.voucherLine.groupBy({ by: ["accountId"], where: { voucher: { companyId } }, _sum: { debit: true, credit: true } }),
    prisma.customer.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { companyId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const trial = trialBalance(
    accounts.map((a) => ({ id: a.id, code: a.code, name: a.name, group: a.group as AccountGroup, openingBalance: a.openingBalance.toString() })),
    sums.map((s) => ({ accountId: s.accountId, dr: (s._sum.debit ?? 0).toString(), cr: (s._sum.credit ?? 0).toString() }))
  );

  let statement: null | {
    account: { id: string; code: string; name: string; group: string };
    rows: ReturnType<typeof ledgerStatement>["rows"];
    closing: string;
    closingSide: "Dr" | "Cr" | "Nil";
  } = null;
  if (accountId) {
    const account = accounts.find((a) => a.id === accountId);
    if (!account) return NextResponse.json({ error: "Ledger not found" }, { status: 404 });
    const entries = await prisma.voucherLine.findMany({
      where: { accountId, voucher: { companyId } },
      include: { voucher: { select: { voucherNo: true, voucherDate: true, voucherType: true, narration: true } } },
      orderBy: [{ voucher: { voucherDate: "asc" } }, { voucher: { voucherNo: "asc" } }],
    });
    const run = ledgerStatement(
      account.openingBalance.toString(),
      entries.map((e) => ({
        date: e.voucher.voucherDate.toISOString().slice(0, 10),
        voucherNo: e.voucher.voucherNo,
        narration: [e.voucher.voucherType, e.voucher.narration].filter(Boolean).join(" • "),
        dr: e.debit.toString(),
        cr: e.credit.toString(),
      }))
    );
    statement = { account: { id: account.id, code: account.code, name: account.name, group: account.group }, rows: run.rows, closing: run.closing, closingSide: run.closingSide };
  }

  return NextResponse.json({
    defaultGstPct: Number(company?.defaultGstPct ?? 3),
    accounts: accounts.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      group: a.group,
      openingBalance: a.openingBalance.toFixed(2),
      customerId: a.customerId,
      supplierId: a.supplierId,
    })),
    vouchers: vouchers.map((v) => ({
      id: v.id,
      voucherType: v.voucherType,
      voucherNo: v.voucherNo,
      voucherDate: v.voucherDate.toISOString().slice(0, 10),
      narration: v.narration,
      totalAmount: v.totalAmount.toFixed(2),
      lines: v.lines.map((l) => ({ accountId: l.accountId, accountName: l.account.name, debit: l.debit.toFixed(2), credit: l.credit.toFixed(2) })),
    })),
    voucherListLimit: 300,
    trial,
    statement,
    customers,
    suppliers,
  });
}

const partySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("CUSTOMER"), id: z.string().min(1) }),
  z.object({ kind: z.literal("SUPPLIER"), id: z.string().min(1) }),
  z.object({
    kind: z.literal("NEW_LEDGER"),
    name: z.string().trim().min(2).max(120),
    group: z.enum(["DEBTORS", "CREDITORS", "EXPENSE", "OTHER"]),
  }),
]);

const tallyActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_VOUCHER"),
    type: z.enum(TALLY_VOUCHER_TYPES),
    voucherDate: dateOnly,
    narration: z.string().trim().max(300).optional().nullable(),
    party: partySchema,
    amount: z.number().min(0).max(1e10).optional(),
    goods: z.number().min(0).max(1e10).optional(),
    making: z.number().min(0).max(1e10).optional(),
    gstPct: z.number().min(0).max(28).optional(),
    cashOrBank: z.enum(["CASH", "BANK"]).optional(),
  }),
  z.object({
    action: z.literal("CREATE_LEDGER"),
    name: z.string().trim().min(2).max(120),
    group: z.enum(ACCOUNT_GROUPS),
    openingBalance: z.number().min(-1e10).max(1e10).optional(),
  }),
]);

/** Finds or creates the ledger that belongs to a customer, supplier or new party. */
async function resolvePartyAccount(
  tx: Prisma.TransactionClient,
  companyId: string,
  party: z.infer<typeof partySchema>
) {
  if (party.kind === "CUSTOMER") {
    const customer = await tx.customer.findFirst({ where: { id: party.id, companyId }, select: { id: true, name: true } });
    if (!customer) throw new Error("Customer not found");
    const code = `CUST:${customer.id}`;
    return tx.ledgerAccount.upsert({
      where: { companyId_code: { companyId, code } },
      update: { name: customer.name },
      create: { companyId, code, name: customer.name, group: "DEBTORS", customerId: customer.id },
    });
  }
  if (party.kind === "SUPPLIER") {
    const supplier = await tx.supplier.findFirst({ where: { id: party.id, companyId }, select: { id: true, name: true } });
    if (!supplier) throw new Error("Supplier not found");
    const code = `SUP:${supplier.id}`;
    return tx.ledgerAccount.upsert({
      where: { companyId_code: { companyId, code } },
      update: { name: supplier.name },
      create: { companyId, code, name: supplier.name, group: "CREDITORS", supplierId: supplier.id },
    });
  }
  const code = `LED:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return tx.ledgerAccount.create({ data: { companyId, code, name: party.name, group: party.group } });
}

export async function POST(req: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const { session } = g;
  const companyId = session.user.companyId;

  const parsed = tallyActionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const d = parsed.data;
  await ensureDefaultAccounts(companyId);

  try {
    if (d.action === "CREATE_LEDGER") {
      const code = `LED:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      const account = await prisma.ledgerAccount.create({
        data: { companyId, code, name: d.name, group: d.group, openingBalance: (d.openingBalance ?? 0).toFixed(2) },
      });
      return NextResponse.json({ account });
    }

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } });
    const voucherDate = new Date(`${d.voucherDate}T00:00:00.000Z`);
    if (Number.isNaN(voucherDate.getTime())) return NextResponse.json({ error: "Voucher date is not a real date" }, { status: 400 });

    const voucher = await prisma.$transaction(async (tx) => {
      const partyAccount = await resolvePartyAccount(tx, companyId, d.party);
      const byCode = async (code: string) => {
        const acc = await tx.ledgerAccount.findFirst({ where: { companyId, code } });
        if (!acc) throw new Error(`Default ledger ${code} is missing`);
        return acc.id;
      };

      let draft: DraftLine[];
      if (d.type === "SALES") {
        const built = buildSalesLines({
          partyAccountId: partyAccount.id,
          salesAccountId: await byCode("SALES"),
          makingAccountId: await byCode("MAKING"),
          gstOutAccountId: await byCode("GST_OUT"),
          goods: d.goods ?? 0,
          making: d.making ?? 0,
          gstPct: d.gstPct ?? Number(company?.defaultGstPct ?? 3),
        });
        draft = built.lines;
      } else if (d.type === "PURCHASE") {
        if (d.amount === undefined) throw new Error("Purchase amount is required");
        draft = buildPurchaseLines({
          partyAccountId: partyAccount.id,
          purchaseAccountId: await byCode("PURCHASE"),
          gstInAccountId: await byCode("GST_IN"),
          amount: d.amount,
          gstPct: d.gstPct ?? Number(company?.defaultGstPct ?? 3),
        }).lines;
      } else if (d.type === "PAYMENT") {
        if (d.amount === undefined) throw new Error("Payment amount is required");
        if (!d.cashOrBank) throw new Error("Choose Cash or Bank");
        draft = buildPaymentLines({ partyAccountId: partyAccount.id, paidFromAccountId: await byCode(d.cashOrBank), amount: d.amount }).lines;
      } else {
        if (d.amount === undefined) throw new Error("Receipt amount is required");
        if (!d.cashOrBank) throw new Error("Choose Cash or Bank");
        draft = buildReceiptLines({ partyAccountId: partyAccount.id, paidToAccountId: await byCode(d.cashOrBank), amount: d.amount }).lines;
      }

      const { lines, total } = validateVoucherLines(draft);
      const count = await tx.voucher.count({ where: { companyId, voucherType: d.type } });
      const voucherNo = `${VOUCHER_PREFIX[d.type]}-${String(count + 1).padStart(4, "0")}`;
      const created = await tx.voucher.create({
        data: {
          companyId,
          voucherType: d.type,
          voucherNo,
          voucherDate,
          narration: d.narration || null,
          totalAmount: total,
          createdById: session.user.id,
          lines: { create: lines.map((l) => ({ accountId: l.accountId, debit: l.dr, credit: l.cr })) },
        },
      });
      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: "TALLY_VOUCHER_CREATE",
        entityType: "Voucher",
        entityId: created.id,
        summary: `Created ${voucherNo} (${d.type}) for ₹${total}`,
      });
      return created;
    });
    return NextResponse.json({ voucher });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") return NextResponse.json({ error: "Voucher number clash. Please save again." }, { status: 409 });
    const message = err instanceof Error ? err.message : "Could not save voucher";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
