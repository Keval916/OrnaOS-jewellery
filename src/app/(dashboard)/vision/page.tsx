"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  Sparkles,
  Download,
  ShieldAlert,
  CheckCircle2,
  ScanLine,
  Layers,
  AlertTriangle,
  VideoOff,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type VisionTask = "classification" | "component_detection" | "quality_inspection" | "tray_counting";

interface VisionStatus {
  cloudEnabled: boolean;
  localModelConfigured: boolean;
  disclaimer: string;
  projects: Record<VisionTask, string | null>;
}

interface VisionPrediction {
  label: string;
  confidence: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

const ROBOFLOW_PROJECTS = [
  {
    task: "classification" as VisionTask,
    title: "Jewellery Classification",
    purpose: "Auto-suggest product category from photo uploads using trained Roboflow model",
    classes: ["Ladies Ring", "Gents Ring", "Pendant", "Earring", "Bracelet", "Bangle", "Necklace", "Chain", "Other Jewellery"],
  },
];

export default function VisionStudioPage() {
  const [status, setStatus] = useState<VisionStatus | null>(null);
  const [task, setTask] = useState<VisionTask>("classification");
  const [imageDataUrl, setImageDataUrl] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [resultMsg, setResultMsg] = useState<string>("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [predictions, setPredictions] = useState<VisionPrediction[]>([]);
  const [pieceCount, setPieceCount] = useState<number | null>(null);
  const [tagSuggestion, setTagSuggestion] = useState<{
    category: string;
    designStyle: string;
    suggestedName: string;
    description: string;
    tags: string[];
    possibleDuplicate: { code: string; name: string } | null;
  } | null>(null);
  const [localQcMetrics, setLocalQcMetrics] = useState<{
    brightness: number;
    contrast: number;
    sharpness: number;
    glarePct?: number;
    metalTone?: string;
    gemColors?: string[];
    verdict: "PASS" | "REVIEW";
    notes: string[];
  } | null>(null);
  const [tagRead, setTagRead] = useState<{
    tagVisible: boolean;
    barcode: string | null;
    sku: string | null;
    grossWeightG: string | null;
    netWeightG: string | null;
    stoneWeightG: string | null;
    purity: string | null;
    huid: string | null;
    makingCharge: string | null;
    rawText: string | null;
    notice: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    fetch("/api/ai/vision")
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (r.ok && d) {
          setStatus(d);
        } else if (d?.error) {
          setWarnings([String(d.error)]);
        }
      })
      .catch(() => setWarnings(["Unable to reach /api/ai/vision status endpoint."]));

    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function onFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setWarnings(["Unsupported image format. Use JPG, PNG, or WebP."]);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setWarnings(["Image exceeds 10 MB limit."]);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result || ""));
      setPredictions([]);
      setPieceCount(null);
      setWarnings([]);
      setResultMsg("");
      setTagSuggestion(null);
      setTagRead(null);
    };
    reader.readAsDataURL(file);
  }

  async function runTagAndWeightRead() {
    if (!imageDataUrl) return;
    setRunning(true);
    setWarnings([]);
    setResultMsg("");
    setTagRead(null);
    try {
      const res = await fetch("/api/ai/vision-tag-read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: imageDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWarnings([typeof data.error === "string" ? data.error : "Could not read tag/barcode."]);
        return;
      }
      setTagRead(data);
      setResultMsg(data.tagVisible ? "Barcode / Tag / Weight details extracted from photo." : "No printed tag or scale display found.");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      void videoRef.current.play().catch(() => undefined);
    }
  }, [cameraActive]);

  async function startCamera() {
    setWarnings([]);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        streamRef.current = fallbackStream;
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setWarnings(["Camera permission denied or no camera available. Upload an image instead."]);
      }
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  function captureSnapshot(centerCrop = false) {
    if (!videoRef.current) return;
    const vw = videoRef.current.videoWidth || 640;
    const vh = videoRef.current.videoHeight || 480;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (centerCrop) {
      // Crop the middle 50% square to focus tightly on the jewellery item (removes background clutter)
      const side = Math.min(vw, vh) * 0.55;
      const sx = (vw - side) / 2;
      const sy = (vh - side) / 2;
      canvas.width = 512;
      canvas.height = 512;
      ctx.drawImage(videoRef.current, sx, sy, side, side, 0, 0, 512, 512);
    } else {
      canvas.width = vw;
      canvas.height = vh;
      ctx.drawImage(videoRef.current, 0, 0, vw, vh);
    }

    setImageDataUrl(canvas.toDataURL("image/jpeg", 0.92));
    stopCamera();
    setPredictions([]);
    setPieceCount(null);
    setResultMsg(
      centerCrop
        ? "Captured zoomed center crop of jewellery. Ready to detect!"
        : "Captured full camera frame. Ready to detect!"
    );
  }

  async function runRoboflow(overrideTask?: VisionTask) {
    if (!imageDataUrl) return;
    const activeTask = overrideTask ?? task;
    setRunning(true);
    setPredictions([]);
    setPieceCount(null);
    setWarnings([]);
    setResultMsg("");
    try {
      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: activeTask, imageBase64: imageDataUrl, minConfidence: 0.35 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWarnings([data.error || "Vision request failed."]);
        return;
      }
      setPredictions(data.predictions || []);
      setPieceCount(typeof data.estimatedPieceCount === "number" ? data.estimatedPieceCount : null);
      if (data.tagDetails) {
        setTagRead({
          tagVisible: Boolean(data.tagDetails.tagVisible),
          barcode: data.tagDetails.barcode || null,
          sku: data.tagDetails.sku || null,
          grossWeightG: data.tagDetails.weightText || null,
          netWeightG: null,
          stoneWeightG: null,
          purity: data.tagDetails.purity || null,
          huid: data.tagDetails.huid || null,
          makingCharge: null,
          rawText: data.tagDetails.labelText || null,
          notice: data.tagDetails.weightText
            ? `Detected printed weight: ${data.tagDetails.weightText} — verify physically on a certified scale.`
            : "Weight not detected — no weight is printed on a visible tag or scale display.",
        });
      }
      setWarnings(data.warnings || []);
      setResultMsg(
        data.ok
          ? `Detected ${(data.predictions || []).length} jewellery result(s) using ${data.modelVersion}.`
          : data.provider === "disabled"
            ? "Roboflow cloud is disabled. No external images were uploaded."
            : `Checked via ${data.provider} (${data.modelVersion}) — no confident jewellery predictions returned.`
      );
    } finally {
      setRunning(false);
    }
  }

  async function analyzeCanvasHints(): Promise<{
    brightness: number;
    contrast: number;
    sharpness: number;
    glarePct: number;
    metalTone: string;
    gemColors: string[];
    verdict: "PASS" | "REVIEW";
    notes: string[];
  } | null> {
    if (!imageDataUrl) return null;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(16, Math.round(img.width * scale));
        canvas.height = Math.max(16, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);

        const lum: number[] = [];
        let sum = 0;
        let glare = 0;
        let yGold = 0;
        let rGold = 0;
        let silver = 0;
        let ruby = 0;
        let emerald = 0;
        let sapphire = 0;
        const n = width * height;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const y = 0.299 * r + 0.587 * g + 0.114 * b;
          lum.push(y);
          sum += y;
          if (r >= 245 && g >= 245 && b >= 245) glare += 1;

          // RGB -> HSV for accurate metallic gold / accent gemstone hints
          const rn = r / 255, gn = g / 255, bn = b / 255;
          const max = Math.max(rn, gn, bn);
          const min = Math.min(rn, gn, bn);
          const d = max - min;
          let hue = 0;
          if (d !== 0) {
            if (max === rn) hue = 60 * (((gn - bn) / d) % 6);
            else if (max === gn) hue = 60 * ((bn - rn) / d + 2);
            else hue = 60 * ((rn - gn) / d + 4);
            if (hue < 0) hue += 360;
          }
          const sat = max === 0 ? 0 : d / max;
          const val = max;

          if (hue >= 34 && hue <= 64 && sat >= 0.28 && val >= 0.35) yGold += 1;
          else if (hue >= 8 && hue < 34 && sat >= 0.25 && val >= 0.45 && r > g && r > b) rGold += 1;
          else if (sat <= 0.10 && val >= 0.55 && val <= 0.92) silver += 1;

          if ((hue >= 335 || hue <= 12) && sat >= 0.45 && val >= 0.20 && val <= 0.95) ruby += 1;
          else if (hue >= 105 && hue <= 165 && sat >= 0.42 && val >= 0.20 && val <= 0.90) emerald += 1;
          else if (hue >= 195 && hue <= 255 && sat >= 0.42 && val >= 0.20 && val <= 0.95) sapphire += 1;
        }
        const mean = sum / lum.length;
        let varSum = 0;
        for (const y of lum) varSum += (y - mean) ** 2;
        const contrast = Math.sqrt(varSum / lum.length);

        let edgeSum = 0;
        let edgeCount = 0;
        for (let r = 1; r < height - 1; r++) {
          for (let c = 1; c < width - 1; c++) {
            const idx = r * width + c;
            const lap = Math.abs(4 * lum[idx] - lum[idx - 1] - lum[idx + 1] - lum[idx - width] - lum[idx + width]);
            edgeSum += lap;
            edgeCount += 1;
          }
        }
        const sharpness = edgeCount > 0 ? edgeSum / edgeCount : 0;
        const glarePct = (glare / n) * 100;

        let metalTone = "Mixed / Neutral Tone";
        if (yGold >= n * 0.03 && yGold >= rGold * 0.7) metalTone = "Yellow Gold Tone";
        else if (rGold >= n * 0.03) metalTone = "Rose Gold Tone";
        else if (silver > n * 0.18) metalTone = "White / Silver Tone";

        const gemColors: string[] = [];
        if (ruby > n * 0.0015) gemColors.push("Ruby / Red");
        if (emerald > n * 0.0025) gemColors.push("Emerald / Green");
        if (sapphire > n * 0.0025) gemColors.push("Sapphire / Blue");

        const notes: string[] = [];
        if (mean < 55) notes.push("Image appears too dark — add diffused white lighting before QC.");
        if (mean > 225) notes.push("Image appears overexposed — reduce glare/reflections on metal surfaces.");
        if (contrast < 22) notes.push("Low contrast — use a matte dark/neutral velvet tray background.");
        if (sharpness < 7) notes.push("Image may be soft/blurry — refocus camera before defect inspection.");
        if (glarePct > 12) notes.push(`High glare (${glarePct.toFixed(1)}%) — diffuse overhead lighting.`);
        if (notes.length === 0) notes.push("Lighting, contrast, focus & glare look suitable for visual inspection.");

        const verdict: "PASS" | "REVIEW" =
          mean >= 55 && mean <= 225 && contrast >= 22 && sharpness >= 7 && glarePct <= 12 ? "PASS" : "REVIEW";
        resolve({
          brightness: Math.round(mean),
          contrast: Math.round(contrast),
          sharpness: Math.round(sharpness * 10) / 10,
          glarePct: Math.round(glarePct * 10) / 10,
          metalTone,
          gemColors,
          verdict,
          notes,
        });
      };
      img.onerror = () => resolve(null);
      img.src = imageDataUrl;
    });
  }

  async function runLocalPhotoToProduct() {
    if (!imageDataUrl) return;
    setRunning(true);
    setWarnings([]);
    try {
      const hints = await analyzeCanvasHints();
      if (hints) setLocalQcMetrics(hints);
      const res = await fetch("/api/ai/image-recognize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          visualHints: hints ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWarnings([data.error || "Photo-to-product tagging unavailable (requires Showroom + AI Vision license)."]);
        return;
      }
      setTagSuggestion(data);
      setResultMsg(`Tagged via ${data.sourceEngine || (data.usedVisionModel ? "vision model" : "local pixel analyzer")} (verify weight & purity manually).`);
    } finally {
      setRunning(false);
    }
  }

  async function runOfflineVisualPreCheck() {
    const metrics = await analyzeCanvasHints();
    if (!metrics) return;
    setLocalQcMetrics(metrics);
    setResultMsg(`Offline 6-point QC pre-check completed: ${metrics.verdict} (no data left this device).`);
  }

  function downloadRoboflowTrainScript() {
    const script = `"""
OrnaOS — Roboflow.com Training & Dataset Upload Helper
Usage:
  pip install roboflow
  set ROBOFLOW_API_KEY=your_private_api_key
  python train_roboflow.py --workspace YOUR_WORKSPACE --project ornaos-qc --dataset ./dataset
"""
import argparse
import os
from roboflow import Roboflow

def main():
    parser = argparse.ArgumentParser(description="Upload & version OrnaOS jewellery dataset on Roboflow")
    parser.add_argument("--workspace", required=True, help="Roboflow workspace slug")
    parser.add_argument("--project", default="ornaos-jewellery-qc", help="Roboflow project slug")
    parser.add_argument("--dataset", default="./dataset", help="Local dataset folder with images/annotations")
    parser.add_argument("--version", type=int, default=1, help="Dataset version to train/export")
    args = parser.parse_args()

    api_key = os.environ.get("ROBOFLOW_API_KEY")
    if not api_key:
        raise SystemExit("ERROR: Set ROBOFLOW_API_KEY environment variable first.")

    rf = Roboflow(api_key=api_key)
    workspace = rf.workspace(args.workspace)
    print(f"Connected to Roboflow workspace: {args.workspace}")
    print(f"Open https://app.roboflow.com/{args.workspace}/{args.project} to annotate & train RF-DETR.")
    if os.path.isdir(args.dataset):
        workspace.upload_dataset(
            dataset_path=args.dataset,
            project_name=args.project,
            num_workers=4,
            project_license="private",
            project_type="object-detection",
        )
        print("Dataset upload complete!")
    else:
        print(f"Dataset path {args.dataset} not found yet. Export images & re-run.")

if __name__ == "__main__":
    main()
`;
    const blob = new Blob([script], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "train_roboflow.py";
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadRoboflowSchema() {
    const schema = {
      platform: "Roboflow.com",
      recommendedArchitecture: "RF-DETR (Apache-2.0 licensed variant where commercially permitted)",
      privacyPolicy: "Never upload confidential customer jewellery photos to public datasets.",
      splitStrategy: "Group by design/batch ID (70% train / 20% valid / 10% test) to prevent leakage.",
      projects: ROBOFLOW_PROJECTS,
    };
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "OrnaOS_Roboflow_Project_Schema.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Jewellery Vision &amp; Photo Tagging Studio
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              AI Jewellery Type Classification, Printed Weight &amp; Barcode Tag Reading &amp; Offline Quality Pre-Check.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge variant={status?.cloudEnabled ? "success" : "secondary"}>
            {status?.cloudEnabled && (
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
            )}
            Roboflow Cloud: {status?.cloudEnabled ? "Authorized" : "Disabled (Privacy-First)"}
          </Badge>
          <Button size="sm" variant="outline" onClick={downloadRoboflowTrainScript}>
            <Download className="h-3.5 w-3.5" /> train_roboflow.py
          </Button>
          <Button size="sm" variant="outline" onClick={downloadRoboflowSchema}>
            <Download className="h-3.5 w-3.5" /> Dataset Schema
          </Button>
        </div>
      </div>

      <Tabs defaultValue="inspect">
        <TabsList>
          <TabsTrigger value="inspect">Live Camera &amp; Image Inspection</TabsTrigger>
          <TabsTrigger value="training">Roboflow.com Training Pipeline &amp; Classes</TabsTrigger>
        </TabsList>

        <TabsContent value="inspect" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Image Source &amp; Task Selection</CardTitle>
                <CardDescription>Use controlled lighting, consistent background &amp; fixed distance for QC or tray counting.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] text-slate-700 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#4F46E5]">Active Model: Jewellery Type Classification</span>
                    <span className="text-slate-500"> — Untrained defect/component/tray-count modes removed until custom datasets are trained.</span>
                  </div>
                  <Badge variant={status?.projects?.classification ? "success" : "secondary"} className="shrink-0">
                    {status?.projects?.classification ? "Trained" : "Local Fallback"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2 text-xs font-semibold text-[#4338CA] hover:bg-indigo-50 transition-colors">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Photo (JPG/PNG/WebP)
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFileSelect} />
                  </label>
                  {!cameraActive ? (
                    <Button size="sm" variant="outline" onClick={() => void startCamera()}>
                      <Camera className="h-3.5 w-3.5" /> Use Webcam
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => captureSnapshot(true)}>
                        <ScanLine className="h-3.5 w-3.5" /> Capture Jewellery (Center Crop)
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => captureSnapshot(false)}>
                        Full Frame
                      </Button>
                      <Button size="sm" variant="ghost" onClick={stopCamera}>
                        <VideoOff className="h-3.5 w-3.5" /> Stop
                      </Button>
                    </>
                  )}
                </div>

                <div className="rounded-2xl border-2 border-dashed border-slate-300/80 bg-gradient-to-b from-slate-50 to-slate-100/80 min-h-[300px] flex items-center justify-center overflow-hidden relative transition-colors hover:border-indigo-300">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`max-h-[360px] w-full object-contain bg-black rounded-lg ${cameraActive ? "block" : "hidden"}`}
                  />
                  {cameraActive && (
                    <>
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        Live Camera
                      </span>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-44 w-44 rounded-xl border-2 border-dashed border-[#C9A35C] bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] flex items-end justify-center pb-1.5">
                          <span className="rounded bg-black/70 px-2 py-0.5 text-[10px] font-medium text-[#F5E1B8]">
                            Center jewellery here
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                  {!cameraActive && imageDataUrl ? (
                    <img src={imageDataUrl} alt="Inspection preview" className="max-h-[360px] w-full object-contain" />
                  ) : !cameraActive ? (
                    <div className="text-center p-8 text-slate-500 space-y-2">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-xs text-[#4F46E5]">
                        <Layers className="h-7 w-7" />
                      </div>
                      <p className="text-sm font-semibold text-slate-700">Upload a jewellery photo or start webcam</p>
                      <p className="text-[11px] text-slate-400">Clear lighting &amp; plain background gives best accuracy for item type &amp; printed tags.</p>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button onClick={() => void runRoboflow("classification")} disabled={running || !imageDataUrl} className="w-full">
                    <ScanLine className="h-3.5 w-3.5" />
                    {running ? "Analyzing..." : "Detect Jewellery Type"}
                  </Button>
                  <Button variant="outline" onClick={() => void runTagAndWeightRead()} disabled={running || !imageDataUrl} className="w-full">
                    <ScanLine className="h-3.5 w-3.5 text-[#4F46E5]" />
                    Read Tag / Barcode / Weight
                  </Button>
                  <Button variant="outline" onClick={() => void runLocalPhotoToProduct()} disabled={running || !imageDataUrl} className="w-full">
                    <Sparkles className="h-3.5 w-3.5 text-[#C9A35C]" />
                    Photo-to-Product Local Tags
                  </Button>
                  <Button variant="outline" onClick={runOfflineVisualPreCheck} disabled={!imageDataUrl} className="w-full">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Offline Photo Quality Check
                  </Button>
                </div>

                {resultMsg && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-slate-800 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#4F46E5] shrink-0" />
                    <span>{resultMsg}</span>
                  </div>
                )}

                {warnings.map((w, idx) => (
                  <div key={idx} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
              <CardHeader>
                <CardTitle>Detection Output</CardTitle>
                <CardDescription>Advisory results — confirm physically</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {pieceCount !== null && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-center">
                    <p className="text-[11px] text-emerald-700">Estimated Visible Pieces</p>
                    <p className="text-3xl font-bold text-emerald-900 tabular-nums">{pieceCount}</p>
                  </div>
                )}

                {predictions.length > 0 && (
                  <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-indigo-50/40 p-4 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-indigo-700 font-bold">Final Matched Jewellery Type</p>
                        <p className="text-2xl font-extrabold text-slate-900 mt-0.5 tracking-tight">{predictions[0].label}</p>
                      </div>
                      <Badge variant={predictions[0].confidence >= 0.55 ? "success" : "warning"} className="text-xs px-2.5 py-1">
                        {predictions[0].confidence >= 0.55 ? "Matched" : "Confirm Manually"} • {(predictions[0].confidence * 100).toFixed(1)}%
                      </Badge>
                    </div>
                    {predictions[0].confidence < 0.55 && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                        Low confidence — verify the category manually before saving to your catalogue.
                      </p>
                    )}
                  </div>
                )}

                {tagRead && (
                  <div className={`rounded-xl border p-3.5 space-y-2 ${tagRead.grossWeightG ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-slate-50"}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 text-xs">Printed Weight &amp; Tag Details</span>
                      <Badge variant={tagRead.grossWeightG ? "success" : "warning"}>
                        {tagRead.grossWeightG ? `Weight: ${tagRead.grossWeightG}` : "Weight not detected"}
                      </Badge>
                    </div>
                    {(tagRead.tagVisible || tagRead.grossWeightG || tagRead.barcode || tagRead.purity || tagRead.huid) && (
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5"><span className="text-slate-500">Weight:</span> <strong className="text-slate-900 tabular-nums">{tagRead.grossWeightG || "Weight not detected"}</strong></div>
                        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5"><span className="text-slate-500">Purity:</span> <strong className="text-[#967332]">{tagRead.purity || "—"}</strong></div>
                        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5"><span className="text-slate-500">Barcode:</span> <strong className="text-slate-900">{tagRead.barcode || "—"}</strong></div>
                        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5"><span className="text-slate-500">HUID / SKU:</span> <strong className="text-slate-900">{tagRead.huid || tagRead.sku || "—"}</strong></div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-600">{tagRead.notice}</p>
                  </div>
                )}

                {tagSuggestion && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <p className="font-semibold text-slate-900">{tagSuggestion.suggestedName}</p>
                    <p className="text-slate-600">{tagSuggestion.description}</p>
                    <div className="flex flex-wrap gap-1">
                      <Badge>{tagSuggestion.category}</Badge>
                      <Badge variant="gold">{tagSuggestion.designStyle}</Badge>
                      {tagSuggestion.tags.map((tag) => (
                        <Badge key={tag} variant="secondary">{tag}</Badge>
                      ))}
                    </div>
                    {tagSuggestion.possibleDuplicate && (
                      <p className="text-[11px] text-red-600 font-medium">
                        Possible duplicate: {tagSuggestion.possibleDuplicate.code} ({tagSuggestion.possibleDuplicate.name})
                      </p>
                    )}
                  </div>
                )}

                {localQcMetrics && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">Offline QC Capture Check</span>
                      <Badge variant={localQcMetrics.verdict === "PASS" ? "success" : "warning"}>
                        {localQcMetrics.verdict}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center">
                      <div className="rounded bg-white border border-slate-200 py-1.5">
                        <p className="text-[10px] text-slate-500">Brightness</p>
                        <p className="font-semibold tabular-nums">{localQcMetrics.brightness}</p>
                      </div>
                      <div className="rounded bg-white border border-slate-200 py-1.5">
                        <p className="text-[10px] text-slate-500">Contrast</p>
                        <p className="font-semibold tabular-nums">{localQcMetrics.contrast}</p>
                      </div>
                      <div className="rounded bg-white border border-slate-200 py-1.5">
                        <p className="text-[10px] text-slate-500">Sharpness</p>
                        <p className="font-semibold tabular-nums">{localQcMetrics.sharpness}</p>
                      </div>
                      <div className="rounded bg-white border border-slate-200 py-1.5">
                        <p className="text-[10px] text-slate-500">Glare %</p>
                        <p className="font-semibold tabular-nums">{localQcMetrics.glarePct ?? 0}%</p>
                      </div>
                    </div>
                    {(localQcMetrics.metalTone || (localQcMetrics.gemColors?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {localQcMetrics.metalTone && <Badge variant="gold">{localQcMetrics.metalTone}</Badge>}
                        {(localQcMetrics.gemColors ?? []).map((gc) => (
                          <Badge key={gc} variant="secondary">{gc}</Badge>
                        ))}
                      </div>
                    )}
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                      {localQcMetrics.notes.map((n, idx) => (
                        <li key={idx}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {predictions.length === 0 && !tagSuggestion && pieceCount === null && !localQcMetrics && (
                  <p className="text-slate-400 text-center py-8">No predictions yet. Run a check on an uploaded or captured photo.</p>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#C9A35C] shrink-0 mt-0.5" />
                  <span>
                    Vision assists visual sorting, defect flagging &amp; counting only. It never infers verified weight, purity, HUID hallmarking, or gemstone authenticity.
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="training" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ROBOFLOW_PROJECTS.map((proj) => (
              <Card key={proj.task}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>{proj.title}</span>
                    <Badge variant={status?.projects?.[proj.task] ? "success" : "secondary"}>
                      {status?.projects?.[proj.task] ? "Model ID Set" : "Not Connected"}
                    </Badge>
                  </CardTitle>
                  <CardDescription>{proj.purpose}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p className="text-slate-500 font-medium">Annotation Classes:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {proj.classes.map((cls) => (
                      <Badge key={cls} variant="gold">{cls}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Step-by-Step Roboflow.com Training &amp; Local Deployment</CardTitle>
              <CardDescription>Zero confidential customer data uploaded without explicit authorization.</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-700 space-y-2">
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>Create a <b>private</b> workspace on <code>roboflow.com</code> (never publish confidential customer photos).</li>
                <li>Click <b>Export Dataset Schema</b> above and create the 4 separate detection/classification projects.</li>
                <li>Collect workshop photos under consistent lighting &amp; label bounding boxes carefully.</li>
                <li>Split Train / Valid / Test (70 / 20 / 10) <b>grouped by design or batch ID</b> so test metrics remain honest.</li>
                <li>Train a commercially permissive variant (e.g., Apache-2.0 <b>RF-DETR</b>) and record precision, recall, mAP &amp; false negatives.</li>
                <li>Either set server-side `.env` variables (`ORNAOS_ROBOFLOW_ENABLED=1`, `ROBOFLOW_API_KEY`, `ROBOFLOW_QC_MODEL`, etc.) OR export weights for local ONNX inference.</li>
                <li><b>Never</b> put `ROBOFLOW_API_KEY` inside frontend React code. Keep human sign-off mandatory for final QC &amp; dispatch.</li>
              </ol>
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100 overflow-x-auto">
                <div># .env (server-only — never commit keys)</div>
                <div>ORNAOS_ROBOFLOW_ENABLED=1</div>
                <div>ROBOFLOW_API_KEY=your_private_roboflow_api_key</div>
                <div>ROBOFLOW_CLASSIFICATION_MODEL=workspace/ornaos-classification/1</div>
                <div>ROBOFLOW_COMPONENT_MODEL=workspace/ornaos-components/1</div>
                <div>ROBOFLOW_QC_MODEL=workspace/ornaos-qc/1</div>
                <div>ROBOFLOW_COUNT_MODEL=workspace/ornaos-tray-count/1</div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
