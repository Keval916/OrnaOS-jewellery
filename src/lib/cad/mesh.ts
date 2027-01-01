export type CadCategory =
  | "Ring"
  | "Diamond Ring"
  | "Mangalsutra"
  | "Necklace"
  | "Bangle"
  | "Pendant"
  | "Earring"
  | "Jhumka"
  | "Bracelet"
  | "Chain"
  | "Nose Pin";

export type CadMotif =
  | "Solitaire Crown"
  | "Floral Lotus"
  | "Infinity Twist"
  | "Peacock Royal"
  | "Heart Halo"
  | "Sunburst Cluster"
  | "Vati Traditional"
  | "Diamond Bar"
  | "Teardrop Pear"
  | "Three-Stone Trilogy"
  | "Bridal Choker"
  | "Temple Dome"
  | "Eternity Band";

export type RingDesignKey =
  | "organic_sculptural"
  | "asymmetric_diamonds"
  | "abstract_floral"
  | "floating_illusion"
  | "minimalist_geometric"
  | "modern_indian"
  | "dual_tone_gold"
  | "negative_space"
  | "contemporary_nature"
  | "futuristic_crossover"
  | "celestial_pattern"
  | "interlocking_architectural"
  | "classic_solitaire"
  | "split_shank"
  | "criss_cross"
  | "tiara_chevron"
  | "toi_et_moi"
  | "twisted_rope";

export type StoneCut = "Round" | "Oval" | "Princess" | "Marquise" | "Pear" | "Emerald";

export type CadMaterial =
  | "gold"
  | "rose_gold"
  | "white_gold"
  | "diamond"
  | "black_bead"
  | "pearl"
  | "ruby"
  | "emerald";

export interface JewelleryCadParams {
  category: CadCategory;
  style: string;
  motif: CadMotif;
  ringDesignKey?: RingDesignKey;
  designDirection?: string;
  stoneCut: StoneCut;
  accentStone?: "diamond" | "ruby" | "emerald";
  shankVariant?: string;
  purityLabel: string;
  metalTone: "Yellow Gold" | "Rose Gold" | "White Gold";
  secondaryMetalTone?: "Yellow Gold" | "Rose Gold" | "White Gold";
  twoToneProngs: boolean;
  innerDiameterMm: number;
  bandWidthMm: number;
  bandThicknessMm: number;
  stoneDiameterMm: number;
  prongCount: number;
  hasHalo: boolean;
  hasPave: boolean;
  hasMilgrain: boolean;
  variationSeed: number;
  secondaryStoneCount: number;
  estimatedCarat: number;
  targetWeightG: number;
  estimatedVolumeCm3: number;
  estimatedWeightG: number;
  prompt: string;
}

export interface CadCollectionSpec {
  category: CadCategory;
  count: number;
  purityLabel: string;
  metalTone: "Yellow Gold" | "Rose Gold" | "White Gold";
  minWeightG: number | null;
  maxWeightG: number | null;
  backgroundTheme: "white" | "dark";
  gridCols: number;
  gridRows: number;
  cleanPresentation: boolean;
  viewAngle: "three-quarter" | "iso" | "front" | "top" | "side";
  directionsDetected: string[];
  summary: string;
}

export interface Triangle3D {
  v1: [number, number, number];
  v2: [number, number, number];
  v3: [number, number, number];
  mat?: CadMaterial;
}

export const ALLOY_DENSITY: Record<string, number> = {
  "24K (999)": 19.32,
  "22K (916)": 17.75,
  "18K (750)": 15.58,
  "14K (585)": 13.07,
  "Silver 999": 10.49,
};

type Vec3 = [number, number, number];

function pushTri(tris: Triangle3D[], v1: Vec3, v2: Vec3, v3: Vec3, mat: CadMaterial = "gold") {
  tris.push({ v1, v2, v3, mat });
}

function pushQuad(tris: Triangle3D[], a: Vec3, b: Vec3, c: Vec3, d: Vec3, mat: CadMaterial = "gold") {
  tris.push({ v1: a, v2: b, v3: c, mat });
  tris.push({ v1: a, v2: c, v3: d, mat });
}

function addVec(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subVec(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scaleVec(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function crossVec(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normVec(a: Vec3): Vec3 {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}

function addSphere(tris: Triangle3D[], cx: number, cy: number, cz: number, r: number, mat: CadMaterial, segsU = 12, segsV = 8) {
  for (let i = 0; i < segsV; i++) {
    const t0 = (i / segsV) * Math.PI;
    const t1 = ((i + 1) / segsV) * Math.PI;
    for (let j = 0; j < segsU; j++) {
      const p0 = (j / segsU) * Math.PI * 2;
      const p1 = ((j + 1) / segsU) * Math.PI * 2;
      const pt = (t: number, p: number): Vec3 => [
        cx + r * Math.sin(t) * Math.cos(p),
        cy + r * Math.cos(t),
        cz + r * Math.sin(t) * Math.sin(p),
      ];
      if (i === 0) {
        pushTri(tris, pt(0, 0), pt(t1, p1), pt(t1, p0), mat);
      } else if (i === segsV - 1) {
        pushTri(tris, pt(t0, p0), pt(t0, p1), pt(Math.PI, 0), mat);
      } else {
        pushQuad(tris, pt(t0, p0), pt(t0, p1), pt(t1, p1), pt(t1, p0), mat);
      }
    }
  }
}

function addCylinderSegment(
  tris: Triangle3D[],
  p0: Vec3,
  p1: Vec3,
  r0: number,
  r1: number,
  mat: CadMaterial,
  segs = 8,
  capEnds = true
) {
  const d = subVec(p1, p0);
  const u = normVec(d);
  const up: Vec3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const aVec = normVec(crossVec(u, up));
  const bVec = crossVec(u, aVec);

  const ring0: Vec3[] = [];
  const ring1: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const ang = (i / segs) * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const n = addVec(scaleVec(aVec, ca), scaleVec(bVec, sa));
    ring0.push(addVec(p0, scaleVec(n, r0)));
    ring1.push(addVec(p1, scaleVec(n, r1)));
  }

  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    pushQuad(tris, ring0[i], ring0[j], ring1[j], ring1[i], mat);
    if (capEnds) {
      pushTri(tris, p0, ring0[j], ring0[i], mat);
      pushTri(tris, p1, ring1[i], ring1[j], mat);
    }
  }
}

function addPolylineTube(
  tris: Triangle3D[],
  pts: Vec3[],
  radius: number | ((i: number, total: number) => number),
  mat: CadMaterial,
  segs = 10
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const r0 = typeof radius === "function" ? radius(i, pts.length) : radius;
    const r1 = typeof radius === "function" ? radius(i + 1, pts.length) : radius;
    addCylinderSegment(tris, pts[i], pts[i + 1], r0, r1, mat, segs, i === 0 || i === pts.length - 2);
  }
}

/**
 * Smooth swept elliptical comfort-fit ring band along arbitrary angle range & radial/Z profiles.
 * Uses parallel-transport style radial framing so sculptural luxury bands have zero kinks.
 */
function addSculptedBand(
  tris: Triangle3D[],
  opts: {
    R: number;
    rx: number;
    ry: number;
    mat: CadMaterial;
    uStart?: number;
    uEnd?: number;
    segsU?: number;
    segsV?: number;
    closed?: boolean;
    rOffset?: (u: number) => number;
    zOffset?: (u: number) => number;
    rxScale?: (u: number) => number;
    ryScale?: (u: number) => number;
    comfortFlat?: number; // 0 = round/ellipse, 0.35 = crisp architectural bevel
    twistFn?: (u: number) => number;
  }
) {
  const uStart = opts.uStart ?? 0;
  const uEnd = opts.uEnd ?? Math.PI * 2;
  const closed = opts.closed ?? Math.abs(uEnd - uStart - Math.PI * 2) < 0.001;
  const segsU = opts.segsU ?? 60;
  const segsV = opts.segsV ?? 14;
  const flat = opts.comfortFlat ?? 0.12;

  const evalRing = (u: number): Vec3[] => {
    const rad = opts.R + (opts.rOffset ? opts.rOffset(u) : 0);
    const zOff = opts.zOffset ? opts.zOffset(u) : 0;
    const rxs = opts.rx * (opts.rxScale ? opts.rxScale(u) : 1);
    const rys = opts.ry * (opts.ryScale ? opts.ryScale(u) : 1);
    const tw = opts.twistFn ? opts.twistFn(u) : 0;
    const cosTw = Math.cos(tw);
    const sinTw = Math.sin(tw);
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const ring: Vec3[] = [];
    for (let j = 0; j < segsV; j++) {
      const v = (j / segsV) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      // Slight superellipse flattening for luxury comfort-fit / architectural edges
      const scv = Math.sign(cv) * Math.pow(Math.abs(cv), 1 - flat);
      const ssv = Math.sign(sv) * Math.pow(Math.abs(sv), 1 - flat);
      const lr = rxs * (scv * cosTw - ssv * sinTw);
      const lz = rys * (scv * sinTw + ssv * cosTw);
      ring.push([(rad + lr) * cu, (rad + lr) * su, zOff + lz]);
    }
    return ring;
  };

  const rings: Vec3[][] = [];
  const steps = closed ? segsU : segsU + 1;
  for (let i = 0; i < steps; i++) {
    const u = uStart + (i / segsU) * (uEnd - uStart);
    rings.push(evalRing(u));
  }

  for (let i = 0; i < segsU; i++) {
    const r0 = rings[i];
    const r1 = rings[(i + 1) % rings.length];
    for (let j = 0; j < segsV; j++) {
      const jn = (j + 1) % segsV;
      pushQuad(tris, r0[j], r1[j], r1[jn], r0[jn], opts.mat);
    }
  }

  if (!closed) {
    // Cap both open ends cleanly
    const capEnd = (ring: Vec3[], reverse: boolean) => {
      let cx = 0, cy = 0, cz = 0;
      for (const p of ring) {
        cx += p[0]; cy += p[1]; cz += p[2];
      }
      const center: Vec3 = [cx / ring.length, cy / ring.length, cz / ring.length];
      for (let j = 0; j < ring.length; j++) {
        const jn = (j + 1) % ring.length;
        if (reverse) pushTri(tris, center, ring[jn], ring[j], opts.mat);
        else pushTri(tris, center, ring[j], ring[jn], opts.mat);
      }
    };
    capEnd(rings[0], true);
    capEnd(rings[rings.length - 1], false);
  }
}

function addBoxRotated(
  tris: Triangle3D[],
  center: Vec3,
  wx: number,
  wy: number,
  wz: number,
  rotY: number,
  rotZ: number,
  mat: CadMaterial
) {
  const hx = wx / 2, hy = wy / 2, hz = wz / 2;
  const local: Vec3[] = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
  const world = local.map(([x, y, z]): Vec3 => {
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const x2 = x1 * cz - y * sz;
    const y2 = x1 * sz + y * cz;
    return [center[0] + x2, center[1] + y2, center[2] + z1];
  });
  pushQuad(tris, world[4], world[5], world[6], world[7], mat);
  pushQuad(tris, world[1], world[0], world[3], world[2], mat);
  pushQuad(tris, world[0], world[1], world[5], world[4], mat);
  pushQuad(tris, world[3], world[2], world[6], world[7], mat);
  pushQuad(tris, world[1], world[2], world[6], world[5], mat);
  pushQuad(tris, world[0], world[4], world[7], world[3], mat);
}

/**
 * Faceted luxury gemstone with crown star/bezel, girdle, and deep pavilion.
 */
function addCutGemstone(
  tris: Triangle3D[],
  cx: number,
  cy: number,
  cz: number,
  diameterMm: number,
  mat: CadMaterial = "diamond",
  axis: "y" | "z" = "y",
  cut: StoneCut = "Round",
  yawRad = 0
) {
  const r = diameterMm / 2;
  const rTable = r * 0.56;
  const hCrown = r * 0.35;
  const hGirdle = r * 0.08;
  const hPavilion = r * 0.85;
  const facets = cut === "Princess" || cut === "Emerald" ? 8 : 16;

  const shapeScale = (angle: number): [number, number] => {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    if (cut === "Oval") return [ca * 0.8, sa * 1.28];
    if (cut === "Marquise") return [ca * 0.58 * (1 - 0.2 * Math.abs(sa)), sa * 1.55];
    if (cut === "Pear") {
      const pinch = sa > 0 ? 1 - 0.48 * sa : 1 + 0.14 * Math.abs(sa);
      return [ca * 0.84 * pinch, sa * 1.32];
    }
    if (cut === "Princess" || cut === "Emerald") {
      const sq = 1 / Math.max(Math.abs(ca), Math.abs(sa), 0.72);
      return [ca * sq * (cut === "Emerald" ? 0.74 : 0.9), sa * sq * (cut === "Emerald" ? 1.2 : 0.9)];
    }
    return [ca, sa];
  };

  const cyaw = Math.cos(yawRad);
  const syaw = Math.sin(yawRad);

  const toWorld = (lx: number, ly: number, lz: number): Vec3 => {
    const rx = lx * cyaw - lz * syaw;
    const rz = lx * syaw + lz * cyaw;
    return axis === "y" ? [cx + rx, cy + ly, cz + rz] : [cx + rx, cy + rz, cz + ly];
  };

  const tableCenter = toWorld(0, hCrown, 0);
  const culet = toWorld(0, -hGirdle - hPavilion, 0);

  for (let i = 0; i < facets; i++) {
    const offset = cut === "Princess" || cut === "Emerald" ? Math.PI / 8 : 0;
    const a0 = (i / facets) * Math.PI * 2 + offset;
    const a1 = ((i + 1) / facets) * Math.PI * 2 + offset;
    const [sx0, sz0] = shapeScale(a0);
    const [sx1, sz1] = shapeScale(a1);

    const t0 = toWorld(rTable * sx0, hCrown, rTable * sz0);
    const t1 = toWorld(rTable * sx1, hCrown, rTable * sz1);
    const gTop0 = toWorld(r * sx0, 0, r * sz0);
    const gTop1 = toWorld(r * sx1, 0, r * sz1);
    const gBot0 = toWorld(r * sx0, -hGirdle, r * sz0);
    const gBot1 = toWorld(r * sx1, -hGirdle, r * sz1);

    pushTri(tris, tableCenter, t1, t0, mat);
    pushQuad(tris, t0, t1, gTop1, gTop0, mat);
    pushQuad(tris, gTop0, gTop1, gBot1, gBot0, mat);
    pushTri(tris, gBot0, gBot1, culet, mat);
  }
}

/**
 * Low-profile bezel collar + diamond for organic, minimalist, negative-space, and modern Indian rings.
 */
function addBezelStone(
  tris: Triangle3D[],
  cx: number,
  cy: number,
  cz: number,
  stoneDiamMm: number,
  metalMat: CadMaterial,
  stoneMat: CadMaterial,
  cut: StoneCut = "Round",
  yawRad = 0,
  wallHeight = 1.05
) {
  const sr = stoneDiamMm / 2;
  const segs = cut === "Princess" || cut === "Emerald" ? 12 : 22;
  const shapeScale = (angle: number): [number, number] => {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    if (cut === "Oval") return [ca * 0.8, sa * 1.28];
    if (cut === "Marquise") return [ca * 0.58 * (1 - 0.2 * Math.abs(sa)), sa * 1.55];
    if (cut === "Pear") return [ca * 0.84 * (sa > 0 ? 1 - 0.48 * sa : 1 + 0.14 * Math.abs(sa)), sa * 1.32];
    if (cut === "Princess" || cut === "Emerald") {
      const sq = 1 / Math.max(Math.abs(ca), Math.abs(sa), 0.72);
      return [ca * sq * (cut === "Emerald" ? 0.74 : 0.9), sa * sq * (cut === "Emerald" ? 1.2 : 0.9)];
    }
    return [ca, sa];
  };
  const cyaw = Math.cos(yawRad), syaw = Math.sin(yawRad);
  const toPt = (lx: number, ly: number, lz: number): Vec3 => [
    cx + lx * cyaw - lz * syaw,
    cy + ly,
    cz + lx * syaw + lz * cyaw,
  ];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const [sx0, sz0] = shapeScale(a0);
    const [sx1, sz1] = shapeScale(a1);
    const oScale = 1.18;
    const iScale = 0.96;
    const bOut0 = toPt(sr * oScale * sx0, -wallHeight * 0.45, sr * oScale * sz0);
    const bOut1 = toPt(sr * oScale * sx1, -wallHeight * 0.45, sr * oScale * sz1);
    const tOut0 = toPt(sr * oScale * sx0, wallHeight * 0.55, sr * oScale * sz0);
    const tOut1 = toPt(sr * oScale * sx1, wallHeight * 0.55, sr * oScale * sz1);
    const tIn0 = toPt(sr * iScale * sx0, wallHeight * 0.55, sr * iScale * sz0);
    const tIn1 = toPt(sr * iScale * sx1, wallHeight * 0.55, sr * iScale * sz1);
    pushQuad(tris, bOut0, bOut1, tOut1, tOut0, metalMat);
    pushQuad(tris, tOut0, tOut1, tIn1, tIn0, metalMat);
    pushTri(tris, toPt(0, -wallHeight * 0.45, 0), bOut1, bOut0, metalMat);
  }
  addCutGemstone(tris, cx, cy + wallHeight * 0.45, cz, stoneDiamMm, stoneMat, "y", cut, yawRad);
}

/**
 * Curved sculpted gold leaf blade used in abstract floral & nature-inspired rings.
 */
function addSculptedLeaf(
  tris: Triangle3D[],
  origin: Vec3,
  dirAngleXZ: number,
  lengthMm: number,
  maxWidthMm: number,
  liftMm: number,
  mat: CadMaterial
) {
  const segs = 10;
  const cd = Math.cos(dirAngleXZ), sd = Math.sin(dirAngleXZ);
  const px = -sd, pz = cd;
  const topPts: Vec3[][] = [];
  const botPts: Vec3[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = Math.sin(t * Math.PI) * maxWidthMm;
    const h = Math.sin(t * Math.PI) * liftMm + t * liftMm * 0.25;
    const th = 0.28 + Math.sin(t * Math.PI) * 0.26;
    const cx = origin[0] + cd * t * lengthMm;
    const cz = origin[2] + sd * t * lengthMm;
    const cy = origin[1] + h;
    topPts.push([
      [cx - px * w, cy, cz - pz * w],
      [cx, cy + th, cz],
      [cx + px * w, cy, cz + pz * w],
    ]);
    botPts.push([
      [cx - px * w, cy - 0.08, cz - pz * w],
      [cx, cy - th * 0.8, cz],
      [cx + px * w, cy - 0.08, cz + pz * w],
    ]);
  }
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < 2; k++) {
      pushQuad(tris, topPts[i][k], topPts[i + 1][k], topPts[i + 1][k + 1], topPts[i][k + 1], mat);
      pushQuad(tris, botPts[i][k + 1], botPts[i + 1][k + 1], botPts[i + 1][k], botPts[i][k], mat);
    }
  }
}

function addFloralPetals(
  tris: Triangle3D[],
  cx: number,
  cy: number,
  cz: number,
  radiusMm: number,
  petalCount: number,
  metalMat: CadMaterial,
  stoneMat: CadMaterial,
  axis: "y" | "z" = "y"
) {
  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2;
    const px = cx + radiusMm * Math.cos(a);
    const py = axis === "y" ? cy : cy + radiusMm * Math.sin(a);
    const pz = axis === "y" ? cz + radiusMm * Math.sin(a) : cz;
    const inX = cx + radiusMm * 0.45 * Math.cos(a);
    const inY = axis === "y" ? cy - 0.3 : cy + radiusMm * 0.45 * Math.sin(a);
    const inZ = axis === "y" ? cz + radiusMm * 0.45 * Math.sin(a) : cz - 0.3;

    addCylinderSegment(tris, [inX, inY, inZ], [px, py, pz], 0.88, 1.25, metalMat, 8);
    addCutGemstone(tris, px, py + (axis === "y" ? 0.6 : 0), pz + (axis === "z" ? 0.6 : 0), 2.0, stoneMat, axis, "Marquise");
  }
}

function addStoneSettingHead(
  tris: Triangle3D[],
  cx: number,
  cy: number,
  cz: number,
  stoneDiamMm: number,
  prongCount: number,
  metalMat: CadMaterial,
  prongMat: CadMaterial,
  stoneMat: CadMaterial,
  hasHalo: boolean,
  axis: "y" | "z" = "y",
  cut: StoneCut = "Round",
  yawRad = 0
) {
  if (stoneDiamMm <= 0) return;
  const sr = stoneDiamMm / 2;
  const seatOffset = sr * 0.45;

  const segs = 20;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    for (const tier of [0.15, 0.7]) {
      const rTier = sr * (0.68 + tier * 0.25);
      const p0: Vec3 =
        axis === "y"
          ? [cx + rTier * Math.cos(a0), cy + tier, cz + rTier * Math.sin(a0)]
          : [cx + rTier * Math.cos(a0), cy + rTier * Math.sin(a0), cz + tier];
      const p1: Vec3 =
        axis === "y"
          ? [cx + rTier * Math.cos(a1), cy + tier, cz + rTier * Math.sin(a1)]
          : [cx + rTier * Math.cos(a1), cy + rTier * Math.sin(a1), cz + tier];
      addCylinderSegment(tris, p0, p1, 0.32, 0.32, prongMat, 6, false);
    }
  }

  if (axis === "y") {
    addCutGemstone(tris, cx, cy + seatOffset + sr * 0.35, cz, stoneDiamMm, stoneMat, "y", cut, yawRad);
  } else {
    addCutGemstone(tris, cx, cy, cz + seatOffset + sr * 0.35, stoneDiamMm, stoneMat, "z", cut, yawRad);
  }

  const prongs = Math.max(4, prongCount || 4);
  for (let p = 0; p < prongs; p++) {
    const ang = (p / prongs) * Math.PI * 2 + Math.PI / prongs + yawRad;
    const baseR = sr * 0.74;
    const midR = sr * 1.03;
    const tipR = sr * 0.85;
    if (axis === "y") {
      const bPt: Vec3 = [cx + baseR * Math.cos(ang), cy - 0.35, cz + baseR * Math.sin(ang)];
      const mPt: Vec3 = [cx + midR * Math.cos(ang), cy + seatOffset + sr * 0.34, cz + midR * Math.sin(ang)];
      const tPt: Vec3 = [cx + tipR * Math.cos(ang), cy + seatOffset + sr * 0.58, cz + tipR * Math.sin(ang)];
      addCylinderSegment(tris, bPt, mPt, 0.4, 0.34, prongMat, 6);
      addCylinderSegment(tris, mPt, tPt, 0.34, 0.19, prongMat, 6);
    } else {
      const bPt: Vec3 = [cx + baseR * Math.cos(ang), cy + baseR * Math.sin(ang), cz - 0.35];
      const mPt: Vec3 = [cx + midR * Math.cos(ang), cy + midR * Math.sin(ang), cz + seatOffset + sr * 0.34];
      const tPt: Vec3 = [cx + tipR * Math.cos(ang), cy + tipR * Math.sin(ang), cz + seatOffset + sr * 0.58];
      addCylinderSegment(tris, bPt, mPt, 0.4, 0.34, prongMat, 6);
      addCylinderSegment(tris, mPt, tPt, 0.34, 0.19, prongMat, 6);
    }
  }

  if (hasHalo) {
    const haloCount = 14;
    const haloR = sr + 1.4;
    for (let h = 0; h < haloCount; h++) {
      const ang = (h / haloCount) * Math.PI * 2;
      if (axis === "y") {
        const hx = cx + haloR * Math.cos(ang);
        const hz = cz + haloR * Math.sin(ang);
        addCylinderSegment(tris, [hx, cy - 0.2, hz], [hx, cy + seatOffset, hz], 0.65, 0.72, metalMat, 6);
        addCutGemstone(tris, hx, cy + seatOffset + 0.16, hz, 1.3, "diamond", "y", "Round");
      } else {
        const hx = cx + haloR * Math.cos(ang);
        const hy = cy + haloR * Math.sin(ang);
        addCylinderSegment(tris, [hx, hy, cz - 0.2], [hx, hy, cz + seatOffset], 0.65, 0.72, metalMat, 6);
        addCutGemstone(tris, hx, hy, cz + seatOffset + 0.16, 1.3, "diamond", "z", "Round");
      }
    }
  }
}

function toneToMat(tone?: "Yellow Gold" | "Rose Gold" | "White Gold"): CadMaterial {
  if (tone === "Rose Gold") return "rose_gold";
  if (tone === "White Gold") return "white_gold";
  return "gold";
}

function resolveMetalMat(params: JewelleryCadParams): CadMaterial {
  return toneToMat(params.metalTone);
}

function resolveStoneMat(params: JewelleryCadParams): CadMaterial {
  if (params.accentStone) return params.accentStone;
  if (/ruby|manik|માણેક|माणिक/i.test(params.prompt)) return "ruby";
  if (/emerald|panna|પન્ના|पन्ना/i.test(params.prompt)) return "emerald";
  return "diamond";
}

function addPaveShoulders(
  tris: Triangle3D[],
  R: number,
  rx: number,
  stoneMat: CadMaterial,
  zFn: (u: number) => number,
  mirrorZ = false
) {
  const angles = [0.28, 0.45, 0.62, 0.79, 0.96, Math.PI - 0.28, Math.PI - 0.45, Math.PI - 0.62, Math.PI - 0.79, Math.PI - 0.96];
  for (const u of angles) {
    const sr = R + rx + 0.12;
    const z = zFn(u);
    addCutGemstone(tris, sr * Math.cos(u), sr * Math.sin(u), z, 1.25, stoneMat, "y", "Round");
    if (mirrorZ) addCutGemstone(tris, sr * Math.cos(u), sr * Math.sin(u), -z, 1.25, stoneMat, "y", "Round");
  }
}

/* ============================================================================
 * 1. RINGS & DIAMOND RINGS — 12 LUXURY 2027 ARCHITECTURES + 6 CLASSIC SHANKS
 * ============================================================================ */
function buildRingOrDiamondRingMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const R = params.innerDiameterMm / 2 + params.bandThicknessMm / 2;
  const rx = params.bandThicknessMm / 2;
  const ry = params.bandWidthMm / 2;
  const secondMetal: CadMaterial = params.secondaryMetalTone
    ? toneToMat(params.secondaryMetalTone)
    : metal === "white_gold"
    ? "gold"
    : "white_gold";
  const prongMat: CadMaterial = params.twoToneProngs ? "white_gold" : metal;
  const topY = R + rx;
  const sd = Math.max(3.0, params.stoneDiameterMm);
  const key = params.ringDesignKey;

  // --- 12 LUXURY 2027 COLLECTION ARCHITECTURES ---
  if (key === "organic_sculptural") {
    // Fluid molten-gold sculptural ribbon with undulating width & offset bezel Oval diamond
    addSculptedBand(tris, {
      R, rx, ry: ry * 1.05, mat: metal, comfortFlat: 0.04,
      rOffset: (u) => Math.sin(u * 2) * 0.45 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.7,
      zOffset: (u) => Math.sin(u) * 1.65 + Math.cos(u * 2) * 0.45,
      rxScale: (u) => 0.85 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.55,
      ryScale: (u) => 0.78 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.95,
    });
    // Secondary molten ridge wrapping shoulder
    addSculptedBand(tris, {
      R: R + 0.15, rx: rx * 0.55, ry: ry * 0.48, mat: metal,
      uStart: Math.PI * 0.18, uEnd: Math.PI * 0.82, closed: false, segsU: 32,
      rOffset: (u) => Math.sin((u - Math.PI * 0.18) * 1.55) * 0.65,
      zOffset: (u) => -Math.sin(u) * 1.85,
    });
    addBezelStone(tris, -0.35, topY + 0.85, 0.95, sd * 1.05, metal, stoneMat, "Oval", 0.35, 1.2);
    addBezelStone(tris, 2.95, topY + 0.25, -1.25, 2.1, metal, "diamond", "Round", 0, 0.85);
    return;
  }

  if (key === "asymmetric_diamonds") {
    // Sweeping bypass asymmetric shank + diagonal stepping constellation of 5 mixed-cut diamonds
    addSculptedBand(tris, {
      R, rx: rx * 0.95, ry: ry * 0.92, mat: metal,
      zOffset: (u) => Math.sin(u - 0.3) * 1.15,
      ryScale: (u) => 0.85 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.35,
    });
    const cluster: Array<[number, number, number, StoneCut, number]> = [
      [-3.1, 1.75, 2.4, "Pear", -0.4],
      [-1.0, 0.35, sd * 0.95, "Oval", 0.25],
      [1.45, -0.85, 3.0, "Marquise", -0.55],
      [3.35, -1.85, 2.0, "Round", 0],
      [0.4, 2.2, 1.9, "Round", 0],
    ];
    for (const [ox, oz, diam, cut, yaw] of cluster) {
      const yDrop = Math.sqrt(Math.max(0.1, R * R - ox * ox)) - R;
      addStoneSettingHead(tris, ox, topY + yDrop + 0.2, oz, diam, 4, metal, prongMat, stoneMat, false, "y", cut, yaw);
    }
    return;
  }

  if (key === "abstract_floral") {
    // Contemporary sculptural open-petal lotus embracing center diamond + sweeping leaf shoulders
    addSculptedBand(tris, {
      R, rx, ry: ry * 0.9, mat: metal,
      uStart: Math.PI * 0.56, uEnd: Math.PI * 2.44, closed: false, segsU: 56,
      rOffset: (u) => Math.pow(Math.max(0, Math.sin(u)), 3) * 0.5,
      zOffset: (u) => (Math.sin(u) > 0.5 ? Math.cos(u) * 2.4 : 0),
    });
    // 5 curved sculptural lotus petals curving upward around the center gem
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.25;
      addSculptedLeaf(tris, [Math.cos(a) * 1.4, topY + 0.15, Math.sin(a) * 1.4], a, 4.4, 1.35, 1.35, metal);
    }
    addStoneSettingHead(tris, 0, topY + 0.65, 0, sd * 0.92, 6, metal, prongMat, stoneMat, false, "y", "Round");
    addBezelStone(tris, -3.5, topY - 0.15, 1.6, 2.2, metal, "diamond", "Marquise", 0.5, 0.85);
    addBezelStone(tris, 3.5, topY - 0.15, -1.6, 2.2, metal, "diamond", "Marquise", 0.5, 0.85);
    return;
  }

  if (key === "floating_illusion") {
    // Open architectural tension-arch suspending a sparkling Emerald/Princess center + 2 floating side diamonds
    addSculptedBand(tris, {
      R, rx: rx * 1.02, ry: ry * 1.08, mat: metal, comfortFlat: 0.3,
      uStart: Math.PI * 0.62, uEnd: Math.PI * 2.38, closed: false, segsU: 56,
      rxScale: (u) => 0.85 + Math.pow(Math.max(0, Math.sin(u)), 3) * 0.45,
    });
    // Ultra-low hidden tension cradle bridge inside ring thickness
    addCylinderSegment(tris, [-3.6, topY - 0.55, 0], [3.6, topY - 0.55, 0], 0.42, 0.42, secondMetal, 8);
    // Suspended center diamond + delicate illusion collar + two floating flanking rounds
    addStoneSettingHead(tris, 0, topY + 0.55, 0, sd * 1.08, 4, secondMetal, secondMetal, stoneMat, false, "y", params.stoneCut === "Round" ? "Emerald" : params.stoneCut);
    addCylinderSegment(tris, [-3.0, topY - 0.25, 0], [-2.5, topY + 0.4, 0], 0.28, 0.22, secondMetal, 6);
    addCylinderSegment(tris, [3.0, topY - 0.25, 0], [2.5, topY + 0.4, 0], 0.28, 0.22, secondMetal, 6);
    addCutGemstone(tris, -2.5, topY + 0.65, 0.15, 2.2, "diamond", "y", "Round");
    addCutGemstone(tris, 2.5, topY + 0.65, -0.15, 2.2, "diamond", "y", "Round");
    return;
  }

  if (key === "minimalist_geometric") {
    // Crisp architectural knife-edge band with elevated hollow rectangular bar gallery & Emerald-cut solitaire
    addSculptedBand(tris, {
      R, rx: rx * 0.96, ry: ry * 1.05, mat: metal, comfortFlat: 0.48,
      zOffset: () => 0,
    });
    // Clean geometric rectangular frame around top center
    const fw = 5.4, fd = 3.8, fh = 0.65;
    addBoxRotated(tris, [0, topY + 0.45, -fd / 2], fw, fh, 0.58, 0, 0, metal);
    addBoxRotated(tris, [0, topY + 0.45, fd / 2], fw, fh, 0.58, 0, 0, metal);
    addBoxRotated(tris, [-fw / 2, topY + 0.45, 0], 0.58, fh, fd + 0.58, 0, 0, metal);
    addBoxRotated(tris, [fw / 2, topY + 0.45, 0], 0.58, fh, fd + 0.58, 0, 0, metal);
    // Step-cut center + sleek baguette side accents
    addBezelStone(tris, 0, topY + 0.72, 0, sd * 0.92, metal, stoneMat, "Emerald", 0, 0.85);
    addBoxRotated(tris, [-4.1, topY + 0.12, 0], 2.1, 0.6, 1.35, 0, 0.36, "diamond");
    addBoxRotated(tris, [4.1, topY + 0.12, 0], 2.1, 0.6, 1.35, 0, -0.36, "diamond");
    return;
  }

  if (key === "modern_indian") {
    // Contemporary sleek Indian Chandbali-inspired arc + domed crown + delicate milgrain & pearl/gold drop beads
    addSculptedBand(tris, {
      R, rx: rx * 0.98, ry: ry * 1.02, mat: metal,
      rOffset: (u) => Math.pow(Math.max(0, Math.sin(u)), 4) * 0.75,
    });
    // Twin curved crescent filigree arcs framing the center stone
    for (const side of [-1, 1]) {
      const arcPts: Vec3[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const ang = -Math.PI * 0.42 + t * Math.PI * 0.84;
        arcPts.push([
          side * (1.8 + Math.cos(ang) * 2.55),
          topY + 0.35 + Math.abs(Math.sin(ang)) * 0.25,
          Math.sin(ang) * 3.1,
        ]);
      }
      addPolylineTube(tris, arcPts, (i, tot) => 0.48 - Math.abs(i / (tot - 1) - 0.5) * 0.24, metal, 8);
      // 3 integrated fine gold granulation beads per side
      for (const a of [-0.6, 0, 0.6]) {
        addSphere(tris, side * (4.4 + Math.cos(a) * 0.55), topY + 0.3, Math.sin(a) * 2.4, 0.48, metal, 8, 6);
      }
    }
    // Fine milgrain rim along band edges
    for (let i = 0; i < 32; i++) {
      const u = (i / 32) * Math.PI * 2;
      addSphere(tris, (R + rx * 0.75) * Math.cos(u), (R + rx * 0.75) * Math.sin(u), ry * 0.95, 0.22, metal, 6, 4);
      addSphere(tris, (R + rx * 0.75) * Math.cos(u), (R + rx * 0.75) * Math.sin(u), -ry * 0.95, 0.22, metal, 6, 4);
    }
    addBezelStone(tris, 0, topY + 0.75, 0, sd * 0.95, metal, stoneMat, "Pear", 0, 1.05);
    addBezelStone(tris, 0, topY + 0.35, -3.5, 2.0, metal, "diamond", "Round", 0, 0.75);
    addBezelStone(tris, 0, topY + 0.35, 3.5, 2.0, metal, "diamond", "Round", 0, 0.75);
    return;
  }

  if (key === "dual_tone_gold") {
    // True two-metal sculptural band: polished Yellow/Rose Gold ribbon + gleaming White Gold pavé ribbon
    addSculptedBand(tris, {
      R, rx: rx * 0.9, ry: ry * 0.62, mat: "gold",
      zOffset: (u) => Math.sin(u * 2) * 1.45,
      ryScale: (u) => 0.9 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.35,
    });
    addSculptedBand(tris, {
      R: R + 0.08, rx: rx * 0.88, ry: ry * 0.62, mat: secondMetal,
      zOffset: (u) => -Math.sin(u * 2) * 1.45,
    });
    // Pavé diamonds strictly along the White Gold ribbon shoulder
    addPaveShoulders(tris, R + 0.08, rx * 0.88, "diamond", (u) => -Math.sin(u * 2) * 1.45, false);
    addStoneSettingHead(tris, 0, topY + 0.55, 0, sd * 1.02, 6, "gold", secondMetal, stoneMat, true, "y", params.stoneCut);
    return;
  }

  if (key === "negative_space") {
    // Modern open-gap ring (airy ~5mm gap at top) with twin facing sculptural terminals
    addSculptedBand(tris, {
      R, rx: rx * 0.95, ry: ry * 0.95, mat: metal,
      uStart: Math.PI * 0.61, uEnd: Math.PI * 2.39, closed: false, segsU: 58,
      zOffset: (u) => Math.sin(u - Math.PI / 2) * 1.15,
      rxScale: (u) => 0.95 + Math.pow(Math.max(0, Math.sin(u)), 2) * 0.25,
    });
    const gapAngle = 0.34;
    const lx = R * Math.cos(Math.PI / 2 + gapAngle);
    const ly = R * Math.sin(Math.PI / 2 + gapAngle) + 0.5;
    const rxPos = R * Math.cos(Math.PI / 2 - gapAngle);
    const ryPos = R * Math.sin(Math.PI / 2 - gapAngle) + 0.5;
    addBezelStone(tris, lx, ly, 0.85, sd * 0.85, metal, stoneMat, "Marquise", 0.55, 1.05);
    addBezelStone(tris, rxPos, ryPos - 0.1, -0.85, 2.3, metal, "diamond", "Round", 0, 0.85);
    addBezelStone(tris, rxPos + 1.5, ryPos - 0.7, -1.75, 1.85, metal, "diamond", "Round", 0, 0.75);
    addBezelStone(tris, rxPos + 2.8, ryPos - 1.4, -2.55, 1.55, metal, "diamond", "Round", 0, 0.7);
    return;
  }

  if (key === "contemporary_nature") {
    // Delicate intertwining branch-and-leaf nature ring with curved leaves & marquise diamond buds
    addSculptedBand(tris, {
      R, rx: rx * 0.82, ry: ry * 0.72, mat: metal,
      rOffset: (u) => Math.sin(u * 6) * 0.18,
      zOffset: (u) => Math.sin(u * 3) * 0.85,
    });
    addSculptedBand(tris, {
      R: R + 0.05, rx: rx * 0.65, ry: ry * 0.55, mat: metal,
      uStart: Math.PI * 0.15, uEnd: Math.PI * 0.85, closed: false, segsU: 30,
      zOffset: (u) => -Math.sin(u * 3) * 1.15,
    });
    // Organic sculpted leaves & marquise diamond buds climbing both sides
    const leaves: Array<[number, number, number, number]> = [
      [-3.8, 1.4, 2.5, 3.2],
      [-1.9, -1.6, 1.2, 2.8],
      [1.8, 1.7, -0.35, 3.1],
      [3.7, -1.3, -0.85, 2.9],
    ];
    for (const [ox, oz, dir, len] of leaves) {
      const yBase = Math.sqrt(Math.max(0.1, R * R - ox * ox)) - R;
      addSculptedLeaf(tris, [ox, topY + yBase + 0.05, oz], dir, len, 1.05, 0.85, metal);
      addBezelStone(tris, ox + Math.cos(dir) * 1.2, topY + yBase + 0.45, oz + Math.sin(dir) * 1.2, 2.35, metal, stoneMat, "Marquise", dir, 0.8);
    }
    addStoneSettingHead(tris, 0, topY + 0.45, 0, sd * 0.85, 4, metal, prongMat, "diamond", false, "y", "Oval");
    return;
  }

  if (key === "futuristic_crossover") {
    // Bold sleek triple-arc futuristic ribbon band splitting smoothly across the finger
    addSculptedBand(tris, {
      R, rx: rx * 0.78, ry: ry * 0.48, mat: metal, comfortFlat: 0.38,
      zOffset: (u) => Math.sin(u * 2) * 2.15,
    });
    addSculptedBand(tris, {
      R: R + 0.14, rx: rx * 0.72, ry: ry * 0.46, mat: secondMetal, comfortFlat: 0.38,
      zOffset: (u) => -Math.sin(u * 2) * 2.15,
    });
    addSculptedBand(tris, {
      R: R + 0.25, rx: rx * 0.65, ry: ry * 0.42, mat: metal, comfortFlat: 0.38,
      uStart: Math.PI * 0.18, uEnd: Math.PI * 0.82, closed: false, segsU: 32,
      zOffset: () => 0,
      rOffset: (u) => Math.sin((u - Math.PI * 0.18) * 1.55) * 0.75,
    });
    // Tension-aligned diagonal diamond ribbon crossing center
    for (const [ox, oz, d] of [
      [-1.8, -1.0, 2.5],
      [0, 0, sd * 0.9],
      [1.8, 1.0, 2.5],
    ]) {
      addBezelStone(tris, ox, topY + 0.85, oz, d, secondMetal, stoneMat, "Princess", Math.PI / 4, 0.95);
    }
    return;
  }

  if (key === "celestial_pattern") {
    // Sleek starlight band with sculpted crescent moon cradle + 4-point starburst North Star diamond
    addSculptedBand(tris, {
      R, rx: rx * 0.88, ry: ry * 0.85, mat: metal,
      rOffset: (u) => Math.pow(Math.max(0, Math.sin(u)), 3) * 0.45,
    });
    // Sculpted Crescent Moon cradling left of center
    const moonPts: Vec3[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * 0.32 + (i / 20) * Math.PI * 1.36;
      moonPts.push([-1.5 + Math.cos(a) * 3.1, topY + 0.45 + Math.sin(a) * 0.15, Math.sin(a) * 3.1]);
    }
    addPolylineTube(tris, moonPts, (i, tot) => 0.18 + Math.sin((i / (tot - 1)) * Math.PI) * 0.75, metal, 10);
    // 4-point North Star burst right of crescent
    const sx = 1.9, sy = topY + 0.72, sz = -0.3;
    for (const [dx, dz, len] of [
      [1, 0, 2.6], [-1, 0, 2.6], [0, 1, 2.6], [0, -1, 2.6],
      [0.7, 0.7, 1.5], [-0.7, 0.7, 1.5], [0.7, -0.7, 1.5], [-0.7, -0.7, 1.5],
    ]) {
      addCylinderSegment(tris, [sx, sy - 0.1, sz], [sx + dx * len, sy + 0.05, sz + dz * len], 0.36, 0.08, secondMetal, 6);
    }
    addCutGemstone(tris, sx, sy + 0.35, sz, sd * 0.78, "diamond", "y", "Round");
    // Starlight micro diamonds along upper shoulders
    for (const u of [0.35, 0.65, 0.95, Math.PI - 0.35, Math.PI - 0.65, Math.PI - 0.95]) {
      addBezelStone(tris, (R + rx) * Math.cos(u), (R + rx) * Math.sin(u), 0, 1.55, metal, "diamond", "Round", 0, 0.6);
    }
    return;
  }

  if (key === "interlocking_architectural") {
    // Dual interlocking architectural hoops: beveled Yellow/Gold outer arch + linked White/Rose inner collar bridge
    addSculptedBand(tris, {
      R, rx: rx * 0.9, ry: ry * 0.85, mat: metal, comfortFlat: 0.42,
      zOffset: () => -0.95,
    });
    addSculptedBand(tris, {
      R: R + 0.2, rx: rx * 0.88, ry: ry * 0.82, mat: secondMetal, comfortFlat: 0.42,
      zOffset: () => 0.95,
    });
    // Angled architectural link clasp locking both bands tightly at the crown
    addBoxRotated(tris, [0, topY + 0.55, 0], 4.2, 1.55, 3.85, 0.25, 0, metal);
    addBoxRotated(tris, [-2.4, topY + 0.32, 0], 1.1, 1.4, 3.9, 0.25, 0.22, secondMetal);
    addBoxRotated(tris, [2.4, topY + 0.32, 0], 1.1, 1.4, 3.9, 0.25, -0.22, secondMetal);
    // Bar-set trio of crisp diamonds centered across the interlocking clasp
    for (const ox of [-1.8, 0, 1.8]) {
      addCutGemstone(tris, ox, topY + 1.45, 0, ox === 0 ? 2.65 : 2.1, stoneMat, "y", "Princess");
    }
    addPaveShoulders(tris, R + 0.2, rx * 0.88, "diamond", () => 0.95, false);
    return;
  }

  // --- CLASSIC / OTHER RING ARCHITECTURES ---
  const shank = (params.shankVariant || params.style).toLowerCase();
  const isSplit = key === "split_shank" || /split/i.test(shank);
  const isTwisted = key === "twisted_rope" || /twist|infinity/i.test(shank);
  const isCrissCross = key === "criss_cross" || /criss|bypass|swirl/i.test(shank);
  const isChevronTiara = key === "tiara_chevron" || /tiara|chevron|v-band/i.test(shank);
  const isToiEtMoi = key === "toi_et_moi" || /toi|dual|two-stone/i.test(shank);
  const isCathedral = /cathedral/i.test(shank);
  const isThreeStone = params.motif === "Three-Stone Trilogy";
  const isFloral = params.motif === "Floral Lotus" || params.motif === "Sunburst Cluster" || params.motif === "Peacock Royal";
  const isEternity = params.motif === "Eternity Band";

  if (isSplit) {
    addSculptedBand(tris, { R, rx: rx * 0.85, ry: ry * 0.52, mat: metal, zOffset: (u) => Math.max(0, Math.sin(u)) * 1.9 });
    addSculptedBand(tris, { R, rx: rx * 0.85, ry: ry * 0.52, mat: metal, zOffset: (u) => -Math.max(0, Math.sin(u)) * 1.9 });
  } else if (isCrissCross) {
    addSculptedBand(tris, { R, rx: rx * 0.82, ry: ry * 0.52, mat: metal, zOffset: (u) => Math.sin(u * 2) * 1.45 });
    addSculptedBand(tris, { R, rx: rx * 0.82, ry: ry * 0.52, mat: metal, zOffset: (u) => -Math.sin(u * 2) * 1.45 });
  } else if (isTwisted) {
    addSculptedBand(tris, { R, rx: rx * 0.82, ry: ry * 0.55, mat: metal, zOffset: (u) => Math.sin(u * 5) * 0.78 });
    addSculptedBand(tris, { R, rx: rx * 0.82, ry: ry * 0.55, mat: metal, zOffset: (u) => -Math.sin(u * 5) * 0.78 });
  } else if (isChevronTiara) {
    addSculptedBand(tris, {
      R, rx: rx * 0.9, ry: ry * 0.75, mat: metal,
      rOffset: (u) => Math.pow(Math.max(0, Math.sin(u)), 3) * 1.2,
      zOffset: (u) => Math.pow(Math.max(0, Math.sin(u)), 2) * 3.2,
    });
  } else {
    addSculptedBand(tris, {
      R, rx, ry, mat: metal,
      rOffset: (u) => (isCathedral ? Math.pow(Math.max(0, Math.sin(u)), 4) * 1.5 : 0),
    });
  }

  if (params.hasMilgrain) {
    for (let i = 0; i < 30; i++) {
      const u = (i / 30) * Math.PI * 2;
      const mr = R + rx * 0.72;
      addSphere(tris, mr * Math.cos(u), mr * Math.sin(u), ry * 0.92, 0.24, metal, 6, 4);
      addSphere(tris, mr * Math.cos(u), mr * Math.sin(u), -ry * 0.92, 0.24, metal, 6, 4);
    }
  }

  if (isEternity) {
    const count = 22;
    for (let i = 0; i < count; i++) {
      const u = (i / count) * Math.PI * 2;
      const sr = R + rx + 0.15;
      addCutGemstone(tris, sr * Math.cos(u), sr * Math.sin(u), 0, 2.2, stoneMat, "y", params.stoneCut);
    }
    return;
  }

  if (isToiEtMoi) {
    addStoneSettingHead(tris, -2.1, topY + 0.25, 0.8, Math.max(3.4, sd * 0.85), 4, metal, prongMat, stoneMat, false, "y", "Pear");
    addStoneSettingHead(tris, 2.1, topY + 0.25, -0.8, Math.max(3.4, sd * 0.85), 4, metal, prongMat, "diamond", false, "y", "Emerald");
    return;
  }

  if (isChevronTiara) {
    for (const [ox, oz, d, cut] of [
      [0, 3.3, Math.max(3.2, sd * 0.75), "Marquise"],
      [-2.2, 2.2, 2.2, "Round"],
      [2.2, 2.2, 2.2, "Round"],
      [-4.1, 1.1, 1.8, "Pear"],
      [4.1, 1.1, 1.8, "Pear"],
    ] as Array<[number, number, number, StoneCut]>) {
      addStoneSettingHead(tris, ox, topY + 1.3 - Math.abs(ox) * 0.18, oz, d, 4, metal, prongMat, stoneMat, false, "y", cut);
    }
    return;
  }

  if (params.hasPave && params.stoneDiameterMm > 0) {
    addPaveShoulders(
      tris,
      R,
      rx,
      "diamond",
      (u) => (isSplit ? Math.max(0, Math.sin(u)) * 1.9 : isCrissCross ? Math.sin(u * 2) * 1.45 : 0),
      isSplit || isCrissCross
    );
  }

  if (params.stoneDiameterMm > 0) {
    const crownY = topY + (isCathedral ? 1.35 : 0.15);
    addStoneSettingHead(tris, 0, crownY, 0, params.stoneDiameterMm, params.prongCount, metal, prongMat, stoneMat, params.hasHalo, "y", params.stoneCut);

    if (isFloral) {
      addFloralPetals(tris, 0, crownY + 0.5, 0, params.stoneDiameterMm * 0.72, 6, metal, stoneMat, "y");
    }

    if (isThreeStone) {
      const sideD = params.stoneDiameterMm * 0.62;
      const offsetAngle = 0.35;
      for (const s of [-1, 1]) {
        addStoneSettingHead(
          tris,
          topY * Math.cos(Math.PI / 2 + s * offsetAngle),
          topY * Math.sin(Math.PI / 2 + s * offsetAngle),
          0,
          sideD,
          4,
          metal,
          prongMat,
          stoneMat,
          false,
          "y",
          "Pear"
        );
      }
    }
  }
}

/* ============================================================================
 * 2. MANGALSUTRA — 6 DISTINCT ARCHITECTURES
 * ============================================================================ */
function buildMangalsutraMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const rChain = params.innerDiameterMm / 2;
  const shank = (params.shankVariant || params.style).toLowerCase();
  const isDoubleStrand = /double|layered/i.test(shank);
  const isVChevron = /v-chevron|chevron/i.test(shank);
  const isChakra = /chakra|mandala|ring/i.test(shank);
  const prongMat: CadMaterial = params.twoToneProngs ? "white_gold" : metal;

  const strands = isDoubleStrand ? [0, 1.9] : [0];
  for (const offset of strands) {
    const beadCount = 34;
    for (let i = 0; i <= beadCount; i++) {
      const t = i / beadCount;
      const angle = Math.PI * 0.84 + t * Math.PI * 1.32;
      const x = (rChain * 1.15 + offset) * Math.cos(angle);
      const y = (rChain * 1.35 + offset) * Math.sin(angle) + rChain * 0.4;
      if (i > 0) {
        const prevAngle = Math.PI * 0.84 + ((i - 1) / beadCount) * Math.PI * 1.32;
        const px = (rChain * 1.15 + offset) * Math.cos(prevAngle);
        const py = (rChain * 1.35 + offset) * Math.sin(prevAngle) + rChain * 0.4;
        addCylinderSegment(tris, [px, py, 0], [x, y, 0], 0.34, 0.34, metal, 6);
      }
      if (Math.abs(x) > 3.5) {
        const isBlackBead = i % 3 !== 0;
        addSphere(tris, x, y, 0, isBlackBead ? 1.15 : 0.92, isBlackBead ? "black_bead" : metal, 10, 8);
      }
    }
  }

  const py = -rChain * 0.95;

  if (isVChevron) {
    addPolylineTube(tris, [[-8, py + 4.5, 0], [0, py - 2.2, 0], [8, py + 4.5, 0]], 1.1, metal, 8);
    for (let k = -3; k <= 3; k++) {
      const vx = k * 2.2;
      const vy = py - 2.2 + Math.abs(k) * 1.8;
      addCutGemstone(tris, vx, vy, 1.0, 1.8, stoneMat, "z", "Round");
    }
    addCylinderSegment(tris, [0, py - 2.4, 0], [0, py - 6.2, 0], 0.3, 0.3, metal, 6);
    addStoneSettingHead(tris, 0, py - 7.4, 0, Math.max(3.8, params.stoneDiameterMm), 4, metal, prongMat, stoneMat, false, "z", "Pear");
  } else if (isChakra) {
    const cr = 5.4;
    for (let i = 0; i < 20; i++) {
      const a0 = (i / 20) * Math.PI * 2;
      const a1 = ((i + 1) / 20) * Math.PI * 2;
      addCylinderSegment(tris, [cr * Math.cos(a0), py + cr * Math.sin(a0), 0], [cr * Math.cos(a1), py + cr * Math.sin(a1), 0], 0.75, 0.75, metal, 6);
      if (i % 2 === 0) addCutGemstone(tris, cr * Math.cos(a0), py + cr * Math.sin(a0), 0.75, 1.4, stoneMat, "z");
    }
    addStoneSettingHead(tris, 0, py, 0, Math.max(3.6, params.stoneDiameterMm * 0.85), 4, metal, prongMat, stoneMat, false, "z", params.stoneCut);
    addSphere(tris, 0, py - cr - 2.0, 0, 1.25, "pearl", 10, 6);
  } else if (params.motif === "Vati Traditional") {
    for (const side of [-1, 1]) {
      const vx = side * 4.5;
      addCylinderSegment(tris, [vx, py + 2.2, 0], [vx, py - 1.6, 0], 3.4, 2.2, metal, 16);
      addSphere(tris, vx, py - 1.9, 0, 2.1, metal, 12, 8);
      addCutGemstone(tris, vx, py, 2.4, 2.4, stoneMat, "z", params.stoneCut);
      addCylinderSegment(tris, [vx, py - 3.9, 0], [vx, py - 6.0, 0], 0.3, 0.3, metal, 6);
      addSphere(tris, vx, py - 6.5, 0, 1.05, "pearl", 8, 6);
    }
    addStoneSettingHead(tris, 0, py + 0.6, 0.5, Math.max(3.6, params.stoneDiameterMm), 4, metal, prongMat, stoneMat, false, "z");
  } else if (params.motif === "Diamond Bar") {
    const barW = 17;
    addCylinderSegment(tris, [-barW / 2, py, 0], [barW / 2, py, 0], 1.25, 1.25, metal, 10);
    for (let k = -3; k <= 3; k++) {
      addCutGemstone(tris, k * 2.3, py, 1.15, 2.0, stoneMat, "z", params.stoneCut);
    }
    addCylinderSegment(tris, [0, py - 1.0, 0], [0, py - 4.8, 0], 0.32, 0.32, metal, 6);
    addStoneSettingHead(tris, 0, py - 6.2, 0, Math.max(3.8, params.stoneDiameterMm), 4, metal, prongMat, stoneMat, params.hasHalo, "z", "Pear");
  } else if (params.motif === "Infinity Twist") {
    for (const s of [-1, 1]) {
      const lx = s * 3.4;
      for (let i = 0; i < 16; i++) {
        const a0 = (i / 16) * Math.PI * 2;
        const a1 = ((i + 1) / 16) * Math.PI * 2;
        addCylinderSegment(
          tris,
          [lx + 3.4 * Math.cos(a0), py + 2.2 * Math.sin(a0), 0],
          [lx + 3.4 * Math.cos(a1), py + 2.2 * Math.sin(a1), 0],
          0.65,
          0.65,
          metal,
          6
        );
        if (i % 3 === 0) addCutGemstone(tris, lx + 3.4 * Math.cos(a0), py + 2.2 * Math.sin(a0), 0.7, 1.3, stoneMat, "z");
      }
    }
    addStoneSettingHead(tris, 0, py - 4.8, 0, Math.max(3.6, params.stoneDiameterMm), 4, metal, prongMat, stoneMat, false, "z", params.stoneCut);
  } else {
    addStoneSettingHead(tris, 0, py, 0, Math.max(4.4, params.stoneDiameterMm), 6, metal, prongMat, stoneMat, params.hasHalo, "z", params.stoneCut);
    addFloralPetals(tris, 0, py, 0.3, 4.6, 8, metal, stoneMat, "z");
    addCylinderSegment(tris, [0, py + 4.2, 0], [0, py + 7.2, 0], 0.65, 0.65, metal, 8);
    addCylinderSegment(tris, [0, py - 4.6, 0], [0, py - 7.5, 0], 0.3, 0.3, metal, 6);
    addSphere(tris, 0, py - 8.3, 0, 1.35, "pearl", 10, 6);
  }
}

/* ============================================================================
 * 3. NECKLACES — 5 DISTINCT ARCHITECTURES
 * ============================================================================ */
function buildNecklaceMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const rCollar = params.innerDiameterMm / 2;
  const prongMat: CadMaterial = params.twoToneProngs ? "white_gold" : metal;
  const arch = (params.shankVariant || params.style).toLowerCase();

  if (/layered|rani|haar|double/i.test(arch)) {
    for (const [tierScale, linkCount, dropY] of [
      [0.88, 22, 0],
      [1.26, 28, -5.5],
    ] as Array<[number, number, number]>) {
      for (let i = 0; i <= linkCount; i++) {
        const t = i / linkCount;
        const angle = Math.PI * 0.85 + t * Math.PI * 1.3;
        const x = rCollar * tierScale * Math.cos(angle);
        const y = rCollar * tierScale * 1.15 * Math.sin(angle) + rCollar * 0.3 + dropY;
        const isStation = i % 5 === 0 || i === linkCount / 2;
        if (i > 0) {
          const pa = Math.PI * 0.85 + ((i - 1) / linkCount) * Math.PI * 1.3;
          const px = rCollar * tierScale * Math.cos(pa);
          const py = rCollar * tierScale * 1.15 * Math.sin(pa) + rCollar * 0.3 + dropY;
          addCylinderSegment(tris, [px, py, 0], [x, y, 0], 0.65, 0.65, metal, 6);
        }
        if (isStation) {
          addCylinderSegment(tris, [x, y, -0.7], [x, y, 0.7], 2.3, 2.3, metal, 10);
          addCutGemstone(tris, x, y, 0.8, 3.4, stoneMat, "z", params.stoneCut);
        } else {
          addSphere(tris, x, y, 0, 1.0, i % 2 === 0 ? "pearl" : metal, 8, 6);
        }
      }
    }
    const gy = -rCollar * 1.26 * 1.15 + rCollar * 0.3 - 8.5;
    addStoneSettingHead(tris, 0, gy, 0.5, Math.max(5.5, params.stoneDiameterMm * 1.25), 6, metal, prongMat, stoneMat, true, "z", params.stoneCut);
    addFloralPetals(tris, 0, gy, 0.5, 5.6, 8, metal, stoneMat, "z");
    return;
  }

  if (/v-shape|lariat|chevron/i.test(arch)) {
    const leftPts: Vec3[] = [];
    const rightPts: Vec3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = (1 - t) * (rCollar * 1.05);
      const y = (1 - t) * (rCollar * 0.85) + t * (-rCollar * 0.85);
      leftPts.push([-x, y, 0]);
      rightPts.push([x, y, 0]);
      addCutGemstone(tris, -x, y, 0.8, 2.4 + t * 1.2, stoneMat, "z", params.stoneCut);
      addCutGemstone(tris, x, y, 0.8, 2.4 + t * 1.2, stoneMat, "z", params.stoneCut);
    }
    addPolylineTube(tris, leftPts, 1.0, metal, 8);
    addPolylineTube(tris, rightPts, 1.0, metal, 8);

    const yTop = -rCollar * 0.85;
    addCylinderSegment(tris, [0, yTop, 0], [0, yTop - 9.5, 0], 0.75, 0.75, metal, 8);
    addCutGemstone(tris, 0, yTop - 3.2, 0.8, 2.6, stoneMat, "z", "Marquise");
    addCutGemstone(tris, 0, yTop - 6.4, 0.8, 2.6, stoneMat, "z", "Marquise");
    addStoneSettingHead(tris, 0, yTop - 10.5, 0.5, Math.max(4.8, params.stoneDiameterMm * 1.1), 4, metal, prongMat, stoneMat, params.hasHalo, "z", "Pear");
    return;
  }

  if (/hasli|torque/i.test(arch)) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const angle = Math.PI * 0.84 + t * Math.PI * 1.32;
      pts.push([rCollar * 1.1 * Math.cos(angle), rCollar * 1.05 * Math.sin(angle) + rCollar * 0.25, 0]);
    }
    addPolylineTube(tris, pts, (i, total) => {
      const dist = Math.abs(i / (total - 1) - 0.5) * 2;
      return 3.4 - dist * 2.0;
    }, metal, 12);

    const cy = -rCollar * 0.8;
    addStoneSettingHead(tris, 0, cy - 2.0, 2.8, Math.max(5.2, params.stoneDiameterMm * 1.15), 6, metal, prongMat, stoneMat, true, "z", params.stoneCut);
    addFloralPetals(tris, 0, cy - 2.0, 2.6, 5.5, 7, metal, stoneMat, "z");
    return;
  }

  if (/choker|kundan|bridal/i.test(arch)) {
    const linkCount = 16;
    for (let i = 0; i <= linkCount; i++) {
      const t = i / linkCount;
      const angle = Math.PI * 0.88 + t * Math.PI * 1.24;
      const x = rCollar * 1.08 * Math.cos(angle);
      const y = rCollar * 0.95 * Math.sin(angle) + rCollar * 0.2;
      for (const rowOff of [0, -4.4]) {
        addCylinderSegment(tris, [x - 1.8, y + rowOff, 0], [x + 1.8, y + rowOff, 0], 1.7, 1.7, metal, 6);
        addCutGemstone(tris, x, y + rowOff, 1.4, 2.9, stoneMat, "z", rowOff === 0 ? "Emerald" : params.stoneCut);
      }
      if (i > 1 && i < linkCount - 1) {
        addCylinderSegment(tris, [x, y - 5.8, 0], [x, y - 8.4, 0], 0.3, 0.3, metal, 6);
        addSphere(tris, x, y - 9.1, 0, 1.25, "pearl", 8, 6);
      }
    }
    return;
  }

  const linkCount = 20;
  for (let i = 0; i <= linkCount; i++) {
    const t = i / linkCount;
    const angle = Math.PI * 0.85 + t * Math.PI * 1.3;
    const x = rCollar * 1.12 * Math.cos(angle);
    const y = rCollar * 1.15 * Math.sin(angle) + rCollar * 0.25;
    if (i > 0) {
      const pa = Math.PI * 0.85 + ((i - 1) / linkCount) * Math.PI * 1.3;
      const px = rCollar * 1.12 * Math.cos(pa);
      const py = rCollar * 1.15 * Math.sin(pa) + rCollar * 0.25;
      addCylinderSegment(tris, [px, py, 0], [x, y, 0], 0.65, 0.65, metal, 6);
    }
    if (i % 2 === 0) {
      addCutGemstone(tris, x, y, 0.7, 2.6, stoneMat, "z", "Marquise");
      addCutGemstone(tris, x + (x > 0 ? 1.8 : -1.8), y - 1.8, 0.7, 2.1, "diamond", "z", "Pear");
    }
  }
  const cy = -rCollar * 0.9;
  addStoneSettingHead(tris, 0, cy - 3.2, 0.6, Math.max(5.0, params.stoneDiameterMm * 1.2), 6, metal, prongMat, stoneMat, true, "z", params.stoneCut);
}

/* ============================================================================
 * 4. JHUMKA & EARRINGS — 4 DISTINCT ARCHITECTURES
 * ============================================================================ */
function buildJhumkaMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const prongMat: CadMaterial = params.twoToneProngs ? "white_gold" : metal;
  const arch = (params.shankVariant || params.style).toLowerCase();

  for (const side of [-1, 1]) {
    const ox = side * 12;

    if (/chandbali|crescent/i.test(arch)) {
      addStoneSettingHead(tris, ox, 9.5, 0, 3.6, 6, metal, prongMat, stoneMat, true, "z", "Round");
      const pts: Vec3[] = [];
      for (let i = 0; i <= 20; i++) {
        const a = -Math.PI * 0.15 + (i / 20) * Math.PI * 1.3;
        const rad = 7.2;
        const cx = ox + rad * Math.cos(a);
        const cy = -0.5 + rad * Math.sin(a);
        pts.push([cx, cy, 0]);
        if (i % 2 === 0) addCutGemstone(tris, cx, cy, 1.0, 2.1, stoneMat, "z", "Round");
        if (i >= 4 && i <= 16 && i % 2 === 0) {
          addSphere(tris, cx + Math.cos(a) * 1.8, cy + Math.sin(a) * 1.8, 0, 0.95, "pearl", 8, 6);
        }
      }
      addPolylineTube(tris, pts, (i, tot) => 1.8 - Math.abs(i / (tot - 1) - 0.5) * 1.6, metal, 10);
      addStoneSettingHead(tris, ox, -0.5, 0, 3.2, 4, metal, prongMat, stoneMat, false, "z", "Pear");
      continue;
    }

    if (/sui|linear|drop/i.test(arch)) {
      addStoneSettingHead(tris, ox, 9.5, 0, 3.8, 4, metal, prongMat, stoneMat, params.hasHalo, "z", params.stoneCut);
      addPolylineTube(tris, [[ox, 7.2, 0], [ox, -6.5, 0]], 0.55, metal, 8);
      for (const dy of [3.5, 0, -3.5]) {
        addCutGemstone(tris, ox, dy, 0.7, 2.4, stoneMat, "z", "Marquise");
      }
      addStoneSettingHead(tris, ox, -8.2, 0, 4.4, 4, metal, prongMat, stoneMat, true, "z", "Pear");
      continue;
    }

    const tiers = /layered|double|2-tier/i.test(arch) ? [0, -7.2] : [0];
    addStoneSettingHead(tris, ox, 9.2, 0, Math.max(3.8, params.stoneDiameterMm * 0.9), 6, metal, prongMat, stoneMat, params.hasHalo, "z", params.stoneCut);
    addCylinderSegment(tris, [ox, 5.2, 0], [ox, 3.2, 0], 0.55, 0.55, metal, 6);

    for (const ty of tiers) {
      const bellSegs = 48;
      const rings = 20;
      const scaleB = ty < 0 ? 1.15 : 0.88;
      for (let r = 0; r < rings; r++) {
        const t0 = r / rings;
        const t1 = (r + 1) / rings;
        const y0 = 3.2 + ty - t0 * 6.5;
        const y1 = 3.2 + ty - t1 * 6.5;
        const rad0 = (1.1 + Math.sin(t0 * Math.PI * 0.55) * 5.8) * scaleB;
        const rad1 = (1.1 + Math.sin(t1 * Math.PI * 0.55) * 5.8) * scaleB;
        for (let i = 0; i < bellSegs; i++) {
          const a0 = (i / bellSegs) * Math.PI * 2;
          const a1 = ((i + 1) / bellSegs) * Math.PI * 2;
          pushQuad(
            tris,
            [ox + rad0 * Math.cos(a0), y0, rad0 * Math.sin(a0)],
            [ox + rad0 * Math.cos(a1), y0, rad0 * Math.sin(a1)],
            [ox + rad1 * Math.cos(a1), y1, rad1 * Math.sin(a1)],
            [ox + rad1 * Math.cos(a0), y1, rad1 * Math.sin(a0)],
            metal
          );
        }
      }
      const rimY = 3.2 + ty - 6.5;
      const rimR = 6.8 * scaleB;
      // Decorative rava granulation collar beads along the rim and mid-dome for authentic Indian goldsmith detail
      const midR = (1.1 + Math.sin(0.55 * Math.PI * 0.55) * 5.8) * scaleB;
      const midY = 3.2 + ty - 0.55 * 6.5;
      for (let b = 0; b < 28; b++) {
        const ba = (b / 28) * Math.PI * 2;
        addSphere(tris, ox + (rimR + 0.15) * Math.cos(ba), rimY + 0.25, (rimR + 0.15) * Math.sin(ba), 0.36, metal, 12, 8);
        if (b % 2 === 0) {
          addSphere(tris, ox + (midR + 0.12) * Math.cos(ba), midY, (midR + 0.12) * Math.sin(ba), 0.28, metal, 10, 8);
        }
      }
      for (let f = 0; f < 14; f++) {
        const a = (f / 14) * Math.PI * 2;
        const fx = ox + rimR * Math.cos(a);
        const fz = rimR * Math.sin(a);
        addCylinderSegment(tris, [fx, rimY, fz], [fx, rimY - 1.55, fz], 0.2, 0.2, metal, 12);
        addSphere(tris, fx, rimY - 2.15, fz, 0.88, f % 2 === 0 ? "pearl" : metal, 20, 14);
      }
    }
  }
}

/* ============================================================================
 * 5. BANGLES & BRACELETS — 4 DISTINCT ARCHITECTURES
 * ============================================================================ */
function buildBangleOrBraceletMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const R = params.innerDiameterMm / 2 + params.bandThicknessMm / 2;
  const rx = params.bandThicknessMm / 2;
  const ry = params.bandWidthMm / 2;
  const arch = (params.shankVariant || params.style).toLowerCase();
  const isTennis = params.category === "Bracelet" || /tennis/i.test(arch);

  if (isTennis) {
    const linkCount = 26;
    for (let i = 0; i < linkCount; i++) {
      const a = (i / linkCount) * Math.PI * 2;
      const lx = R * Math.cos(a);
      const ly = R * Math.sin(a);
      addCylinderSegment(tris, [lx * 0.95, ly * 0.95, -1.0], [lx * 1.03, ly * 1.03, 1.0], 1.65, 1.65, metal, 8);
      addCutGemstone(tris, lx * 1.04, ly * 1.04, 0, Math.max(2.6, params.stoneDiameterMm), stoneMat, "y", params.stoneCut);
    }
    return;
  }

  if (/cuff|open/i.test(arch)) {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * 0.15 + (i / 40) * Math.PI * 1.7;
      pts.push([R * Math.cos(a), R * Math.sin(a), 0]);
    }
    addPolylineTube(tris, pts, rx * 1.2, metal, 12);
    for (const endA of [Math.PI * 0.15, Math.PI * 1.85]) {
      addStoneSettingHead(tris, R * Math.cos(endA), R * Math.sin(endA), 0, 4.8, 4, metal, metal, stoneMat, true, "y", params.stoneCut);
    }
    return;
  }

  const segsU = /hex|octa|geometric/i.test(arch) ? 10 : 52;
  addSculptedBand(tris, {
    R, rx, ry, mat: metal, segsU, segsV: 12,
    rOffset: (u) => (/twist|rope/i.test(arch) ? Math.sin(u * 18) * 0.35 : Math.sin(u * 24) * 0.18),
  });

  if (params.stoneDiameterMm > 0 || params.hasPave) {
    const stoneCount = 16;
    for (let i = 0; i < stoneCount; i++) {
      const a = (i / stoneCount) * Math.PI * 2;
      addCutGemstone(tris, (R + rx + 0.1) * Math.cos(a), (R + rx + 0.1) * Math.sin(a), 0, Math.max(2.4, params.stoneDiameterMm * 0.55), stoneMat, "y", params.stoneCut);
    }
  }
}

function buildPendantOrEarringMesh(tris: Triangle3D[], params: JewelleryCadParams, metal: CadMaterial, stoneMat: CadMaterial) {
  const outerR = params.innerDiameterMm / 2;
  const rx = params.bandThicknessMm / 2;
  const ry = params.bandWidthMm / 2;
  const pairs = params.category === "Earring" ? [-11, 11] : [0];
  const prongMat: CadMaterial = params.twoToneProngs ? "white_gold" : metal;

  for (const ox of pairs) {
    const segsU = 38;
    const segsV = 10;
    for (let i = 0; i < segsU; i++) {
      const u0 = (i / segsU) * Math.PI * 2;
      const u1 = ((i + 1) / segsU) * Math.PI * 2;
      for (let j = 0; j < segsV; j++) {
        const v0 = (j / segsV) * Math.PI * 2;
        const v1 = ((j + 1) / segsV) * Math.PI * 2;
        const pt = (u: number, v: number): Vec3 => [
          ox + (outerR + rx * Math.cos(v)) * Math.cos(u),
          (outerR * 1.15 + rx * Math.cos(v)) * Math.sin(u),
          ry * Math.sin(v),
        ];
        pushQuad(tris, pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), metal);
      }
    }

    if (params.category === "Pendant") {
      addCylinderSegment(tris, [ox, outerR * 1.15 + 0.5, 0], [ox, outerR * 1.15 + 4.2, 0], 1.1, 0.85, metal, 8);
    }

    addStoneSettingHead(
      tris, ox, 0, 0,
      Math.max(4.0, params.stoneDiameterMm),
      params.prongCount || 6,
      metal, prongMat, stoneMat,
      params.hasHalo, "z", params.stoneCut
    );

    if (params.motif === "Floral Lotus" || params.motif === "Sunburst Cluster") {
      addFloralPetals(tris, ox, 0, 0.2, outerR * 0.58, 6, metal, stoneMat, "z");
    }
  }
}

export function generateJewelleryMesh(params: JewelleryCadParams): Triangle3D[] {
  const tris: Triangle3D[] = [];
  const metal = resolveMetalMat(params);
  const stoneMat = resolveStoneMat(params);

  switch (params.category) {
    case "Ring":
    case "Diamond Ring":
      buildRingOrDiamondRingMesh(tris, params, metal, stoneMat);
      break;
    case "Mangalsutra":
      buildMangalsutraMesh(tris, params, metal, stoneMat);
      break;
    case "Necklace":
      buildNecklaceMesh(tris, params, metal, stoneMat);
      break;
    case "Jhumka":
      buildJhumkaMesh(tris, params, metal, stoneMat);
      break;
    case "Bangle":
    case "Bracelet":
      buildBangleOrBraceletMesh(tris, params, metal, stoneMat);
      break;
    case "Pendant":
    case "Earring":
    case "Nose Pin":
    default:
      buildPendantOrEarringMesh(tris, params, metal, stoneMat);
      break;
  }

  return tris;
}

export function trianglesToAsciiStl(tris: Triangle3D[], modelName = "OrnaOS_Jewellery"): string {
  const lines: string[] = [`solid ${modelName}`];
  for (const t of tris) {
    const ux = t.v2[0] - t.v1[0];
    const uy = t.v2[1] - t.v1[1];
    const uz = t.v2[2] - t.v1[2];
    const vx = t.v3[0] - t.v1[0];
    const vy = t.v3[1] - t.v1[1];
    const vz = t.v3[2] - t.v1[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    lines.push(`  facet normal ${nx.toFixed(5)} ${ny.toFixed(5)} ${nz.toFixed(5)}`);
    lines.push("    outer loop");
    lines.push(`      vertex ${t.v1[0].toFixed(4)} ${t.v1[1].toFixed(4)} ${t.v1[2].toFixed(4)}`);
    lines.push(`      vertex ${t.v2[0].toFixed(4)} ${t.v2[1].toFixed(4)} ${t.v2[2].toFixed(4)}`);
    lines.push(`      vertex ${t.v3[0].toFixed(4)} ${t.v3[1].toFixed(4)} ${t.v3[2].toFixed(4)}`);
    lines.push("    endloop");
    lines.push("  endfacet");
  }
  lines.push(`endsolid ${modelName}`);
  return lines.join("\n");
}

export function generateBlueprintSvg(params: JewelleryCadParams): string {
  const scale = params.category === "Bangle" || params.category === "Bracelet" ? 2.1 : params.category === "Necklace" ? 2.8 : 4.8;
  const rIn = (params.innerDiameterMm / 2) * scale;
  const rOut = ((params.innerDiameterMm + params.bandThicknessMm * 2) / 2) * scale;
  const bandW = params.bandWidthMm * scale;
  const stoneR = (params.stoneDiameterMm / 2) * scale;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="400" viewBox="0 0 680 400">
  <rect width="680" height="400" fill="#FFFFFF"/>
  <rect x="12" y="12" width="656" height="376" rx="10" fill="#F8FAFC" stroke="#CBD5E1"/>
  <text x="28" y="38" font-family="Inter, Arial" font-size="14" font-weight="700" fill="#0F172A">OrnaOS AI Parametric CAD Blueprint — ${params.style} ${params.category}</text>
  <text x="28" y="56" font-family="Inter, Arial" font-size="11" fill="#475569">${params.purityLabel} (${params.metalTone}) • ${params.stoneCut} Cut • Vol: ${params.estimatedVolumeCm3} cm³ • Gold: ${params.estimatedWeightG} g • Stones: ${params.estimatedCarat} ct</text>

  <text x="175" y="92" text-anchor="middle" font-family="Inter, Arial" font-size="11" font-weight="600" fill="#4F46E5">FRONT ORTHOGRAPHIC VIEW (mm)</text>
  <circle cx="175" cy="215" r="${Math.min(90, rOut).toFixed(1)}" fill="none" stroke="#C9A35C" stroke-width="2.5"/>
  <circle cx="175" cy="215" r="${Math.min(82, rIn).toFixed(1)}" fill="none" stroke="#0F172A" stroke-width="1.5" stroke-dasharray="4 3"/>
  ${stoneR > 0 ? `<circle cx="175" cy="${(215 - Math.min(90, rOut) - stoneR * 0.5).toFixed(1)}" r="${Math.min(26, stoneR).toFixed(1)}" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>` : ""}
  <text x="175" y="228" text-anchor="middle" font-family="monospace" font-size="10" fill="#4F46E5">ID: ${params.innerDiameterMm}mm</text>

  <text x="485" y="92" text-anchor="middle" font-family="Inter, Arial" font-size="11" font-weight="600" fill="#4F46E5">PROFILE &amp; CAD TOLERANCES</text>
  <rect x="${(485 - bandW / 2).toFixed(1)}" y="${(215 - Math.min(90, rOut)).toFixed(1)}" width="${bandW.toFixed(1)}" height="${(Math.min(90, rOut) * 2).toFixed(1)}" rx="4" fill="#FEF3C7" stroke="#C9A35C" stroke-width="2"/>
  ${stoneR > 0 ? `<polygon points="${485 - Math.min(22, stoneR)},${215 - Math.min(90, rOut)} ${485 + Math.min(22, stoneR)},${215 - Math.min(90, rOut)} ${485 + Math.min(22, stoneR) * 0.6},${215 - Math.min(90, rOut) - Math.min(22, stoneR)} ${485 - Math.min(22, stoneR) * 0.6},${215 - Math.min(90, rOut) - Math.min(22, stoneR)}" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>` : ""}

  <g font-family="monospace" font-size="10" fill="#0F172A">
    <text x="345" y="340">Width: ${params.bandWidthMm}mm | Thick: ${params.bandThicknessMm}mm | Stone: ${params.stoneDiameterMm}mm (${params.prongCount}p)</text>
    <text x="28" y="372" fill="#9A3412" font-family="Inter, Arial" font-size="10">Base parametric CAD mesh (.STL) — Verify stone seats, prong tolerances &amp; casting shrinkage in Rhino/MatrixGold before 3D printing.</text>
  </g>
</svg>`;
}
