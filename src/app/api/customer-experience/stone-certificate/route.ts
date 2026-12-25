import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runLocalOcr } from "@/lib/ai/ocr";

function extractGrades(text: string) {
  const one = (regex: RegExp) => text.match(regex)?.[1]?.trim().toUpperCase() ?? null;
  const certificateNo = one(/(?:report|certificate|cert)\s*(?:no\.?|number|#)\s*[:#-]?\s*([A-Z0-9-]{5,30})/i);
  const caratRaw = one(/(?:carat|weight|ct)\s*[:#-]?\s*(\d{1,2}(?:\.\d{1,3})?)/i);
  const colorGrade = one(/(?:color|colour)\s*[:#-]?\s*([D-Z])\b/i);
  const clarityGrade = one(/(?:clarity)\s*[:#-]?\s*(FL|IF|VVS\s?[12]|VS\s?[12]|SI\s?[12]|I\s?[123])/i)?.replace(/\s+/g, "");
  const cutGrade = one(/(?:cut)\s*[:#-]?\s*(EXCELLENT|VERY\s+GOOD|GOOD|FAIR|POOR)/i)?.replace(/\s+/g, " ");
  const shape = one(/(?:shape|shape\s*&\s*cut)\s*[:#-]?\s*(ROUND|OVAL|PEAR|PRINCESS|EMERALD|CUSHION|RADIANT|ASSCHER|MARQUISE|HEART)/i);
  const labName = text.match(/\b(GIA|IGI|HRD|SGL|GSI|AGS)\b/i)?.[1]?.toUpperCase() ?? null;
  const carat = caratRaw && Number.isFinite(Number(caratRaw)) ? Number(caratRaw) : null;
  return { labName, certificateNo, carat, colorGrade, clarityGrade, cutGrade, shape };
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || !session.user.aiEnabled || !hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION")) return NextResponse.json({ error: "Showroom and AI Vision access are required" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  const productId = String(form.get("productId") || "");
  if (!(file instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) return NextResponse.json({ error: "Choose a JPG, PNG or WebP certificate image." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Certificate image must be 5 MB or smaller." }, { status: 413 });
  const companyId = session.user.companyId;
  const product = await prisma.product.findFirst({ where: { id: productId, companyId }, select: { id: true } });
  if (!product) return NextResponse.json({ error: "Product not found in this company" }, { status: 404 });
  const imageData = Buffer.from(await file.arrayBuffer());
  const ocr = await runLocalOcr(imageData);
  if (!ocr.text.trim()) return NextResponse.json({ error: "No readable text found. Try a sharp, front-facing photo with the certificate filling the frame." }, { status: 422 });
  const fields = extractGrades(ocr.text);
  const certificate = await prisma.stoneCertificate.create({ data: { companyId, productId, ...fields, rawOcrText: ocr.text.slice(0, 20000), imageData, ocrConfidence: ocr.confidence, createdBy: session.user.name || "Staff" } });
  return NextResponse.json({ certificate: { id: certificate.id, ...fields, ocrConfidence: certificate.ocrConfidence, verifiedAt: null }, rawOcrText: certificate.rawOcrText }, { status: 201 });
}

const verifySchema = z.object({ action: z.literal("VERIFY"), certificateId: z.string(), labName: z.string().trim().max(80).nullable(), certificateNo: z.string().trim().max(80).nullable(), carat: z.number().positive().max(100).nullable(), colorGrade: z.string().trim().max(20).nullable(), clarityGrade: z.string().trim().max(20).nullable(), cutGrade: z.string().trim().max(40).nullable(), shape: z.string().trim().max(40).nullable() });

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || !["OWNER", "SUPERADMIN", "MANAGER"].includes(session.user.role)) return NextResponse.json({ error: "Owner or Manager access is required" }, { status: 403 });
  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { action: _action, certificateId, ...fields } = parsed.data;
  const found = await prisma.stoneCertificate.findFirst({ where: { id: certificateId, companyId: session.user.companyId }, select: { id: true } });
  if (!found) return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  const certificate = await prisma.stoneCertificate.update({ where: { id: found.id }, data: { ...fields, carat: fields.carat === null ? null : fields.carat.toFixed(3), verifiedBy: session.user.name || "Owner", verifiedAt: new Date() }, select: { id: true, productId: true, labName: true, certificateNo: true, carat: true, colorGrade: true, clarityGrade: true, cutGrade: true, shape: true, verifiedAt: true } });
  return NextResponse.json({ certificate });
}
