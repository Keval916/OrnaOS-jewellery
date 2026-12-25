import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildDoubleEntryTallyXml } from "@/lib/ornabooks/tally-engine";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized role" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const vouchers = await prisma.ornaVoucher.findMany({
    where: { companyId, status: "APPROVED" },
    orderBy: { voucherDate: "asc" },
  });

  const xml = buildDoubleEntryTallyXml(
    session.user.companyName,
    vouchers.map((v) => ({
      id: v.id,
      voucherNo: v.voucherNo,
      voucherType: v.voucherType,
      sourceType: v.sourceType,
      partyName: v.partyName,
      amountINR: v.amountINR.toString(),
      gstAmountINR: v.gstAmountINR.toString(),
      goldFineG: v.goldFineG.toString(),
      stoneCarat: v.stoneCarat.toString(),
      narration: v.narration,
      status: v.status,
      voucherDate: v.voucherDate,
    })),
  );

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="OrnaBooks_Tally_Export_${new Date().toISOString().slice(0, 10)}.xml"`,
    },
  });
}

/**
 * Preview-only safe Tally XML importer (does not overwrite posted books automatically).
 */
export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized role" }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as { xmlContent?: string };
  const xml = String(body.xmlContent || "");
  if (!xml.includes("<VOUCHER")) {
    return NextResponse.json({ error: "Invalid Tally XML — no <VOUCHER> entries found." }, { status: 400 });
  }
  const blocks = xml.match(/<VOUCHER[\s\S]*?<\/VOUCHER>/gi) ?? [];
  const preview = blocks.slice(0, 50).map((b, i) => ({
    index: i + 1,
    voucherNo: b.match(/<VOUCHERNUMBER>(.*?)<\/VOUCHERNUMBER>/i)?.[1] ?? "—",
    voucherType: b.match(/<VOUCHERTYPENAME>(.*?)<\/VOUCHERTYPENAME>/i)?.[1] ?? "Journal",
    partyName: b.match(/<PARTYLEDGERNAME>(.*?)<\/PARTYLEDGERNAME>/i)?.[1] ?? "—",
    date: b.match(/<DATE>(.*?)<\/DATE>/i)?.[1] ?? "—",
    amount: b.match(/<AMOUNT>-?([\d.]+)<\/AMOUNT>/i)?.[1] ?? "0.00",
  }));
  return NextResponse.json({
    ok: true,
    count: blocks.length,
    preview,
    notice: "Preview only — always verify Tally XML in a staging company before committing live accounting entries.",
  });
}
