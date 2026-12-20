import type { JewelleryCadParams, Triangle3D } from "./mesh";

export interface CadValidationIssue {
  severity: "ERROR" | "WARNING";
  code: string;
  message: string;
}

export interface CadValidationReport {
  isValidForDraft: boolean;
  requiresExpertApproval: true;
  triangleCount: number;
  hasNonFiniteVertices: boolean;
  issues: CadValidationIssue[];
  summary: string;
}

/**
 * Deterministic manufacturability validation for parametric jewellery CAD meshes.
 * Note: Passing these checks does NOT replace review by a qualified CAD/casting expert.
 */
export function validateCadDesign(
  params: JewelleryCadParams,
  triangles: Triangle3D[],
): CadValidationReport {
  const issues: CadValidationIssue[] = [];

  if (triangles.length === 0) {
    issues.push({
      severity: "ERROR",
      code: "EMPTY_MESH",
      message: "Generated mesh contains zero triangles.",
    });
  }

  let hasNonFiniteVertices = false;
  for (const tri of triangles) {
    for (const v of [tri.v1, tri.v2, tri.v3]) {
      if (!Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !Number.isFinite(v[2])) {
        hasNonFiniteVertices = true;
        break;
      }
    }
    if (hasNonFiniteVertices) break;
  }

  if (hasNonFiniteVertices) {
    issues.push({
      severity: "ERROR",
      code: "NON_FINITE_COORDS",
      message: "Mesh contains NaN or Infinite vertex coordinates and cannot be exported for casting.",
    });
  }

  if (params.bandThicknessMm < 0.8) {
    issues.push({
      severity: "ERROR",
      code: "WALL_TOO_THIN",
      message: `Band thickness (${params.bandThicknessMm} mm) is below the 0.8 mm minimum casting threshold.`,
    });
  } else if (params.bandThicknessMm < 1.1) {
    issues.push({
      severity: "WARNING",
      code: "WALL_SLIM",
      message: `Band thickness (${params.bandThicknessMm} mm) is slim; verify structural strength after polishing.`,
    });
  }

  if (params.bandWidthMm < 1.2) {
    issues.push({
      severity: "WARNING",
      code: "BAND_NARROW",
      message: `Band width (${params.bandWidthMm} mm) is very narrow for standard daily wear.`,
    });
  }

  if (params.stoneDiameterMm && params.stoneDiameterMm > 0 && (params.prongCount ?? 0) < 3) {
    issues.push({
      severity: "WARNING",
      code: "LOW_PRONG_COUNT",
      message: `Stone setting has ${params.prongCount ?? 0} prongs; verify stone security before casting.`,
    });
  }

  const hasErrors = issues.some((i) => i.severity === "ERROR");
  return {
    isValidForDraft: !hasErrors,
    requiresExpertApproval: true,
    triangleCount: triangles.length,
    hasNonFiniteVertices,
    issues,
    summary: hasErrors
      ? `Validation failed with ${issues.filter((i) => i.severity === "ERROR").length} error(s). Resolve before exporting.`
      : `Draft geometry passed ${triangles.length.toLocaleString()} triangle check(s) with ${issues.length} warning(s). Expert CAD approval required before production.`,
  };
}
