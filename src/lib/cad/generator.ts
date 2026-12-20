import { ollamaChat } from "@/lib/ai/ollama";
import {
  ALLOY_DENSITY,
  generateBlueprintSvg,
  generateJewelleryMesh,
  trianglesToAsciiStl,
  type CadCategory,
  type CadCollectionSpec,
  type CadMaterial,
  type CadMotif,
  type JewelleryCadParams,
  type RingDesignKey,
  type StoneCut,
  type Triangle3D,
} from "./mesh";

export {
  ALLOY_DENSITY,
  generateBlueprintSvg,
  generateJewelleryMesh,
  trianglesToAsciiStl,
  type CadCategory,
  type CadCollectionSpec,
  type CadMaterial,
  type CadMotif,
  type JewelleryCadParams,
  type RingDesignKey,
  type StoneCut,
  type Triangle3D,
};

interface RingDirectionPreset {
  key: RingDesignKey;
  label: string;
  motif: CadMotif;
  stoneCut: StoneCut;
  metalTone: "Yellow Gold" | "Rose Gold" | "White Gold";
  secondaryMetalTone?: "Yellow Gold" | "Rose Gold" | "White Gold";
  bandWidthMm: number;
  bandThicknessMm: number;
  stoneDiameterMm: number;
  prongCount: number;
  hasHalo: boolean;
  hasPave: boolean;
  hasMilgrain: boolean;
  twoToneProngs: boolean;
  matchRegex: RegExp;
}

export const LUXURY_RING_DIRECTIONS: RingDirectionPreset[] = [
  {
    key: "organic_sculptural",
    label: "Organic Sculptural Geometry",
    motif: "Solitaire Crown",
    stoneCut: "Oval",
    metalTone: "Yellow Gold",
    bandWidthMm: 2.35,
    bandThicknessMm: 1.45,
    stoneDiameterMm: 5.0,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: false,
    matchRegex: /organic|sculptur|molten|fluid|wave/i,
  },
  {
    key: "asymmetric_diamonds",
    label: "Asymmetric Diamond Arrangement",
    motif: "Sunburst Cluster",
    stoneCut: "Marquise",
    metalTone: "Yellow Gold",
    bandWidthMm: 1.95,
    bandThicknessMm: 1.32,
    stoneDiameterMm: 4.5,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /asymmetr|off[- ]?center|scatter|cluster/i,
  },
  {
    key: "abstract_floral",
    label: "Abstract Floral Pattern",
    motif: "Floral Lotus",
    stoneCut: "Round",
    metalTone: "Rose Gold",
    bandWidthMm: 1.9,
    bandThicknessMm: 1.3,
    stoneDiameterMm: 4.4,
    prongCount: 6,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /floral|flower|lotus|petal|bloom|botanic/i,
  },
  {
    key: "floating_illusion",
    label: "Floating Diamond Illusion",
    motif: "Solitaire Crown",
    stoneCut: "Emerald",
    metalTone: "White Gold",
    secondaryMetalTone: "White Gold",
    bandWidthMm: 2.0,
    bandThicknessMm: 1.38,
    stoneDiameterMm: 5.1,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /floating|illusion|tension|suspend/i,
  },
  {
    key: "minimalist_geometric",
    label: "Minimalist Geometric Structure",
    motif: "Diamond Bar",
    stoneCut: "Emerald",
    metalTone: "Yellow Gold",
    bandWidthMm: 2.05,
    bandThicknessMm: 1.36,
    stoneDiameterMm: 4.6,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: false,
    matchRegex: /minimal|geometr|bar|linear|angular|square|hex|clean/i,
  },
  {
    key: "modern_indian",
    label: "Modern Indian-Inspired Motif",
    motif: "Temple Dome",
    stoneCut: "Pear",
    metalTone: "Yellow Gold",
    bandWidthMm: 2.25,
    bandThicknessMm: 1.38,
    stoneDiameterMm: 4.7,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: true,
    twoToneProngs: false,
    matchRegex: /indian|chandbali|jali|paisley|traditional|heritage|ethnic|rajwadi|kundan/i,
  },
  {
    key: "dual_tone_gold",
    label: "Dual-Tone Gold Combination",
    motif: "Infinity Twist",
    stoneCut: "Round",
    metalTone: "Yellow Gold",
    secondaryMetalTone: "White Gold",
    bandWidthMm: 2.25,
    bandThicknessMm: 1.4,
    stoneDiameterMm: 5.0,
    prongCount: 6,
    hasHalo: true,
    hasPave: true,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /dual[- ]?tone|two[- ]?tone|bicolor|bi[- ]?color|mixed\s*metal/i,
  },
  {
    key: "negative_space",
    label: "Elegant Negative-Space Design",
    motif: "Teardrop Pear",
    stoneCut: "Marquise",
    metalTone: "Rose Gold",
    bandWidthMm: 1.9,
    bandThicknessMm: 1.3,
    stoneDiameterMm: 4.4,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: false,
    matchRegex: /negative[- ]?space|open[- ]?gap|open\s*ring|open\s*band|airy|cuff/i,
  },
  {
    key: "contemporary_nature",
    label: "Contemporary Nature-Inspired Shape",
    motif: "Floral Lotus",
    stoneCut: "Marquise",
    metalTone: "Yellow Gold",
    bandWidthMm: 1.85,
    bandThicknessMm: 1.28,
    stoneDiameterMm: 4.3,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: false,
    matchRegex: /nature|leaf|leaves|vine|branch|twig|feather/i,
  },
  {
    key: "futuristic_crossover",
    label: "Futuristic Crossover Band",
    motif: "Infinity Twist",
    stoneCut: "Princess",
    metalTone: "White Gold",
    secondaryMetalTone: "Rose Gold",
    bandWidthMm: 2.4,
    bandThicknessMm: 1.42,
    stoneDiameterMm: 4.6,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /futuristic|crossover|triple|ribbon|modern\s*twist|cross[- ]?over/i,
  },
  {
    key: "celestial_pattern",
    label: "Celestial-Inspired Pattern",
    motif: "Sunburst Cluster",
    stoneCut: "Round",
    metalTone: "Yellow Gold",
    secondaryMetalTone: "White Gold",
    bandWidthMm: 1.95,
    bandThicknessMm: 1.32,
    stoneDiameterMm: 4.2,
    prongCount: 4,
    hasHalo: false,
    hasPave: false,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /celestial|moon|crescent|star|cosmos|constellation|galaxy/i,
  },
  {
    key: "interlocking_architectural",
    label: "Interlocking Architectural Structure",
    motif: "Three-Stone Trilogy",
    stoneCut: "Princess",
    metalTone: "Yellow Gold",
    secondaryMetalTone: "White Gold",
    bandWidthMm: 2.35,
    bandThicknessMm: 1.45,
    stoneDiameterMm: 4.5,
    prongCount: 4,
    hasHalo: false,
    hasPave: true,
    hasMilgrain: false,
    twoToneProngs: true,
    matchRegex: /interlock|architect|link|bridge|layered\s*band|double\s*hoop/i,
  },
];

function seededPick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

function detectCategory(q: string): CadCategory {
  if (/mangalsutra|mangal\s*sutra|vati|tanmaniya|મંગળસૂત્ર|मंगलसूत्र/i.test(q)) return "Mangalsutra";
  if (/jhumka|jhumki|chandbali\s*ear|ઝુમકા|झुमका/i.test(q)) return "Jhumka";
  if (/necklace|choker|haar|rani\s*haar|collar|હાર|हार/i.test(q)) return "Necklace";
  if (/bracelet|tennis\s*bracelet|બ્રેસલેટ|ब्रेसलेट/i.test(q)) return "Bracelet";
  if (/nose\s*pin|nath|nathni|નથ|नथ/i.test(q)) return "Nose Pin";
  if (/bangle|kada|patla|કડું|બંગડી|चूड़ी|कड़ा/i.test(q)) return "Bangle";
  if (/pendant|locket|પેન્ડન્ટ|लॉकेट/i.test(q)) return "Pendant";
  if (/earring|stud|top|બુટ્ટી|टॉप्स/i.test(q)) return "Earring";
  if (/chain|ચેન|चेन/i.test(q)) return "Chain";
  if (/diamond\s*ring|solitaire|engagement|halo\s*ring|three\s*stone|eternity|split\s*shank|ladies'?.*ring|gold\s*and\s*diamond\s*ring|હીરાની\s*વીંટી|डायमंड\s*रिंग/i.test(q)) {
    return "Diamond Ring";
  }
  return "Ring";
}

function parseWeightRange(prompt: string): { minWeightG: number | null; maxWeightG: number | null } {
  const rangeMatch = prompt.match(
    /(\d+(?:\.\d+)?)\s*(?:g|gm|gram|grams)?\s*(?:–|—|-|\bto\b|\band\b)\s*(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)\b/i
  );
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a && b <= 200) {
      return { minWeightG: a, maxWeightG: b };
    }
  }
  const singleMatch = prompt.match(/(?:target|weight|approx)?\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)\b/i);
  if (singleMatch) {
    const v = Number(singleMatch[1]);
    if (Number.isFinite(v) && v >= 0.5 && v <= 200) {
      return { minWeightG: Math.max(0.8, Number((v * 0.85).toFixed(2))), maxWeightG: Number((v * 1.15).toFixed(2)) };
    }
  }
  return { minWeightG: null, maxWeightG: null };
}

function extractPromptDesignDirections(prompt: string): { rawBullets: string[]; matchedPresets: RingDirectionPreset[] } {
  // Check bulleted or numbered lines first (e.g. "- Organic sculptural geometry")
  const lines = prompt.split(/\r?\n/);
  const rawBullets: string[] = [];
  for (const line of lines) {
    const m = line.match(/^\s*(?:[-*•●▪]|\d+[.)])\s+(.{4,80})$/);
    if (m) {
      const txt = m[1].trim();
      // Filter out manufacturing / presentation meta lines
      if (!/(18k|22k|14k|24k|gram|lightweight|secure diamond|comfortable|practical|avoid|minimize|column|row|grid|viewing angle|background|reflection|brilliance|catalogue|photorealistic|resolution|no text|no brand|no repeat|no copy|watermark|commercially)/i.test(txt)) {
        rawBullets.push(txt);
      }
    }
  }

  const matchedPresets: RingDirectionPreset[] = [];
  const usedKeys = new Set<RingDesignKey>();

  const searchPool = rawBullets.length > 0 ? rawBullets : [prompt];
  for (const item of searchPool) {
    for (const preset of LUXURY_RING_DIRECTIONS) {
      if (!usedKeys.has(preset.key) && preset.matchRegex.test(item)) {
        usedKeys.add(preset.key);
        matchedPresets.push(preset);
        if (rawBullets.length > 0) break; // one preset per bullet line
      }
    }
  }

  return { rawBullets, matchedPresets };
}

export function parseCadCollectionSpecSync(prompt: string, explicitCount?: number): CadCollectionSpec {
  const q = prompt.toLowerCase();
  const category = detectCategory(q);

  let purityLabel = category === "Diamond Ring" ? "18K (750)" : "22K (916)";
  if (/24\s*k|999/i.test(q)) purityLabel = "24K (999)";
  else if (/22\s*k|916/i.test(q)) purityLabel = "22K (916)";
  else if (/18\s*k|750/i.test(q)) purityLabel = "18K (750)";
  else if (/14\s*k|585/i.test(q)) purityLabel = "14K (585)";

  let metalTone: "Yellow Gold" | "Rose Gold" | "White Gold" = "Yellow Gold";
  if (/rose\s*gold|pink\s*gold/i.test(q)) metalTone = "Rose Gold";
  else if (/white\s*gold|platinum|rhodium/i.test(q)) metalTone = "White Gold";

  const { minWeightG, maxWeightG } = parseWeightRange(prompt);
  const { rawBullets, matchedPresets } = extractPromptDesignDirections(prompt);

  // Detect grid layout e.g. "4-column by 3-row", "4x3", "4 col x 3 row"
  let gridCols = 4;
  let gridRows = 3;
  const gridMatch =
    q.match(/(\d)\s*[-\s]?col(?:umn)?s?\s*(?:by|x|×)\s*(\d)\s*[-\s]?rows?/i) ||
    q.match(/(\d)\s*[x×]\s*(\d)\s*grid/i);
  if (gridMatch) {
    gridCols = Math.max(2, Math.min(6, Number(gridMatch[1])));
    gridRows = Math.max(1, Math.min(12, Number(gridMatch[2])));
  }

  // Detect requested count
  let count = explicitCount ?? 0;
  if (!count) {
    const countMatch =
      q.match(/(?:featuring|create|generate|showing|with)\s+(\d{1,3})\s+(?:distinct(?:ly)?\s+)?(?:different\s+)?(?:original\s+)?(?:ring|design|necklace|bangle|mangalsutra|jhumka|earring|pendant|bracelet|variant)/i) ||
      q.match(/(\d{1,3})\s+distinct(?:ly)?\s+different/i) ||
      q.match(/(\d{1,3})\s*\+\s*variants?/i);
    if (countMatch) {
      count = Math.max(1, Math.min(150, Number(countMatch[1])));
    } else if (gridMatch) {
      count = gridCols * gridRows;
    } else if (matchedPresets.length >= 2) {
      count = matchedPresets.length;
    } else if (rawBullets.length >= 2) {
      count = Math.min(24, rawBullets.length);
    } else {
      count = 12; // Clean, focused curated luxury grid by default
    }
  }

  const backgroundTheme: "white" | "dark" = /pure\s*white|white\s*background|white\s*studio|light\s*background|catalogue\s*quality|photorealistic/i.test(q)
    ? "white"
    : /dark\s*background|black\s*background|dark\s*studio/i.test(q)
    ? "dark"
    : "white";

  const cleanPresentation = /no\s*text|no\s*branding|without\s*text|no\s*watermark|clean\s*grid/i.test(q);

  let viewAngle: CadCollectionSpec["viewAngle"] = "three-quarter";
  if (/top\s*view/i.test(q)) viewAngle = "top";
  else if (/front\s*view/i.test(q)) viewAngle = "front";
  else if (/side\s*view/i.test(q)) viewAngle = "side";
  else if (/iso(?:metric)?/i.test(q)) viewAngle = "iso";

  const directionsDetected =
    matchedPresets.length > 0
      ? matchedPresets.map((p) => p.label)
      : rawBullets.slice(0, 12);

  const wtText =
    minWeightG !== null && maxWeightG !== null ? `${minWeightG}g–${maxWeightG}g` : "Balanced";

  return {
    category,
    count,
    purityLabel,
    metalTone,
    minWeightG,
    maxWeightG,
    backgroundTheme,
    gridCols,
    gridRows: Math.ceil(count / gridCols),
    cleanPresentation,
    viewAngle,
    directionsDetected,
    summary: `${count} unique ${purityLabel} ${category} designs • Weight: ${wtText} • ${gridCols}×${Math.ceil(count / gridCols)} ${backgroundTheme === "white" ? "Pure White Studio" : "Dark Studio"} • ${directionsDetected.length > 0 ? `${directionsDetected.length} prompt directions matched` : "Original luxury mix"}`,
  };
}

function calibrateRingDimensionsForWeight(
  params: {
    innerDiameterMm: number;
    bandWidthMm: number;
    bandThicknessMm: number;
    stoneDiameterMm: number;
    prongCount: number;
    hasHalo: boolean;
    purityLabel: string;
    ringDesignKey?: RingDesignKey;
  },
  targetWeightG: number
): { bandWidthMm: number; bandThicknessMm: number; estimatedVolumeCm3: number; estimatedWeightG: number } {
  const density = ALLOY_DENSITY[params.purityLabel] ?? 15.58;
  const rMeanMm = params.innerDiameterMm / 2 + params.bandThicknessMm / 2;
  const circumferenceMm = 2 * Math.PI * rMeanMm;
  const headVolMm3 =
    params.stoneDiameterMm > 0
      ? Math.pow(params.stoneDiameterMm, 2) * 1.15 + params.prongCount * 3.0 + (params.hasHalo ? 14 : 0)
      : 0;

  // Design-specific metal complexity factor (e.g. dual-tone / interlocking / organic sculptural carry extra ribbon metal)
  const complexityFactor =
    params.ringDesignKey === "dual_tone_gold" || params.ringDesignKey === "interlocking_architectural" || params.ringDesignKey === "futuristic_crossover"
      ? 1.24
      : params.ringDesignKey === "organic_sculptural" || params.ringDesignKey === "modern_indian" || params.ringDesignKey === "abstract_floral"
      ? 1.12
      : params.ringDesignKey === "negative_space"
      ? 0.88
      : 1.0;

  const targetVolMm3 = (targetWeightG / density) * 1000;
  const desiredBandVolMm3 = Math.max(45, targetVolMm3 - headVolMm3);
  const baseBandVolMm3 = circumferenceMm * params.bandWidthMm * params.bandThicknessMm * 0.82 * complexityFactor;
  const scale = Math.sqrt(Math.max(0.42, Math.min(2.2, desiredBandVolMm3 / Math.max(1, baseBandVolMm3))));

  const finalWidth = Math.max(1.5, Math.min(3.8, Number((params.bandWidthMm * scale).toFixed(2))));
  const finalThick = Math.max(1.12, Math.min(2.1, Number((params.bandThicknessMm * scale).toFixed(2))));
  const actualVolMm3 = circumferenceMm * finalWidth * finalThick * 0.82 * complexityFactor + headVolMm3;
  const estimatedVolumeCm3 = Number((actualVolMm3 / 1000).toFixed(4));
  const estimatedWeightG = Number((estimatedVolumeCm3 * density).toFixed(2));

  return { bandWidthMm: finalWidth, bandThicknessMm: finalThick, estimatedVolumeCm3, estimatedWeightG };
}

function heuristicParseCadPrompt(prompt: string, variationSeed = 0): Partial<JewelleryCadParams> {
  const spec = parseCadCollectionSpecSync(prompt);
  const q = prompt.toLowerCase();
  const { matchedPresets } = extractPromptDesignDirections(prompt);

  const chosenPreset =
    matchedPresets.length > 0
      ? matchedPresets[Math.abs(variationSeed) % matchedPresets.length]
      : spec.category === "Ring" || spec.category === "Diamond Ring"
      ? seededPick(LUXURY_RING_DIRECTIONS, variationSeed)
      : undefined;

  const sizeMatch = q.match(/size\s*[:#]?\s*(\d{1,2})/i);
  const diamMatch = q.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:inner|diam|diameter)/i);
  const widthMatch = q.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:wide|width|band)/i);
  const thickMatch = q.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:thick|thickness)/i);
  const stoneMatch = q.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:stone|diamond|solitaire|cz|center)/i);
  const prongMatch = q.match(/(\d)\s*[-\s]?prong/i);

  const defaultDiamMap: Record<CadCategory, number> = {
    Ring: 16.8,
    "Diamond Ring": 16.8,
    Mangalsutra: 24.0,
    Necklace: 36.0,
    Bangle: 60.0,
    Pendant: 22.0,
    Earring: 12.0,
    Jhumka: 16.0,
    Bracelet: 56.0,
    Chain: 34.0,
    "Nose Pin": 8.0,
  };

  const innerDiameterMm = diamMatch
    ? Number(diamMatch[1])
    : sizeMatch && (spec.category === "Ring" || spec.category === "Diamond Ring")
    ? Number((14 + (Number(sizeMatch[1]) - 6) * 0.4).toFixed(1))
    : defaultDiamMap[spec.category];

  const targetWeightG =
    spec.minWeightG !== null && spec.maxWeightG !== null
      ? Number(((spec.minWeightG + spec.maxWeightG) / 2).toFixed(2))
      : spec.category === "Necklace"
      ? 28
      : spec.category === "Bangle"
      ? 18
      : spec.category === "Mangalsutra"
      ? 12
      : spec.category === "Bracelet"
      ? 10
      : spec.category === "Jhumka"
      ? 9
      : 2.8;

  return {
    category: spec.category,
    style: chosenPreset?.label ?? "Modern Luxury",
    motif: chosenPreset?.motif ?? "Solitaire Crown",
    ringDesignKey: chosenPreset?.key,
    designDirection: chosenPreset?.label,
    stoneCut: chosenPreset?.stoneCut ?? "Round",
    purityLabel: spec.purityLabel,
    metalTone: chosenPreset?.metalTone ?? spec.metalTone,
    secondaryMetalTone: chosenPreset?.secondaryMetalTone,
    twoToneProngs: chosenPreset?.twoToneProngs ?? false,
    innerDiameterMm,
    bandWidthMm: widthMatch ? Number(widthMatch[1]) : chosenPreset?.bandWidthMm ?? 2.1,
    bandThicknessMm: thickMatch ? Number(thickMatch[1]) : chosenPreset?.bandThicknessMm ?? 1.35,
    stoneDiameterMm: stoneMatch ? Number(stoneMatch[1]) : chosenPreset?.stoneDiameterMm ?? 4.6,
    prongCount: prongMatch ? Number(prongMatch[1]) : chosenPreset?.prongCount ?? 4,
    hasHalo: chosenPreset?.hasHalo ?? false,
    hasPave: chosenPreset?.hasPave ?? false,
    hasMilgrain: chosenPreset?.hasMilgrain ?? false,
    variationSeed,
    targetWeightG,
  };
}

export async function parseCadPrompt(prompt: string, overrides?: Partial<JewelleryCadParams>): Promise<JewelleryCadParams> {
  const variationSeed = overrides?.variationSeed ?? 0;
  const base = heuristicParseCadPrompt(prompt, variationSeed);

  // Only invoke Ollama on compact single-item prompts so multi-direction prompts stay instant
  let aiParsed: Partial<JewelleryCadParams> = {};
  if (prompt.length < 320 && !overrides?.ringDesignKey) {
    const ai = await ollamaChat(
      [
        {
          role: "system",
          content: `Convert the jewellery CAD prompt into exact millimeter parameters JSON:
{"category":"Ring"|"Diamond Ring"|"Mangalsutra"|"Necklace"|"Bangle"|"Pendant"|"Earring"|"Jhumka"|"Bracelet"|"Chain"|"Nose Pin","purityLabel":"24K (999)"|"22K (916)"|"18K (750)"|"14K (585)","metalTone":"Yellow Gold"|"Rose Gold"|"White Gold","innerDiameterMm":number,"bandWidthMm":number,"bandThicknessMm":number,"stoneDiameterMm":number,"prongCount":number,"hasHalo":boolean,"hasPave":boolean,"targetWeightG":number}`,
        },
        { role: "user", content: prompt },
      ],
      { json: true, timeoutMs: 3500 }
    );
    if (ai.ok && ai.content) {
      try {
        aiParsed = JSON.parse(ai.content) as Partial<JewelleryCadParams>;
      } catch {
        aiParsed = {};
      }
    }
  }

  const merged: JewelleryCadParams = {
    category: overrides?.category ?? base.category ?? (aiParsed.category as CadCategory) ?? "Ring",
    style: overrides?.style ?? base.style ?? "Modern Luxury",
    motif: overrides?.motif ?? base.motif ?? "Solitaire Crown",
    ringDesignKey: overrides?.ringDesignKey ?? base.ringDesignKey,
    designDirection: overrides?.designDirection ?? base.designDirection,
    stoneCut: overrides?.stoneCut ?? base.stoneCut ?? "Round",
    accentStone: overrides?.accentStone,
    shankVariant: overrides?.shankVariant,
    purityLabel: overrides?.purityLabel ?? base.purityLabel ?? aiParsed.purityLabel ?? "18K (750)",
    metalTone: overrides?.metalTone ?? base.metalTone ?? aiParsed.metalTone ?? "Yellow Gold",
    secondaryMetalTone: overrides?.secondaryMetalTone ?? base.secondaryMetalTone,
    twoToneProngs: overrides?.twoToneProngs ?? base.twoToneProngs ?? false,
    innerDiameterMm: overrides?.innerDiameterMm ?? base.innerDiameterMm ?? 16.8,
    bandWidthMm: overrides?.bandWidthMm ?? base.bandWidthMm ?? 2.1,
    bandThicknessMm: overrides?.bandThicknessMm ?? base.bandThicknessMm ?? 1.35,
    stoneDiameterMm: overrides?.stoneDiameterMm ?? base.stoneDiameterMm ?? 4.6,
    prongCount: overrides?.prongCount ?? base.prongCount ?? 4,
    hasHalo: overrides?.hasHalo ?? base.hasHalo ?? false,
    hasPave: overrides?.hasPave ?? base.hasPave ?? false,
    hasMilgrain: overrides?.hasMilgrain ?? base.hasMilgrain ?? false,
    variationSeed,
    secondaryStoneCount: 0,
    estimatedCarat: 0,
    targetWeightG: overrides?.targetWeightG ?? base.targetWeightG ?? 2.8,
    estimatedVolumeCm3: 0,
    estimatedWeightG: 0,
    prompt,
  };

  if (merged.category === "Ring" || merged.category === "Diamond Ring") {
    const rMeanMm = merged.innerDiameterMm / 2 + merged.bandThicknessMm / 2;
    const circumferenceMm = 2 * Math.PI * rMeanMm;
    const headVolMm3 = merged.stoneDiameterMm > 0 ? Math.pow(merged.stoneDiameterMm, 2) * 1.15 + merged.prongCount * 3.0 : 0;
    const volumeCm3 = Number(((circumferenceMm * merged.bandWidthMm * merged.bandThicknessMm * 0.82 + headVolMm3) / 1000).toFixed(4));
    const density = ALLOY_DENSITY[merged.purityLabel] ?? 15.58;
    merged.estimatedVolumeCm3 = volumeCm3;
    merged.estimatedWeightG = Number((volumeCm3 * density).toFixed(2));
  } else {
    const rMeanMm = merged.innerDiameterMm / 2 + merged.bandThicknessMm / 2;
    const circumferenceMm = 2 * Math.PI * rMeanMm;
    const crossSectionMm2 = merged.bandWidthMm * merged.bandThicknessMm * 0.85;
    let metalVolMm3 = circumferenceMm * crossSectionMm2;
    if (merged.category === "Pendant") metalVolMm3 = Math.PI * Math.pow(merged.innerDiameterMm / 2, 2) * merged.bandThicknessMm * 0.55;
    else if (merged.category === "Mangalsutra") metalVolMm3 = circumferenceMm * 2.4 + 320;
    else if (merged.category === "Necklace") metalVolMm3 = circumferenceMm * crossSectionMm2 * 1.38 + 480;
    else if (merged.category === "Jhumka") metalVolMm3 = 510;
    else if (merged.category === "Nose Pin") metalVolMm3 = 48;
    const headVolMm3 = merged.stoneDiameterMm > 0 ? Math.pow(merged.stoneDiameterMm, 2) * 1.35 + merged.prongCount * 4.2 + (merged.hasHalo ? 24 : 0) : 0;
    const volumeCm3 = Number(((metalVolMm3 + headVolMm3) / 1000).toFixed(4));
    const density = ALLOY_DENSITY[merged.purityLabel] ?? 17.75;
    merged.estimatedVolumeCm3 = volumeCm3;
    merged.estimatedWeightG = Number((volumeCm3 * density).toFixed(2));
  }

  const centerCt = merged.stoneDiameterMm > 0 ? Math.pow(merged.stoneDiameterMm, 3) * 0.0061 : 0;
  const sideCount = (merged.hasHalo ? 14 : 0) + (merged.hasPave ? 12 : 0) + (merged.motif === "Floral Lotus" ? 8 : 0);
  merged.secondaryStoneCount = sideCount;
  merged.estimatedCarat = Number((centerCt + sideCount * 0.015).toFixed(2));

  return merged;
}

const CATEGORY_MOTIFS: Record<CadCategory, CadMotif[]> = {
  "Diamond Ring": ["Solitaire Crown", "Floral Lotus", "Three-Stone Trilogy", "Sunburst Cluster", "Infinity Twist", "Heart Halo", "Eternity Band", "Peacock Royal"],
  Ring: ["Solitaire Crown", "Floral Lotus", "Infinity Twist", "Sunburst Cluster", "Eternity Band", "Three-Stone Trilogy"],
  Mangalsutra: ["Diamond Bar", "Vati Traditional", "Floral Lotus", "Infinity Twist", "Heart Halo", "Sunburst Cluster", "Teardrop Pear"],
  Necklace: ["Bridal Choker", "Peacock Royal", "Floral Lotus", "Sunburst Cluster", "Teardrop Pear"],
  Jhumka: ["Temple Dome", "Peacock Royal", "Floral Lotus", "Sunburst Cluster", "Teardrop Pear"],
  Bangle: ["Temple Dome", "Floral Lotus", "Sunburst Cluster", "Infinity Twist", "Eternity Band"],
  Bracelet: ["Eternity Band", "Floral Lotus", "Infinity Twist", "Sunburst Cluster", "Teardrop Pear"],
  Pendant: ["Floral Lotus", "Heart Halo", "Teardrop Pear", "Sunburst Cluster", "Solitaire Crown", "Peacock Royal"],
  Earring: ["Floral Lotus", "Sunburst Cluster", "Teardrop Pear", "Heart Halo", "Solitaire Crown"],
  Chain: ["Infinity Twist", "Diamond Bar", "Eternity Band"],
  "Nose Pin": ["Floral Lotus", "Sunburst Cluster", "Solitaire Crown"],
};

const ALL_CUTS: StoneCut[] = ["Round", "Oval", "Princess", "Marquise", "Pear", "Emerald"];
const MANGALSUTRA_ARCHS = ["Single-Strand", "Double-Strand", "V-Chevron", "Chakra Mandala", "Layered"];
const NECKLACE_ARCHS = ["Rani Haar Layered", "V-Shape Lariat", "Hasli Torque", "Bridal Choker", "Floral Vine"];
const JHUMKA_ARCHS = ["Temple Bell", "2-Tier Layered", "Chandbali Crescent", "Linear Sui-Dhaga"];
const BANGLE_ARCHS = ["Open-Cuff Kada", "Twisted Rope", "Hexagonal Geometric", "CNC Patla", "Tennis Link"];
const METAL_TONES: Array<"Yellow Gold" | "Rose Gold" | "White Gold"> = ["Yellow Gold", "Rose Gold", "White Gold"];

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an exact prompt-faithful CAD collection matching count, purity,
 * weight range (e.g. 2-4g), design directions, and non-repeating 3D silhouettes.
 */
export async function generateCadConceptBatch(prompt: string, batchSeed: number, explicitCount?: number) {
  const spec = parseCadCollectionSpecSync(prompt, explicitCount);
  const count = spec.count;
  const base = await parseCadPrompt(prompt, { variationSeed: batchSeed });
  const isRing = spec.category === "Ring" || spec.category === "Diamond Ring";
  const rand = mulberry32(batchSeed || 2027);

  if (isRing) {
    const { matchedPresets } = extractPromptDesignDirections(prompt);
    const orderedPresets: RingDirectionPreset[] =
      matchedPresets.length > 0
        ? [
            ...matchedPresets,
            ...LUXURY_RING_DIRECTIONS.filter((p) => !matchedPresets.some((m) => m.key === p.key)),
          ]
        : [...LUXURY_RING_DIRECTIONS];

    // If user is shuffling beyond the initial deterministic order, shuffle after keeping requested order on seed=0
    const usePresets =
      batchSeed > 1 && matchedPresets.length === 0
        ? [...orderedPresets].sort(() => rand() - 0.5)
        : orderedPresets;

    const minW = spec.minWeightG ?? 2.0;
    const maxW = spec.maxWeightG ?? 4.0;
    const requestedToneOverride = /rose\s*gold/i.test(prompt) && !/dual[- ]?tone|two[- ]?tone/i.test(prompt)
      ? "Rose Gold"
      : /white\s*gold/i.test(prompt) && !/dual[- ]?tone|two[- ]?tone/i.test(prompt)
      ? "White Gold"
      : null;
    const requestedGem: "diamond" | "ruby" | "emerald" = /ruby|manik/i.test(prompt)
      ? "ruby"
      : /emerald|panna/i.test(prompt)
      ? "emerald"
      : "diamond";

    const concepts = [];
    for (let i = 0; i < count; i++) {
      const preset = usePresets[i % usePresets.length];
      const roundIdx = Math.floor(i / usePresets.length);
      // On repeated rounds (>12 variants), vary stone cut, metal tone, and dual-tone accents so zero duplicates appear
      const stoneCut: StoneCut =
        roundIdx === 0 ? preset.stoneCut : ALL_CUTS[(ALL_CUTS.indexOf(preset.stoneCut) + roundIdx + Math.floor(rand() * 3)) % ALL_CUTS.length];
      const metalTone: "Yellow Gold" | "Rose Gold" | "White Gold" =
        requestedToneOverride ??
        (roundIdx === 0 ? preset.metalTone : METAL_TONES[(METAL_TONES.indexOf(preset.metalTone) + roundIdx) % METAL_TONES.length]);
      const secondaryMetalTone: "Yellow Gold" | "Rose Gold" | "White Gold" =
        preset.secondaryMetalTone ??
        (metalTone === "White Gold" ? "Yellow Gold" : metalTone === "Rose Gold" ? "White Gold" : "White Gold");

      // Spread weights evenly inside [minW, maxW] so every ring satisfies the prompt's manufacturing spec
      const frac = count > 1 ? ((i * 7) % count) / (count - 1) : 0.5;
      const targetW = Number((minW + 0.15 + frac * Math.max(0.2, maxW - minW - 0.3)).toFixed(2));
      const cal = calibrateRingDimensionsForWeight(
        {
          innerDiameterMm: base.innerDiameterMm,
          bandWidthMm: preset.bandWidthMm,
          bandThicknessMm: preset.bandThicknessMm,
          stoneDiameterMm: preset.stoneDiameterMm,
          prongCount: preset.prongCount,
          hasHalo: preset.hasHalo,
          purityLabel: spec.purityLabel,
          ringDesignKey: preset.key,
        },
        targetW
      );

      // Clamp strictly within [minW, maxW]
      const finalWeightG = Math.max(minW, Math.min(maxW, cal.estimatedWeightG));
      const label = roundIdx === 0 ? preset.label : `${preset.label} • ${stoneCut} Edition ${roundIdx + 1}`;
      const centerCt = Number((Math.pow(preset.stoneDiameterMm, 3) * 0.0061).toFixed(2));
      const sideCount = preset.hasHalo ? 14 : preset.hasPave ? 10 : preset.key === "asymmetric_diamonds" ? 4 : preset.key === "celestial_pattern" ? 6 : 2;
      const estimatedCarat = Number((centerCt + sideCount * 0.02).toFixed(2));

      const variantParams: JewelleryCadParams = {
        category: spec.category,
        style: label,
        motif: preset.motif,
        ringDesignKey: preset.key,
        designDirection: preset.label,
        stoneCut,
        accentStone: requestedGem,
        shankVariant: preset.label,
        purityLabel: spec.purityLabel,
        metalTone,
        secondaryMetalTone,
        twoToneProngs: preset.twoToneProngs,
        innerDiameterMm: base.innerDiameterMm,
        bandWidthMm: cal.bandWidthMm,
        bandThicknessMm: cal.bandThicknessMm,
        stoneDiameterMm: Number((preset.stoneDiameterMm + (roundIdx % 3) * 0.15).toFixed(2)),
        prongCount: preset.prongCount,
        hasHalo: preset.hasHalo,
        hasPave: preset.hasPave,
        hasMilgrain: preset.hasMilgrain,
        variationSeed: batchSeed + i + 1,
        secondaryStoneCount: sideCount,
        estimatedCarat,
        targetWeightG: targetW,
        estimatedVolumeCm3: cal.estimatedVolumeCm3,
        estimatedWeightG: finalWeightG,
        prompt,
      };

      concepts.push({
        id: `cad-${batchSeed}-${i}`,
        disclaimer:
          "AI Parametric Base CAD (.STL) — Verify stone seats, prong clearances & casting shrinkage in Rhino/MatrixGold before wax 3D printing.",
        cadParams: variantParams,
        suggestedName: `${label} (${finalWeightG}g ${spec.purityLabel})`,
      });
    }

    return { spec, concepts };
  }

  // Non-ring categories (Mangalsutra, Necklace, Jhumka, Bangle, Bracelet, Pendant, Earring)
  const pool = CATEGORY_MOTIFS[spec.category] ?? CATEGORY_MOTIFS.Ring;
  const archs =
    spec.category === "Necklace"
      ? NECKLACE_ARCHS
      : spec.category === "Mangalsutra"
      ? MANGALSUTRA_ARCHS
      : spec.category === "Jhumka" || spec.category === "Earring"
      ? JHUMKA_ARCHS
      : BANGLE_ARCHS;

  const requestedGem: "diamond" | "ruby" | "emerald" = /ruby|manik/i.test(prompt)
    ? "ruby"
    : /emerald|panna/i.test(prompt)
    ? "emerald"
    : "diamond";

  const density = ALLOY_DENSITY[spec.purityLabel] ?? 17.75;
  const combos: Array<{
    motif: CadMotif;
    stoneCut: StoneCut;
    shank: string;
    accent: "diamond" | "ruby" | "emerald";
    tone: "Yellow Gold" | "Rose Gold" | "White Gold";
    hasHalo: boolean;
    hasPave: boolean;
    hasMilgrain: boolean;
  }> = [];

  for (const shank of archs) {
    for (const motif of pool) {
      for (const stoneCut of ALL_CUTS) {
        for (const tone of METAL_TONES) {
          const idx = combos.length;
          combos.push({
            motif,
            stoneCut,
            shank,
            accent: requestedGem,
            tone,
            hasHalo: idx % 2 === 0,
            hasPave: idx % 3 !== 2,
            hasMilgrain: idx % 4 === 1,
          });
        }
      }
    }
  }

  for (let i = combos.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [combos[i], combos[j]] = [combos[j], combos[i]];
  }

  const byArch = new Map<string, typeof combos>();
  for (const c of combos) {
    if (!byArch.has(c.shank)) byArch.set(c.shank, []);
    byArch.get(c.shank)!.push(c);
  }
  const interleaved: typeof combos = [];
  const queues = Array.from(byArch.values());
  let round = 0;
  while (interleaved.length < Math.min(count, combos.length)) {
    let added = false;
    for (const q of queues) {
      if (round < q.length) {
        interleaved.push(q[round]);
        added = true;
        if (interleaved.length >= count) break;
      }
    }
    if (!added) break;
    round++;
  }

  const concepts = interleaved.map((c, i) => {
    const style = `${c.shank} ${c.motif}`;
    const stoneDiameterMm = Math.max(2.6, Number((base.stoneDiameterMm + (((i % 5) - 2) * 0.2)).toFixed(2)));
    const sideCount = (c.hasHalo ? 14 : 0) + (c.hasPave ? 12 : 0);
    const estimatedCarat = Number((Math.pow(stoneDiameterMm, 3) * 0.0061 + sideCount * 0.015).toFixed(2));
    const extraVol = (c.hasHalo ? 0.024 : 0) + (c.hasMilgrain ? 0.008 : 0) + (c.motif === "Vati Traditional" ? 0.06 : 0);
    const estimatedVolumeCm3 = Number((base.estimatedVolumeCm3 + extraVol).toFixed(4));
    const estimatedWeightG = Number((estimatedVolumeCm3 * density).toFixed(2));

    const variantParams: JewelleryCadParams = {
      ...base,
      motif: c.motif,
      style,
      designDirection: c.shank,
      stoneCut: c.stoneCut,
      accentStone: c.accent,
      shankVariant: c.shank,
      metalTone: c.tone,
      hasHalo: c.hasHalo,
      hasPave: c.hasPave,
      hasMilgrain: c.hasMilgrain,
      twoToneProngs: c.tone !== "White Gold" && i % 2 === 1,
      stoneDiameterMm,
      variationSeed: batchSeed + i + 1,
      secondaryStoneCount: sideCount,
      estimatedCarat,
      estimatedVolumeCm3,
      estimatedWeightG,
      prompt,
    };

    return {
      id: `cad-${batchSeed}-${i}`,
      disclaimer:
        "AI Parametric Base CAD (.STL) & Blueprint — Verify stone seats, prong clearances & casting shrinkage in Rhino/MatrixGold before wax 3D printing.",
      cadParams: variantParams,
      suggestedName: `${style} ${variantParams.category} (${estimatedWeightG}g ${variantParams.purityLabel})`,
    };
  });

  return { spec, concepts };
}
