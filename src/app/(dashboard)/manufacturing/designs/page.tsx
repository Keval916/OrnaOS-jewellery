"use client";

import { useEffect, useState } from "react";
import { Palette, Sparkles, Plus, Trash2, Download, Box, Shuffle, ChevronLeft, ChevronRight, ImageDown, Eye, ShieldCheck, AlertTriangle, Mic, ClipboardList } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StlPreviewCanvas, StlThumbnail3D, exportCatalogueGridPng } from "@/components/cad/StlPreviewCanvas";
import {
  generateBlueprintSvg,
  generateJewelleryMesh,
  trianglesToAsciiStl,
  type CadCollectionSpec,
  type JewelleryCadParams,
  type Triangle3D,
} from "@/lib/cad/mesh";
import { validateCadDesign, type CadValidationReport } from "@/lib/cad/validation";
import { VoiceEntryModal } from "@/components/ai/VoiceEntryModal";
import Link from "next/link";

interface CadConceptMeta {
  id: string;
  disclaimer: string;
  cadParams: JewelleryCadParams;
  suggestedName: string;
}

interface CadConceptResult extends CadConceptMeta {
  triangles: Triangle3D[];
  stlContent: string;
  previewDataUrl: string;
  validation?: CadValidationReport;
}

interface DesignRow {
  id: string;
  designCode: string;
  name: string;
  category: string;
  style: string | null;
  targetWeightG: string;
  purityLabel: string;
  imagePath: string | null;
  isAiConcept: boolean;
  notes: string | null;
}

const LUXURY_2027_PROMPT = `Create a completely original 2027 ladies' gold and diamond ring collection featuring 12 distinctly different ring designs.

Design directions:
- Organic sculptural geometry
- Asymmetric diamond arrangements
- Abstract floral patterns
- Floating diamond illusions
- Minimalist geometric structures
- Modern Indian-inspired motifs
- Dual-tone gold combinations
- Elegant negative-space designs
- Contemporary nature-inspired shapes
- Futuristic crossover bands
- Celestial-inspired patterns
- Interlocking architectural structures

Manufacturing requirements:
- 18K gold
- Target gold weight: 2–4 grams per ring
- Lightweight and commercially viable
- Secure diamond settings

Presentation requirements:
- 12 distinct ring designs arranged in a 4-column by 3-row grid
- Consistent three-quarter viewing angle
- Pure white background
- No text, branding or watermark`;

const SAMPLE_PROMPTS = [
  {
    label: "2027 Luxury 12-Ring Collection (4×3 White)",
    text: LUXURY_2027_PROMPT,
  },
  {
    label: "Low-Weight 1.5g–3g Diamond Rings",
    text: "18K Lightweight Daily-Wear Diamond Ring, 1.5g to 3g, slim 1.8mm band, 1.2mm thickness, size 12, pave side stones",
  },
  {
    label: "Split-Shank Halo Diamond Ring",
    text: "18K White Gold Split-Shank Halo Diamond Ring, size 12, 2.2mm width, 1.7mm thickness, 6-prong 6.5mm center diamond, pave side stones",
  },
  {
    label: "Modern Diamond-Bar Mangalsutra",
    text: "22K Modern Diamond-Bar Mangalsutra, black & gold beads, 24mm collar curve, 4.5mm solitaire drop, halo",
  },
  {
    label: "Traditional Dual-Vati Mangalsutra",
    text: "22K Traditional Dual-Vati Mangalsutra, black beads chain, 24mm curve, 4mm center diamond",
  },
  {
    label: "Bridal Diamond Choker Necklace",
    text: "22K Bridal Diamond Choker Necklace, 38mm collar, 5mm center diamonds with pearl drops",
  },
  {
    label: "Temple Jhumka Earrings",
    text: "22K Antique Temple Jhumka Earrings, 4mm floral diamond stud, pearl ghungroo drops",
  },
  {
    label: "Rose Gold Tennis Bracelet",
    text: "18K Rose Gold Tennis Diamond Bracelet, 56mm inner diameter, 3.2mm diamonds",
  },
  {
    label: "CNC Diamond-Cut Kada Bangle",
    text: "22K CNC Diamond-Cut Kada Bangle, 60mm inner diameter, 6.5mm width, 2.3mm thickness",
  },
];

export default function DesignsAndConceptStudioPage() {
  const [designs, setDesigns] = useState<DesignRow[]>([]);
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0].text);
  const [variationSeed, setVariationSeed] = useState(0);
  const [requestedCount, setRequestedCount] = useState<string>("AUTO");
  const [generating, setGenerating] = useState(false);
  const [collectionSpec, setCollectionSpec] = useState<CadCollectionSpec | null>(null);
  const [concepts, setConcepts] = useState<CadConceptMeta[]>([]);
  const [cleanView, setCleanView] = useState(false);
  const [galleryBg, setGalleryBg] = useState<"white" | "dark">("white");
  const [galleryPage, setGalleryPage] = useState(1);
  const [filterTone, setFilterTone] = useState<string>("ALL");
  const [filterCut, setFilterCut] = useState<string>("ALL");
  const [filterWeight, setFilterWeight] = useState<string>("ALL");
  const [cadResult, setCadResult] = useState<CadConceptResult | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);

  async function load() {
    const res = await fetch("/api/manufacturing/materials-designs");
    if (res.ok) {
      const d = await res.json();
      setDesigns(d.designs || []);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function buildFullConcept(meta: CadConceptMeta): CadConceptResult {
    const triangles = generateJewelleryMesh(meta.cadParams);
    const validation = validateCadDesign(meta.cadParams, triangles);
    const stlContent = trianglesToAsciiStl(triangles, `OrnaOS_${meta.cadParams.category}`);
    const svg = generateBlueprintSvg(meta.cadParams);
    const previewDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
    return { ...meta, triangles, stlContent, previewDataUrl, validation };
  }

  async function generateMultiDesigns(customSeed?: number) {
    setGenerating(true);
    try {
      const seed =
        customSeed !== undefined
          ? customSeed
          : ((variationSeed + 137 + Math.floor(Math.random() * 899)) % 99999);
      setVariationSeed(seed);
      const countPayload = requestedCount === "AUTO" ? undefined : Number(requestedCount);
      const res = await fetch("/api/manufacturing/materials-designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERATE_MULTI_CONCEPTS",
          prompt,
          batchSeed: seed,
          ...(countPayload ? { count: countPayload } : {}),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { spec?: CadCollectionSpec; concepts: CadConceptMeta[] };
        const list = data.concepts || [];
        setConcepts(list);
        if (data.spec) {
          setCollectionSpec(data.spec);
          setGalleryBg(data.spec.backgroundTheme);
          setCleanView(data.spec.cleanPresentation);
        }
        setGalleryPage(1);
        setFilterTone("ALL");
        setFilterCut("ALL");
        setFilterWeight("ALL");
        if (list.length > 0) {
          setCadResult(buildFullConcept(list[0]));
        }
      }
    } finally {
      setGenerating(false);
    }
  }

  function downloadCatalogueSheetPng(items: CadConceptMeta[]) {
    if (items.length === 0) return;
    const meshes = items.map((c) => generateJewelleryMesh(c.cadParams));
    const cols = collectionSpec?.gridCols || 4;
    const pngUrl = exportCatalogueGridPng(
      meshes,
      cols,
      galleryBg,
      collectionSpec?.viewAngle || "three-quarter"
    );
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `OrnaOS_CAD_Collection_${cols}x${Math.ceil(items.length / cols)}.png`;
    a.click();
  }

  async function generateFromPrompt(overrideParams?: Partial<JewelleryCadParams>, nextSeed?: number) {
    setGenerating(true);
    try {
      const seedToUse = nextSeed ?? overrideParams?.variationSeed ?? variationSeed;
      const res = await fetch("/api/manufacturing/materials-designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERATE_CONCEPT",
          prompt,
          variationSeed: seedToUse,
          ...(overrideParams ?? {}),
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as CadConceptResult;
        setCadResult(updated);
      }
    } finally {
      setGenerating(false);
    }
  }

  function downloadStl() {
    if (!cadResult) return;
    const blob = new Blob([cadResult.stlContent], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cadResult.cadParams.style.replace(/\s+/g, "_")}_${cadResult.cadParams.category}.stl`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function saveConceptToCatalogue() {
    if (!cadResult) return;
    const p = cadResult.cadParams;
    const res = await fetch("/api/manufacturing/materials-designs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_DESIGN",
        name: cadResult.suggestedName,
        category: p.category,
        style: p.style,
        targetWeightG: p.estimatedWeightG || p.targetWeightG,
        purityLabel: p.purityLabel,
        imageBase64: cadResult.previewDataUrl,
        isAiConcept: true,
        notes: `ID:${p.innerDiameterMm}mm W:${p.bandWidthMm}mm T:${p.bandThicknessMm}mm Stone:${p.stoneDiameterMm}mm (${p.prongCount} prongs) | ${cadResult.disclaimer}`,
      }),
    });
    if (res.ok) {
      setCadResult(null);
      await load();
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
          <Palette className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            3D CAD &amp; Designs Studio (.STL)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Describe exact dimensions &amp; style in a prompt to generate a rotatable 3D .STL base mesh, 2D millimeter blueprint &amp; gold weight estimate.
          </p>
        </div>
      </div>

      <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FBF6EB] text-[#9A7127]">
              <Sparkles className="h-4 w-4" />
            </span>
            AI Prompt-to-Parametric CAD Generator
          </CardTitle>
          <CardDescription>
            Generates exact millimeter geometry (.STL + 2D Blueprint). Verify stone seats &amp; sprues in Rhino/MatrixGold before casting.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500">Quick Sample Prompts:</p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((sp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPrompt(sp.text)}
                  className="rounded-full border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-all hover:border-indigo-300 hover:bg-indigo-50 hover:text-[#4338CA] cursor-pointer"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            className="bg-slate-50/50 text-xs leading-relaxed"
            placeholder="Paste any custom jewellery design prompt (e.g., 12 distinct 18K ladies' rings, bulleted design directions, 2–4g target weight, 4-column by 3-row grid, pure white background, no text)..."
          />

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button onClick={() => void generateMultiDesigns()} disabled={generating || !prompt.trim()}>
              <Box className="h-3.5 w-3.5" />
              {generating ? "Understanding Prompt & Generating 3D CAD..." : "Generate Designs from Prompt"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void generateMultiDesigns(variationSeed + 97)}
              disabled={generating || !prompt.trim()}
            >
              <Shuffle className="h-3.5 w-3.5" />
              Generate New Variations
            </Button>
            <Button
              variant="outline"
              onClick={() => setVoiceOpen(true)}
              title="Dictate design idea by voice in Gujarati, Hindi or English"
            >
              <Mic className="h-3.5 w-3.5 text-[#4F46E5]" />
              Voice Design Prompt
            </Button>
            <select
              value={requestedCount}
              onChange={(e) => setRequestedCount(e.target.value)}
              className="h-9.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-800"
              title="Number of designs to generate"
            >
              <option value="AUTO">Auto Count (from Prompt)</option>
              <option value="12">12 Designs (4×3 Grid)</option>
              <option value="24">24 Designs (4×6 Grid)</option>
              <option value="108">108 Unique Variants</option>
            </select>
          </div>

          {collectionSpec && (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-4 py-3 text-[11px] text-slate-800 space-y-2 animate-soft-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#4338CA]">AI Prompt Understood:</span>
                <span className="font-medium text-slate-700">{collectionSpec.summary}</span>
              </div>
              {collectionSpec.directionsDetected.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {collectionSpec.directionsDetected.map((dir, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-white border border-indigo-200/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 shadow-2xs"
                    >
                      {i + 1}. {dir}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {concepts.length > 0 && (() => {
            const filtered = concepts.filter(
              (c) =>
                (filterTone === "ALL" || c.cadParams.metalTone === filterTone) &&
                (filterCut === "ALL" || c.cadParams.stoneCut === filterCut) &&
                (filterWeight === "ALL" ||
                  (filterWeight === "LOW" && c.cadParams.estimatedWeightG >= 1.4 && c.cadParams.estimatedWeightG <= 3.05) ||
                  (filterWeight === "MID" && c.cadParams.estimatedWeightG > 3.05 && c.cadParams.estimatedWeightG <= 4.5) ||
                  (filterWeight === "HEAVY" && c.cadParams.estimatedWeightG > 4.5))
            );
            const perPage = collectionSpec?.gridCols ? collectionSpec.gridCols * Math.max(3, collectionSpec.gridRows <= 3 ? collectionSpec.gridRows : 3) : 12;
            const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
            const safePage = Math.min(galleryPage, totalPages);
            const pageItems = filtered.slice((safePage - 1) * perPage, safePage * perPage);
            const gridColsClass =
              collectionSpec?.gridCols === 3 ? "lg:grid-cols-3" : collectionSpec?.gridCols === 2 ? "lg:grid-cols-2" : "lg:grid-cols-4";

            return (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">
                    {filtered.length} Distinct 3D CAD Designs Ready — Click Any Design to Inspect, Edit (mm) or Export .STL:
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={cleanView ? "default" : "outline"}
                      className="h-7 text-[11px]"
                      onClick={() => setCleanView((v) => !v)}
                    >
                      <Eye className="h-3 w-3" /> {cleanView ? "Clean Sheet (No Text)" : "Show Specs"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setGalleryBg((b) => (b === "white" ? "dark" : "white"))}
                    >
                      {galleryBg === "white" ? "Pure White BG" : "Dark Studio"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => downloadCatalogueSheetPng(pageItems)}
                    >
                      <ImageDown className="h-3 w-3" /> Download Sheet (.PNG)
                    </Button>
                    <select
                      value={filterTone}
                      onChange={(e) => {
                        setFilterTone(e.target.value);
                        setGalleryPage(1);
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px]"
                    >
                      <option value="ALL">All Metals</option>
                      <option value="Yellow Gold">Yellow Gold</option>
                      <option value="Rose Gold">Rose Gold</option>
                      <option value="White Gold">White Gold</option>
                    </select>
                    <select
                      value={filterCut}
                      onChange={(e) => {
                        setFilterCut(e.target.value);
                        setGalleryPage(1);
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px]"
                    >
                      <option value="ALL">All Cuts</option>
                      <option value="Round">Round</option>
                      <option value="Oval">Oval</option>
                      <option value="Princess">Princess</option>
                      <option value="Marquise">Marquise</option>
                      <option value="Pear">Pear</option>
                      <option value="Emerald">Emerald</option>
                    </select>
                    <select
                      value={filterWeight}
                      onChange={(e) => {
                        setFilterWeight(e.target.value);
                        setGalleryPage(1);
                      }}
                      className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px]"
                    >
                      <option value="ALL">All Weights</option>
                      <option value="LOW">Low (1.5–3.0g)</option>
                      <option value="MID">Mid (3.0–4.5g)</option>
                      <option value="HEAVY">Heavy (4.5g+)</option>
                    </select>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2"
                          disabled={safePage <= 1}
                          onClick={() => setGalleryPage((p) => Math.max(1, p - 1))}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </Button>
                        <span className="text-[11px] font-medium px-1.5 tabular-nums">
                          Page {safePage} / {totalPages}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2"
                          disabled={safePage >= totalPages}
                          onClick={() => setGalleryPage((p) => Math.min(totalPages, p + 1))}
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 ${gridColsClass} ${
                    cleanView
                      ? `gap-0 rounded-xl overflow-hidden border border-slate-200 ${galleryBg === "white" ? "bg-white" : "bg-slate-950"}`
                      : "gap-3"
                  }`}
                >
                  {pageItems.map((c) => {
                    const isSelected = cadResult?.id === c.id;
                    const tris = generateJewelleryMesh(c.cadParams);
                    if (cleanView) {
                      return (
                        <div
                          key={c.id}
                          onClick={() => setCadResult(buildFullConcept(c))}
                          title={`${c.cadParams.style} • ${c.cadParams.estimatedWeightG}g ${c.cadParams.purityLabel}`}
                          className={`cursor-pointer p-1 transition ${
                            isSelected ? "ring-2 ring-inset ring-[#4F46E5]" : "hover:bg-slate-50/40"
                          }`}
                        >
                          <StlThumbnail3D
                            triangles={tris}
                            alt={c.suggestedName}
                            studioBg={galleryBg}
                            viewAngle={collectionSpec?.viewAngle || "three-quarter"}
                            clean
                          />
                        </div>
                      );
                    }
                    return (
                      <div
                        key={c.id}
                        onClick={() => setCadResult(buildFullConcept(c))}
                        className={`rounded-xl border p-2.5 space-y-2 cursor-pointer transition ${
                          isSelected
                            ? "border-[#4F46E5] bg-indigo-50/40 ring-2 ring-[#4F46E5]/30"
                            : "border-slate-200 bg-white hover:border-[#4F46E5]"
                        }`}
                      >
                        <StlThumbnail3D
                          triangles={tris}
                          alt={c.suggestedName}
                          studioBg={galleryBg}
                          viewAngle={collectionSpec?.viewAngle || "three-quarter"}
                        />
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <Badge variant={isSelected ? "default" : "gold"} className="text-[10px]">
                              {c.cadParams.stoneCut} Cut
                            </Badge>
                            <span className="text-[10px] font-medium text-slate-500">
                              {c.cadParams.metalTone.replace(" Gold", "")}
                              {c.cadParams.secondaryMetalTone && c.cadParams.secondaryMetalTone !== c.cadParams.metalTone
                                ? ` + ${c.cadParams.secondaryMetalTone.replace(" Gold", "")}`
                                : ""}
                            </span>
                          </div>
                          <p className="font-semibold text-xs text-slate-900 line-clamp-1">{c.cadParams.style}</p>
                          <p className="text-[11px] text-slate-600 tabular-nums">
                            {c.cadParams.estimatedWeightG}g {c.cadParams.purityLabel} • {c.cadParams.estimatedCarat} ct
                          </p>
                          <Button
                            size="sm"
                            variant={isSelected ? "default" : "outline"}
                            className="w-full h-7 text-[11px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCadResult(buildFullConcept(c));
                            }}
                          >
                            {isSelected ? "Selected in 3D Studio" : "Select This Design"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {cadResult && (
            <div className="mt-4 rounded-xl border border-indigo-200 bg-slate-50 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sm text-slate-900">{cadResult.suggestedName}</p>
                  <p className="text-[11px] text-amber-800">{cadResult.disclaimer}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={downloadStl} disabled={cadResult.validation && !cadResult.validation.isValidForDraft}>
                    <Download className="h-3.5 w-3.5" /> Download .STL (3D Mesh)
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/manufacturing/orders">
                      <ClipboardList className="h-3.5 w-3.5" /> Send to Order
                    </Link>
                  </Button>
                  <Button size="sm" onClick={saveConceptToCatalogue}>
                    <Plus className="h-3.5 w-3.5" /> Save to Catalogue
                  </Button>
                </div>
              </div>

              {cadResult.validation && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs space-y-1 ${
                    cadResult.validation.isValidForDraft
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {cadResult.validation.isValidForDraft ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                    )}
                    <span>{cadResult.validation.summary}</span>
                  </div>
                  {cadResult.validation.issues.length > 0 && (
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {cadResult.validation.issues.map((issue, idx) => (
                        <li key={idx}>
                          <b>{issue.severity}:</b> {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Exact Parametric Controls (Editable mm + Metal Tone + Halo/Pave) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <div>
                  <label className="text-[10px] text-slate-500">Inner Diam (mm)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={cadResult.cadParams.innerDiameterMm}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        innerDiameterMm: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Width (mm)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={cadResult.cadParams.bandWidthMm}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        bandWidthMm: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Thickness (mm)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={cadResult.cadParams.bandThicknessMm}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        bandThicknessMm: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Stone (mm)</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={cadResult.cadParams.stoneDiameterMm}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        stoneDiameterMm: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Prongs</label>
                  <Input
                    type="number"
                    value={cadResult.cadParams.prongCount}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        prongCount: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Metal Tone</label>
                  <select
                    value={cadResult.cadParams.metalTone}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        metalTone: e.target.value as JewelleryCadParams["metalTone"],
                      })
                    }
                    className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                  >
                    <option value="Yellow Gold">Yellow Gold</option>
                    <option value="Rose Gold">Rose Gold</option>
                    <option value="White Gold">White Gold</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Stone Cut</label>
                  <select
                    value={cadResult.cadParams.stoneCut}
                    onChange={(e) =>
                      void generateFromPrompt({
                        ...cadResult.cadParams,
                        stoneCut: e.target.value as JewelleryCadParams["stoneCut"],
                      })
                    }
                    className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900"
                  >
                    <option value="Round">Round Brilliant</option>
                    <option value="Oval">Oval</option>
                    <option value="Princess">Princess Square</option>
                    <option value="Marquise">Marquise</option>
                    <option value="Pear">Pear Teardrop</option>
                    <option value="Emerald">Emerald Cut</option>
                  </select>
                </div>
                <div className="flex flex-col justify-center gap-1 pt-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cadResult.cadParams.hasHalo}
                      onChange={(e) =>
                        void generateFromPrompt({
                          ...cadResult.cadParams,
                          hasHalo: e.target.checked,
                        })
                      }
                    />
                    Halo Stones
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cadResult.cadParams.hasPave}
                      onChange={(e) =>
                        void generateFromPrompt({
                          ...cadResult.cadParams,
                          hasPave: e.target.checked,
                        })
                      }
                    />
                    Side Pavé
                  </label>
                </div>
                <div className="flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500">Est. Gold / Stones</span>
                  <span className="text-sm font-bold text-[#967332] tabular-nums">
                    {cadResult.cadParams.estimatedWeightG} g
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {cadResult.cadParams.estimatedVolumeCm3} cm³ • {cadResult.cadParams.estimatedCarat} ct
                  </span>
                </div>
              </div>

              <Tabs defaultValue="3d">
                <TabsList>
                  <TabsTrigger value="3d">Interactive 3D Mesh (.STL)</TabsTrigger>
                  <TabsTrigger value="2d">2D Technical Blueprint (mm)</TabsTrigger>
                </TabsList>
                <TabsContent value="3d">
                  <StlPreviewCanvas
                    triangles={cadResult.triangles}
                    defaultTheme={galleryBg === "white" ? "light" : "dark"}
                    viewAngle={collectionSpec?.viewAngle || "three-quarter"}
                  />
                </TabsContent>
                <TabsContent value="2d">
                  <img
                    src={cadResult.previewDataUrl}
                    alt={cadResult.suggestedName}
                    className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white"
                  />
                </TabsContent>
              </Tabs>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {designs.map((d) => (
          <Card key={d.id}>
            <CardContent className="p-4 text-xs space-y-2">
              {d.imagePath && <img src={d.imagePath} alt={d.name} className="w-full h-40 object-contain rounded bg-slate-50" />}
              <div className="flex items-center justify-between">
                <span className="font-mono text-[#4F46E5] font-semibold">{d.designCode}</span>
                <div className="flex items-center gap-1">
                  {d.isAiConcept && <Badge variant="gold">AI CAD</Badge>}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    title="Delete Design"
                    onClick={async () => {
                      const r = await fetch("/api/manufacturing/materials-designs", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "DELETE_DESIGN", id: d.id }),
                      });
                      if (r.ok) await load();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
              <p className="font-semibold text-sm text-slate-900">{d.name}</p>
              <p className="text-slate-500">
                {d.category} • {d.purityLabel} • Target {Number(d.targetWeightG).toFixed(2)}g
              </p>
              {d.notes && <p className="text-[10px] text-slate-400 line-clamp-2">{d.notes}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <VoiceEntryModal
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        title="Voice-to-3D CAD Prompt (EN / GU / HI)"
        onApplyToForm={(entry) => {
          const text = entry.transcript?.trim();
          if (text) setPrompt(text);
        }}
      />
    </div>
  );
}
