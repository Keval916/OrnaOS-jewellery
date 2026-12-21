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
    // For classification models, request confidence=1 so Roboflow always returns the full Top-K probability ranking
    const apiConf = params.task === "classification" ? 1 : Math.round(minConf * 100);
    const endpoint = `${baseUrl}/${encodedPath}?confidence=${apiConf}`;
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
    } else if (params.task === "classification") {
      // Softmax classification returns probabilities across all classes (e.g. 10 classes summing to 1.0).
      // Always surface the Top-5 ranked guesses instead of silently hiding them below an arbitrary cutoff.
      const rawList = Array.isArray(json.predictions) ? json.predictions : [];
      const sorted = rawList
        .map((p) => ({
          label: p.class || "Unknown",
          confidence: Math.round((p.confidence ?? 0) * 1000) / 1000,
        }))
        .sort((a, b) => b.confidence - a.confidence);

      if (sorted.length > 0) {
        predictions = sorted.slice(0, 5);
      } else if (json.top && json.top.trim().length > 0) {
        predictions = [
          {
            label: json.top,
            confidence: Math.round((json.confidence ?? 0) * 1000) / 1000,
          },
        ];
      }

      const topConf = predictions[0]?.confidence ?? 0;
      if (predictions.length > 0 && topConf < 0.35) {
        warnings.push(
          `Low-confidence ranking (top: ${predictions[0].label} at ${Math.round(topConf * 100)}%). Your custom model "${modelId}" has 10 classes trained on ~108 images — place the jewellery cleanly inside the center frame under bright light for best accuracy, and add more workshop photos to Roboflow to boost confidence.`
        );
      } else if (predictions.length === 0) {
        warnings.push("Roboflow classification returned no predictions. Try retaking the photo with better lighting.");
      }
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
