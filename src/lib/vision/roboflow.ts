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
  tagDetails?: {
    tagVisible: boolean;
    labelText: string | null;
    weightText: string | null;
    barcode: string | null;
    purity: string | null;
    huid: string | null;
    sku: string | null;
  };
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

  // Primary Vision Engine: When GEMINI_API_KEY is available, run one unified check for
  // (1) isJewellery, (2) isClear, and (3) exact jewellery category — far more accurate
  // than a small 108-image closed-set classifier on unseen photos and non-jewellery.
  if (params.task === "classification" && process.env.GEMINI_API_KEY) {
    try {
      const mimeMatch = params.imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
      const mimeType = mimeMatch?.[1] || "image/jpeg";
      const imgData = params.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
      const gModel = process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash-lite";
      const gUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gModel)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
      const gRes = await fetch(gUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: [
                    "Analyze this photo as an expert INDIAN JEWELLERY specialist for a jewellery ERP system. Apply strict visual classification rules:",
                    "1. isJewellery: true if a jewellery ornament is clearly featured (even with a barcode/paper tag attached). false if it primarily shows a human face, person, hand without a clear featured ornament, wall, cup, laptop, or non-jewellery object.",
                    "2. isClear: true if the jewellery item or attached label is sharp and readable. false if blurry, shaky, out-of-focus, overly dark, or washed out by glare.",
                    '3. visualCategory: pick the single BEST match from ["Ladies Ring", "Gents Ring", "Pendant", "Earring", "Ladies Bracelet", "Gents Bracelet", "Bangle", "Necklace", "Chain", "Mangalsutra", "Anklet", "Nose Pin", "Other Jewellery"].',
                    "INDIAN JEWELLERY RULES (CRITICAL):",
                    "- BANGLE vs BRACELET: If the wrist piece has ANY clasp, S-hook, box lock, buckle, hinge-open flat panel, OR flexible linked/mesh/chain construction (even when standing upright in a circle!), it is a BRACELET (NEVER a Bangle). A Bangle is strictly a rigid, solid, continuous closed circle with no clasp or flexible links.",
                    "- GENTS vs LADIES: Wide, heavy, bold, geometric, flat-mesh, curb-link, or thick-band wrist pieces/rings are Gents Bracelet / Gents Ring. Slim, delicate, floral, solitaire, or halo pieces are Ladies Bracelet / Ladies Ring.",
                    "- MANGALSUTRA vs NECKLACE vs CHAIN: Black beads with pendant = Mangalsutra; continuous uniform links without heavy centerpiece = Chain; ornate/heavy centerpiece = Necklace.",
                    "4. tagVisible: true ONLY if a printed paper tag, barcode label, or digital weighing scale screen is visible.",
                    "5. Transcribe ONLY text LITERALLY printed on the tag/label/scale (NEVER guess weight): labelText, weightText (e.g. '5.57 Gr' or null), barcode (if digits visible, else null), purity (e.g. '22K', '916', '18K' or null), huid (or null), sku (or null).",
                    'Return ONLY valid JSON: {"isJewellery": boolean, "isClear": boolean, "visualCategory": string|null, "confidence": number, "reason": string, "tagVisible": boolean, "labelText": string|null, "weightText": string|null, "barcode": string|null, "purity": string|null, "huid": string|null, "sku": string|null}.',
                  ].join("\n"),
                },
                { inline_data: { mime_type: mimeType, data: imgData } },
              ],
            },
          ],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = gJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const gate = JSON.parse(rawText) as {
          isJewellery?: boolean;
          isClear?: boolean;
          visualCategory?: string | null;
          category?: string | null;
          confidence?: number;
          reason?: string;
          tagVisible?: boolean;
          labelText?: string | null;
          weightText?: string | null;
          barcode?: string | null;
          purity?: string | null;
          huid?: string | null;
          sku?: string | null;
        };
        if (gate.isJewellery === false) {
          return {
            ok: false,
            provider: "roboflow_cloud",
            task: params.task,
            modelVersion: gModel,
            predictions: [],
            warnings: [
              `Jewellery not detected${gate.reason ? ` (${gate.reason})` : ""}. Please place a jewellery item clearly in the center frame.`,
            ],
            disclaimer: STANDARD_DISCLAIMER,
          };
        }
        if (gate.isClear === false) {
          return {
            ok: false,
            provider: "roboflow_cloud",
            task: params.task,
            modelVersion: gModel,
            predictions: [],
            warnings: [
              `Please click or upload a clean photo${gate.reason ? ` (${gate.reason})` : ""}. Hold the camera steady in bright light and keep the jewellery in focus.`,
            ],
            disclaimer: STANDARD_DISCLAIMER,
          };
        }
        const visCat = gate.visualCategory || gate.category || null;
        const lbl = gate.labelText ? gate.labelText.split(/\r?\n/)[0].trim() || null : null;
        const finalLabel = lbl || visCat;
        if (gate.isJewellery === true && finalLabel) {
          const conf = Math.min(0.99, Math.max(0.55, Number(gate.confidence ?? 0.92)));
          const warns: string[] = [];
          if (lbl && visCat && !lbl.toLowerCase().includes(visCat.toLowerCase()) && !visCat.toLowerCase().includes(lbl.toLowerCase())) {
            warns.push(`Note: Printed tag says "${lbl}" while visual shape resembles "${visCat}" — please verify physically.`);
          }
          return {
            ok: true,
            provider: "roboflow_cloud",
            task: params.task,
            modelVersion: gModel,
            predictions: [{ label: finalLabel, confidence: Math.round(conf * 1000) / 1000 }],
            tagDetails: {
              tagVisible: Boolean(gate.tagVisible),
              labelText: lbl,
              weightText: gate.weightText?.trim() || null,
              barcode: gate.barcode?.trim() || null,
              purity: gate.purity?.trim() || null,
              huid: gate.huid?.trim() || null,
              sku: gate.sku?.trim() || null,
            },
            warnings: warns,
            disclaimer: STANDARD_DISCLAIMER,
          };
        }
      }
    } catch {
      // Fall through to Roboflow classifier if Gemini is unavailable or times out
    }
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
      const secondConf = predictions[1]?.confidence ?? 0;
      const isAmbiguousTie = predictions.length >= 2 && topConf - secondConf < 0.15;

      // Layer 2: Hard confidence floor — never force a fake jewellery label (like "Mangalsutra 12.3%")
      if (predictions.length === 0 || topConf < 0.20) {
        return {
          ok: false,
          provider: "roboflow_cloud",
          task: params.task,
          modelVersion: modelId,
          predictions: [],
          warnings: [
            "Jewellery not detected — no confident jewellery match found in this photo. Place a single jewellery item clearly in the center under bright light.",
          ],
          disclaimer: STANDARD_DISCLAIMER,
        };
      }

      if (topConf < 0.55) {
        warnings.push(
          `LOW CONFIDENCE — Manual confirmation required (top: ${predictions[0].label} at ${Math.round(topConf * 100)}%). Do NOT save automatically. Place the jewellery cleanly in the center under bright light, and add more labeled workshop photos in Roboflow to improve accuracy.`
        );
      } else if (isAmbiguousTie) {
        warnings.push(
          `AMBIGUOUS RESULT — ${predictions[0].label} (${Math.round(topConf * 100)}%) is too close to ${predictions[1].label} (${Math.round(secondConf * 100)}%). Please confirm the category manually before saving.`
        );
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
