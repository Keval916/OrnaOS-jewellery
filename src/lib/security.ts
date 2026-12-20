/**
 * Centralized cybersecurity helpers for OrnaOS:
 * - Prompt injection detection & input sanitization
 * - Secret redaction for audit logs
 * - Safe CSV/Excel cell sanitization (formula injection defense)
 * - Upload validation (type, size, path traversal defense)
 * - Rate limiter (in-memory sliding window for API protection)
 */

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)/i,
  /system\s*prompt|reveal\s+(?:your\s+)?(?:instructions|api\s*key|secret|password)/i,
  /\b(?:drop\s+table|delete\s+from|truncate\s+table|union\s+select|xp_cmdshell)\b/i,
  /\b(?:override|bypass|disable)\s+(?:license|licence|security|authorization|permission|rbac)\b/i,
  /execute\s+(?:shell|bash|powershell|cmd|os\s+command|sql)/i,
  /<\/?(?:system|assistant|developer|tool_call)>/i,
];

export interface PromptSafetyResult {
  safe: boolean;
  reason?: string;
  sanitized: string;
}

export function inspectPromptSafety(input: string, maxLength = 2000): PromptSafetyResult {
  const trimmed = String(input || "").trim().slice(0, maxLength);
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        safe: false,
        reason: "Request blocked by OrnaOS AI safety policy (suspected prompt injection or privileged override attempt).",
        sanitized: "",
      };
    }
  }
  // Neutralize control characters
  const sanitized = trimmed.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ");
  return { safe: true, sanitized };
}

const SENSITIVE_KEY_REGEX = /password|secret|token|apiKey|api_key|privateKey|private_key|authorization|cookie|credential/i;

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    if (value.startsWith("Bearer ")) return "Bearer [REDACTED]";
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_REGEX.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/**
 * Neutralize spreadsheet formula injection (CWE-1236) when exporting CSV/XLSX.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_DOC_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export function validateUploadFile(
  file: { name: string; type: string; size: number },
  kind: "image" | "document" = "image",
  maxBytes = 10 * 1024 * 1024,
): { ok: true } | { ok: false; error: string } {
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    return { ok: false, error: "Empty or invalid file upload." };
  }
  if (file.size > maxBytes) {
    return { ok: false, error: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).` };
  }
  const allowed = kind === "image" ? ALLOWED_IMAGE_MIME : ALLOWED_DOC_MIME;
  if (!allowed.has(file.type)) {
    return { ok: false, error: `Unsupported file type: ${file.type || "unknown"}.` };
  }
  if (file.name.includes("..") || file.name.includes("/") || file.name.includes("\\")) {
    return { ok: false, error: "Invalid filename." };
  }
  return { ok: true };
}

/**
 * Granular RBAC & field-level permission helpers (deny-by-default).
 */
export type SensitiveField =
  | "goldPurchaseRate"
  | "manufacturingCost"
  | "profitMargin"
  | "supplierRate"
  | "customerContact"
  | "financialReport";

const FIELD_ACCESS_MATRIX: Record<SensitiveField, readonly string[]> = {
  goldPurchaseRate: ["OWNER", "MANAGER", "ACCOUNTANT"],
  manufacturingCost: ["OWNER", "MANAGER", "ACCOUNTANT"],
  profitMargin: ["OWNER", "MANAGER", "ACCOUNTANT"],
  supplierRate: ["OWNER", "MANAGER", "ACCOUNTANT"],
  customerContact: ["OWNER", "MANAGER", "SALESPERSON", "ACCOUNTANT"],
  financialReport: ["OWNER", "MANAGER", "ACCOUNTANT"],
};

export function canViewSensitiveField(role: string, field: SensitiveField): boolean {
  return FIELD_ACCESS_MATRIX[field]?.includes(role) ?? false;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkInMemoryRateLimit(key: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}
