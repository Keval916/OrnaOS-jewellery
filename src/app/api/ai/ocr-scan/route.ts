import { NextResponse } from "next/server";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { saveUploadedFile } from "@/lib/storage";
import { extractPurchaseDocument, runLocalOcr } from "@/lib/ai/ocr";
import { requireApiPermission } from "@/lib/access";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const permissionDenied = requireApiPermission(session, "ai.vision.use", "showroom.purchases.create");
  if (permissionDenied) return permissionDenied;
  if (!session.user.aiEnabled) {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) {
    return NextResponse.json({ error: "AI document vision is not included in this license" }, { status: 403 });
  }

  const form = await req.formData();
  const file = form.get("file");
  const docType = String(form.get("docType") || "SUPPLIER_INVOICE");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Document image is required" }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const buf = Buffer.from(await file.arrayBuffer());
  const saved = await saveUploadedFile(companyId, "documents", file.name, buf);

  const duplicateDoc = await prisma.scannedDocument.findFirst({
    where: { companyId, fileHash: saved.fileHash },
    orderBy: { createdAt: "desc" },
  });

  const ocr = await runLocalOcr(buf);
  const extracted = await extractPurchaseDocument(ocr.text, ocr.confidence);

  const doc = await prisma.scannedDocument.create({
    data: {
      companyId,
      fileName: file.name,
      filePath: saved.relativePath,
      fileHash: saved.fileHash,
      docType,
      ocrText: ocr.text,
      extractedJson: extracted as never,
      confidence: extracted.overallConfidence,
      status: duplicateDoc ? "DUPLICATE" : "EXTRACTED",
      uploadedBy: session.user.name || "Staff",
    },
  });

  return NextResponse.json({
    document: doc,
    isDuplicate: Boolean(duplicateDoc),
    duplicateInfo: duplicateDoc
      ? `Matches previously uploaded document "${duplicateDoc.fileName}" (${duplicateDoc.createdAt.toISOString().slice(0, 10)})`
      : null,
    extracted,
  });
}
