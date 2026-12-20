import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const BACKUP_ROOT = path.resolve(process.cwd(), "backups");

export async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export async function saveUploadedFile(
  companyId: string,
  subdir: "products" | "documents" | "designs" | "branding",
  originalName: string,
  buf: Buffer
): Promise<{ relativePath: string; absolutePath: string; fileHash: string }> {
  const safeCompany = companyId.replace(/[^a-zA-Z0-9_-]/g, "");
  const ext = path.extname(originalName).toLowerCase() || ".bin";
  const fileHash = sha256Buffer(buf);
  const fileName = `${Date.now()}-${fileHash.slice(0, 12)}${ext}`;
  const targetDir = path.join(UPLOAD_ROOT, safeCompany, subdir);
  await ensureDir(targetDir);
  const absolutePath = path.join(targetDir, fileName);
  await fs.writeFile(absolutePath, buf);
  const relativePath = `/api/files/${safeCompany}/${subdir}/${fileName}`;
  return { relativePath, absolutePath, fileHash };
}

export function resolveSafeUploadPath(segments: string[]): string | null {
  const resolved = path.resolve(UPLOAD_ROOT, ...segments);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return null;
  return resolved;
}

export function getBackupRoot(): string {
  return BACKUP_ROOT;
}
