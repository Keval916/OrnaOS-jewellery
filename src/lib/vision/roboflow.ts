/**
 * Optional Roboflow / Local Computer Vision Adapter for OrnaOS
 *
 * Security & Commercial Compliance Rules:
 * - API keys are read ONLY on the trusted server (never exposed to React client).
 * - External Roboflow inference is disabled unless ORNAOS_ROBOFLOW_ENABLED="1"
 *   AND the customer explicitly authorized external image processing.
 * - Never infer verified physical weight, metal purity, or gemstone authenticity
 *   from photographs.
 */

export type VisionTaskType =
  | "classification"
  | "component_detection"
  | "quality_inspection"
  | "tray_counting";

export interface VisionPrediction {
  label: string;
  confidence: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface VisionInferenceResult {
  ok: boolean;
  provider: "roboflow_cloud" | "local_onnx" | "disabled";
  task: VisionTaskType;
  modelVersion: string | null;
  predictions: VisionPrediction[];
  estimatedPieceCount?: number;
  warnings: string[];
  disclaimer: string;
}

const STANDARD_DISCLAIMER =
  "Computer vision assists with visual sorting, inspection flagging, and tray counting only. It cannot verify physical weight, metal purity, hallmarking, or gemstone authenticity.";

export const JEWELLERY_VISION_CLASSES = {
  classification: [
    "Ladies Ring",
    "Gents Ring",
    "Pendant",
    "Earring",
    "Bracelet",
    "Bangle",
    "Necklace",
    "Chain",
    "Other Jewellery",
  ],
  component_detection: [
    "Stone",
    "Prong",
    "Setting",
    "Clasp",
    "Ring Band",
    "Pendant Loop",
    "Visible Component",
  ],
  quality_inspection: [
    "Visible Scratch",
    "Surface Defect",
    "Missing Visible Stone",
    "Damaged Prong",
    "Finishing Defect",
    "Possible Design Mismatch",
  ],
  tray_counting: ["Jewellery Piece"],
} as const;

export function getVisionStatus() {
  const cloudEnabled =
    process.env.ORNAOS_ROBOFLOW_ENABLED === "1" && Boolean(process.env.ROBOFLOW_API_KEY);
  const localModelDir = process.env.ORNAOS_LOCAL_VISION_MODEL_DIR || null;
  const apiUrl = (process.env.ROBOFLOW_API_URL || "https://serverless.roboflow.com").replace(/\/+$/, "");
  const workspaceId = process.env.ROBOFLOW_WORKSPACE_ID || null;
  return {
    cloudEnabled,
    localModelConfigured: Boolean(localModelDir),
    apiUrl,
    workspaceId,
    disclaimer: STANDARD_DISCLAIMER,
    projects: {
      classification: process.env.ROBOFLOW_CLASSIFICATION_MODEL || "rfdetr-base",
      component_detection: process.env.ROBOFLOW_COMPONENT_MODEL || "rfdetr-base",
      quality_inspection: process.env.ROBOFLOW_QC_MODEL || "rfdetr-base",
      tray_counting: process.env.ROBOFLOW_COUNT_MODEL || "rfdetr-base",
    },
  };
}

export async function runRoboflowInference(params: {
  task: VisionTaskType;
  imageBase64: string;
  minConfidence?: number;
}): Promise<VisionInferenceResult> {
  const status = getVisionStatus();
  const minConf = Math.min(Math.max(params.minConfidence ?? 0.4, 0.1), 0.99);

  if (!status.cloudEnabled) {
    return {
      ok: false,
      provider: "disabled",
      task: params.task,
      modelVersion: null,
      predictions: [],
      warnings: [
        "Roboflow external inference is disabled by default to keep jewellery photos local.",
        "Configure an exported local Apache-2.0 RF-DETR/ONNX model or explicitly enable ORNAOS_ROBOFLOW_ENABLED=1 with customer consent.",
      ],
      disclaimer: STANDARD_DISCLAIMER,
    };
  }

  const modelId = status.projects[params.task];
  const apiKey = process.env.ROBOFLOW_API_KEY;
  if (!modelId || !apiKey) {
    return {
      ok: false,
      provider: "disabled",
      task: params.task,
      modelVersion: null,
      predictions: [],
      warnings: [`No Roboflow model ID configured for task "${params.task}".`],
      disclaimer: STANDARD_DISCLAIMER,
    };
  }

  try {
    const cleanBase64 = params.imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const baseUrl = (process.env.ROBOFLOW_API_URL || "https://serverless.roboflow.com").replace(/\/+$/, "");
    // Map Roboflow serverless alias "rfdetr-base" to its canonical hosted endpoint "coco/36"
    const resolvedModelId = modelId.trim() === "rfdetr-base" ? "coco/36" : modelId.trim();
    const encodedPath = resolvedModelId.split("/").map(encodeURIComponent).join("/");
    const endpoint = `${baseUrl}/${encodedPath}?confidence=${Math.round(minConf * 100)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: cleanBase64,
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      return {
        ok: false,
        provider: "roboflow_cloud",
        task: params.task,
        modelVersion: modelId,
        predictions: [],
        warnings: [`Roboflow API returned HTTP ${res.status}.`],
        disclaimer: STANDARD_DISCLAIMER,
      };
    }

    const json = (await res.json()) as {
      top?: string;
      confidence?: number;
      predictions?: Array<{
        class?: string;
        confidence?: number;
        x?: number;
        y?: number;
        width?: number;
        height?: number;
      }>;
    };

    const isGenericCocoFallback = resolvedModelId === "coco/36";
    const warnings: string[] = [];
    let predictions: VisionPrediction[] = [];

    if (isGenericCocoFallback) {
      // Never return misleading everyday-object COCO guesses ("cake", "knife", "cup")
      // as jewellery quality inspection defects or component counts.
      warnings.push(
        `No custom jewellery ${params.task.replace(/_/g, " ")} model is connected yet. Generic "rfdetr-base" (coco/36) only recognizes everyday objects — not jewellery defects, prongs, or missing stones.`
      );
      warnings.push(
        "To get real jewellery QC & component inspection, train a dedicated object-detection model on real workshop photos at app.roboflow.com and set its model ID in .env.local. Use Offline QC Pre-Check or local human inspection meanwhile."
      );
    } else if (Array.isArray(json.predictions) && json.predictions.length > 0) {
      predictions = json.predictions
        .filter((p) => (p.confidence ?? 0) >= minConf)
        .map((p) => ({
          label: p.class || "Unknown",
          confidence: Math.round((p.confidence ?? 0) * 1000) / 1000,
          x: p.x,
          y: p.y,
          width: p.width,
          height: p.height,
        }));
    } else if (json.top && json.top.trim().length > 0 && (json.confidence ?? 0) >= minConf) {
      predictions = [
        {
          label: json.top,
          confidence: Math.round((json.confidence ?? 0) * 1000) / 1000,
        },
      ];
    } else {
      warnings.push(
        "No confident match from the custom model. Real multi-item photos (e.g., necklace + bangle + earring together) or unseen backgrounds need real showroom photos added to Roboflow for higher accuracy."
      );
    }

    return {
      ok: predictions.length > 0,
      provider: "roboflow_cloud",
      task: params.task,
      modelVersion: modelId,
      predictions,
      estimatedPieceCount:
        params.task === "tray_counting" && !isGenericCocoFallback ? predictions.length : undefined,
      warnings,
      disclaimer: STANDARD_DISCLAIMER,
    };
  } catch (err) {
    return {
      ok: false,
      provider: "roboflow_cloud",
      task: params.task,
      modelVersion: modelId,
      predictions: [],
      warnings: [err instanceof Error ? err.message : "Inference request failed."],
      disclaimer: STANDARD_DISCLAIMER,
    };
  }
}
