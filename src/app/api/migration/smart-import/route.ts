import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getActiveSession } from "@/lib/auth";
import {
  applyApprovedFixesAndValidate,
  inspectWorkbookRowByRow,
  parseAnyFileToSheets,
} from "@/lib/migration/smart-assist";

/**
 * AI-Assisted One-Click Smart Importer (Tally XML, Raw Excel .xlsx, CSV)
 * - mode=ANALYZE_STREAM: Streams real NDJSON row-by-row inspection events live to the UI,
 *   ending with a `result` event containing exact proposals, human-review issues & `autoImportReady`.
 * - mode=ANALYZE: Non-streaming JSON equivalent (for API callers & tests).
 * - mode=APPLY_AND_VERIFY: Applies ONLY user-approved fix IDs & runs strict All-or-Nothing validator.
 *   Returns base64 verified .xlsx ready to pass directly into /api/migration/workbook (COMMIT).
 */
export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden: Owner or Superadmin access required." }, { status: 403 });
  }

  const fd = await req.formData().catch(() => null);
  const file = fd?.get("file");
  const mode = String(fd?.get("mode") || "ANALYZE").toUpperCase();
  const approvedRaw = String(fd?.get("approvedFixIds") || "[]");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please upload a valid .xml (Tally), .xlsx (Excel), or .csv file." }, { status: 400 });
  }
  if (!/\.(xml|xlsx|csv)$/i.test(file.name)) {
    return NextResponse.json({ error: "Supported formats: .xml (Tally), .xlsx (Excel), .csv." }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File exceeds 10 MB limit." }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buf).digest("hex").slice(0, 16);

  let sheets;
  try {
    sheets = await parseAnyFileToSheets(file.name, buf);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not parse uploaded file." }, { status: 400 });
  }
  if (!sheets.length || sheets.every((s) => s.rows.length === 0)) {
    return NextResponse.json({ error: "No valid sheets or entries found in the uploaded file." }, { status: 400 });
  }

  if (mode === "ANALYZE_STREAM") {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        try {
          const audit = await inspectWorkbookRowByRow(sheets, (evt) => send(evt));
          let verifiedWorkbookBase64: string | null = null;
          if (audit.autoImportReady) {
            const clean = await applyApprovedFixesAndValidate(audit.normalizedSheets, [], []);
            if (clean.validation.strictPassed) {
              verifiedWorkbookBase64 = clean.buffer.toString("base64");
            }
          }
          send({
            type: "result",
            mode: "ANALYZE_STREAM",
            fileName: file.name,
            checksum,
            detectedSheets: audit.normalizedSheets.map((s) => ({ name: s.name, rowCount: s.rows.length })),
            headerMappings: audit.headerMappings,
            totalSheets: audit.totalSheets,
            totalRows: audit.totalRows,
            okRows: audit.okRows,
            fixProposedRows: audit.fixProposedRows,
            issueRows: audit.issueRows,
            formattingFixes: audit.formattingFixes,
            calculationFixes: audit.calculationFixes,
            humanReviewIssues: audit.humanReviewIssues,
            crossChecks: audit.crossChecks,
            autoImportReady: audit.autoImportReady && verifiedWorkbookBase64 !== null,
            verdictMessage: audit.verdictMessage,
            strictPassed: audit.validation.strictPassed,
            rejectedCount: audit.validation.rejectedCount,
            controlMismatches: audit.validation.controlMismatches,
            errors: audit.validation.errors.slice(0, 100),
            totals: audit.validation.totals,
            verifiedWorkbookBase64,
          });
        } catch (err) {
          send({ type: "error", error: err instanceof Error ? err.message : "Inspection failed." });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const audit = await inspectWorkbookRowByRow(sheets);
  const allProposals = [...audit.formattingFixes, ...audit.calculationFixes];

  if (mode === "ANALYZE") {
    let verifiedWorkbookBase64: string | null = null;
    if (audit.autoImportReady) {
      const clean = await applyApprovedFixesAndValidate(audit.normalizedSheets, [], []);
      if (clean.validation.strictPassed) verifiedWorkbookBase64 = clean.buffer.toString("base64");
    }
    return NextResponse.json({
      mode: "ANALYZE",
      fileName: file.name,
      checksum,
      detectedSheets: audit.normalizedSheets.map((s) => ({ name: s.name, rowCount: s.rows.length })),
      headerMappings: audit.headerMappings,
      totalSheets: audit.totalSheets,
      totalRows: audit.totalRows,
      okRows: audit.okRows,
      fixProposedRows: audit.fixProposedRows,
      issueRows: audit.issueRows,
      formattingFixes: audit.formattingFixes,
      calculationFixes: audit.calculationFixes,
      humanReviewIssues: audit.humanReviewIssues,
      crossChecks: audit.crossChecks,
      autoImportReady: audit.autoImportReady && verifiedWorkbookBase64 !== null,
      verdictMessage: audit.verdictMessage,
      strictPassed: audit.validation.strictPassed,
      rejectedCount: audit.validation.rejectedCount,
      controlMismatches: audit.validation.controlMismatches,
      errors: audit.validation.errors.slice(0, 100),
      totals: audit.validation.totals,
      verifiedWorkbookBase64,
    });
  }

  let approvedIds: string[] = [];
  try {
    const parsed = JSON.parse(approvedRaw);
    if (Array.isArray(parsed)) approvedIds = parsed.map(String);
  } catch {
    return NextResponse.json({ error: "Invalid approvedFixIds list." }, { status: 400 });
  }

  const applied = await applyApprovedFixesAndValidate(audit.normalizedSheets, allProposals, approvedIds);
  return NextResponse.json({
    mode: "APPLY_AND_VERIFY",
    fileName: file.name,
    checksum,
    appliedCount: applied.appliedCount,
    strictPassed: applied.validation.strictPassed,
    totalRows: applied.validation.totalRows,
    validCount: applied.validation.validCount,
    rejectedCount: applied.validation.rejectedCount,
    controlMismatches: applied.validation.controlMismatches,
    errors: applied.validation.errors.slice(0, 100),
    totals: applied.validation.totals,
    verifiedWorkbookBase64: applied.validation.strictPassed ? applied.buffer.toString("base64") : null,
  });
}
