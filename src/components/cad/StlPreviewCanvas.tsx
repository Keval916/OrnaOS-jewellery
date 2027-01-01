"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RotateCw, Eye, Camera } from "lucide-react";
import type { CadMaterial, Triangle3D } from "@/lib/cad/mesh";

function createMaterial(mat: CadMaterial, wireframe: boolean, isWhiteBg = false): THREE.MeshPhysicalMaterial {
  const base = { wireframe, side: THREE.DoubleSide };
  switch (mat) {
    case "rose_gold":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color(isWhiteBg ? "#E49A80" : "#F0AD94"),
        metalness: 1.0,
        roughness: 0.07,
        clearcoat: 0.55,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: isWhiteBg ? 1.85 : 2.15,
      });
    case "white_gold":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color(isWhiteBg ? "#D8E0EA" : "#F1F5F9"),
        metalness: 1.0,
        roughness: 0.06,
        clearcoat: 0.65,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: isWhiteBg ? 1.75 : 2.15,
      });
    case "diamond":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color(isWhiteBg ? "#ECF5FF" : "#F5FBFF"),
        metalness: isWhiteBg ? 0.38 : 0.22,
        roughness: 0.018,
        ior: 2.417,
        reflectivity: 1.0,
        specularIntensity: 1.0,
        iridescence: 0.35,
        iridescenceIOR: 1.8,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        transmission: isWhiteBg ? 0.42 : 0.62,
        thickness: 2.8,
        flatShading: true,
        envMapIntensity: isWhiteBg ? 2.9 : 2.8,
      });
    case "black_bead":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color("#14171F"),
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.4,
      });
    case "pearl":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color("#FBF7EF"),
        metalness: 0.05,
        roughness: 0.14,
        iridescence: 0.85,
        iridescenceIOR: 1.45,
        clearcoat: 0.9,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.45,
      });
    case "ruby":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color("#C90E42"),
        metalness: 0.14,
        roughness: 0.025,
        ior: 1.77,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        flatShading: true,
        envMapIntensity: 2.3,
      });
    case "emerald":
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color("#078D4C"),
        metalness: 0.14,
        roughness: 0.03,
        ior: 1.58,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        flatShading: true,
        envMapIntensity: 2.3,
      });
    case "gold":
    default:
      return new THREE.MeshPhysicalMaterial({
        ...base,
        color: new THREE.Color(isWhiteBg ? "#EAB844" : "#F3C75A"),
        metalness: 1.0,
        roughness: 0.068,
        clearcoat: 0.58,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: isWhiteBg ? 1.92 : 2.2,
      });
  }
}

let cachedShadowTex: THREE.CanvasTexture | null = null;
function getSoftShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 118);
  g.addColorStop(0, "rgba(15, 23, 42, 0.22)");
  g.addColorStop(0.55, "rgba(15, 23, 42, 0.08)");
  g.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cachedShadowTex = new THREE.CanvasTexture(c);
  return cachedShadowTex;
}

function buildSceneGroup(triangles: Triangle3D[], wireframe: boolean, isWhiteBg: boolean) {
  const buckets = new Map<CadMaterial, Triangle3D[]>();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (const t of triangles) {
    const m = t.mat || "gold";
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m)!.push(t);
    for (const v of [t.v1, t.v2, t.v3]) {
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
      if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const maxDim = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);

  const group = new THREE.Group();
  const disposables: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];

  for (const [matKey, list] of buckets.entries()) {
    const positions = new Float32Array(list.length * 9);
    let idx = 0;
    for (const t of list) {
      positions[idx++] = t.v1[0] - cx; positions[idx++] = t.v1[1] - cy; positions[idx++] = t.v1[2] - cz;
      positions[idx++] = t.v2[0] - cx; positions[idx++] = t.v2[1] - cy; positions[idx++] = t.v2[2] - cz;
      positions[idx++] = t.v3[0] - cx; positions[idx++] = t.v3[1] - cy; positions[idx++] = t.v3[2] - cz;
    }
    const rawGeo = new THREE.BufferGeometry();
    rawGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const isFacetedGem = matKey === "diamond" || matKey === "ruby" || matKey === "emerald";
    let geo: THREE.BufferGeometry = rawGeo;
    if (!isFacetedGem && !wireframe) {
      // Weld shared vertices so smooth gold, rose gold, white gold & pearls reflect light like polished real jewellery
      const merged = mergeVertices(rawGeo, 1e-4);
      rawGeo.dispose();
      geo = merged;
    }
    geo.computeVertexNormals();
    const mat = createMaterial(matKey, wireframe, isWhiteBg);
    group.add(new THREE.Mesh(geo, mat));
    disposables.push({ geo, mat });
  }

  // Soft studio contact shadow below the jewellery piece on pure white backgrounds
  if (isWhiteBg && !wireframe) {
    const sGeo = new THREE.PlaneGeometry(maxDim * 1.4, maxDim * 1.4);
    const sMat = new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(sGeo, sMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -(maxY - minY) / 2 - maxDim * 0.04;
    group.add(shadowPlane);
    disposables.push({ geo: sGeo, mat: sMat });
  }

  return { group, disposables, maxDim };
}

function getCameraOffset(viewAngle: "three-quarter" | "iso" | "front" | "top" | "side", d: number): [number, number, number] {
  if (viewAngle === "front") return [0, 0, d];
  if (viewAngle === "top") return [0, d, 0.01];
  if (viewAngle === "side") return [d, 0, 0];
  if (viewAngle === "iso") return [d * 0.65, d * 0.45, d * 0.85];
  // Luxury catalogue three-quarter angle showing band profile, crest & stone brilliance clearly
  return [d * 0.56, d * 0.44, d * 0.84];
}

export function StlPreviewCanvas({
  triangles,
  defaultTheme = "light",
  viewAngle = "three-quarter",
}: {
  triangles: Triangle3D[];
  defaultTheme?: "dark" | "light";
  viewAngle?: "three-quarter" | "iso" | "front" | "top" | "side";
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const distRef = useRef<number>(36);

  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [studioTheme, setStudioTheme] = useState<"dark" | "light">(defaultTheme);

  useEffect(() => {
    setStudioTheme(defaultTheme);
  }, [defaultTheme]);

  const setCameraPreset = (preset: "three-quarter" | "iso" | "front" | "top" | "side") => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const [px, py, pz] = getCameraOffset(preset, distRef.current);
    cam.position.set(px, py, pz);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  };

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || triangles.length === 0) return;

    const isWhiteBg = studioTheme === "light";
    const width = container.clientWidth || 640;
    const height = 400;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isWhiteBg ? 1.05 : 1.15;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isWhiteBg ? "#FFFFFF" : "#0B1120");

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const { group, disposables, maxDim } = buildSceneGroup(triangles, wireframe, isWhiteBg);
    scene.add(group);

    // 4-point luxury studio lighting: hemisphere bounce + warm key + cool fill + crisp diamond rim + sparkle accent
    const hemi = new THREE.HemisphereLight(0xfffdf8, isWhiteBg ? 0xe2e8f0 : 0x1e293b, isWhiteBg ? 0.55 : 0.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbf0, isWhiteBg ? 1.85 : 2.35);
    keyLight.position.set(maxDim * 1.15, maxDim * 1.55, maxDim * 1.25);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfff2cf, isWhiteBg ? 0.95 : 0.8);
    fillLight.position.set(-maxDim * 1.25, maxDim * 0.45, maxDim);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, isWhiteBg ? 1.15 : 1.45);
    rimLight.position.set(-maxDim * 0.6, maxDim * 0.95, -maxDim);
    scene.add(rimLight);

    const sparkleLight = new THREE.PointLight(0xffffff, isWhiteBg ? 1.4 : 1.8, maxDim * 6);
    sparkleLight.position.set(maxDim * 0.4, maxDim * 1.3, maxDim * 1.1);
    scene.add(sparkleLight);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 2000);
    const camDist = maxDim * 1.72;
    distRef.current = camDist;
    const [px, py, pz] = getCameraOffset(viewAngle, camDist);
    camera.position.set(px, py, pz);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.4;
    controls.minDistance = maxDim * 0.55;
    controls.maxDistance = maxDim * 4.5;
    controlsRef.current = controls;

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 640;
      camera.aspect = nw / height;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, height);
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(rafId);
      controls.dispose();
      envRT.dispose();
      for (const d of disposables) {
        d.geo.dispose();
        d.mat.dispose();
      }
      renderer.dispose();
    };
  }, [triangles, wireframe, studioTheme, viewAngle]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-slate-500 mr-1">
            <Camera className="h-3 w-3" /> View:
          </span>
          {(["three-quarter", "front", "top", "side"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCameraPreset(preset)}
              className="rounded border border-slate-200 bg-white px-2 py-0.5 capitalize text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
            >
              {preset === "three-quarter" ? "3/4 View" : preset}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setAutoRotate((a) => !a)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 cursor-pointer ${
              autoRotate ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5]" : "border-slate-200 bg-white text-slate-700"
            }`}
          >
            <RotateCw className="h-3 w-3" /> Auto-Spin
          </button>
          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 cursor-pointer ${
              wireframe ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5]" : "border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Eye className="h-3 w-3" /> {wireframe ? "Shaded PBR" : "Wireframe"}
          </button>
          <button
            type="button"
            onClick={() => setStudioTheme((t) => (t === "dark" ? "light" : "dark"))}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-slate-700 hover:border-[#4F46E5] cursor-pointer"
          >
            {studioTheme === "dark" ? "Pure White BG" : "Dark Studio"}
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full h-[400px] rounded-xl overflow-hidden border border-slate-200 ${
          studioTheme === "light" ? "bg-white" : "bg-slate-950"
        }`}
      />
      <p className="text-[11px] text-slate-500 text-center">
        WebGL PBR Jewellery Studio • Drag to orbit • Scroll to zoom • Right-drag to pan • {triangles.length} facets • Export .STL for Rhino / MatrixGold
      </p>
    </div>
  );
}

let sharedThumbRenderer: THREE.WebGLRenderer | null = null;
let sharedThumbEnv: THREE.Texture | null = null;

export function renderThumbSnapshot(
  triangles: Triangle3D[],
  studioBg: "white" | "dark" = "white",
  viewAngle: "three-quarter" | "iso" | "front" | "top" | "side" = "three-quarter",
  width = 560,
  height = 420
): string {
  if (typeof window === "undefined" || triangles.length === 0) return "";
  if (!sharedThumbRenderer) {
    sharedThumbRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    sharedThumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(sharedThumbRenderer);
    const room = new RoomEnvironment();
    sharedThumbEnv = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
  }

  const isWhiteBg = studioBg === "white";
  sharedThumbRenderer.setSize(width, height);
  sharedThumbRenderer.toneMappingExposure = isWhiteBg ? 1.05 : 1.18;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(isWhiteBg ? "#FFFFFF" : "#0B1120");
  scene.environment = sharedThumbEnv;

  const { group, disposables, maxDim } = buildSceneGroup(triangles, false, isWhiteBg);
  scene.add(group);

  const keyLight = new THREE.DirectionalLight(0xffffff, isWhiteBg ? 1.65 : 2.1);
  keyLight.position.set(maxDim * 1.1, maxDim * 1.5, maxDim * 1.2);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xfff4d6, isWhiteBg ? 0.8 : 0.6);
  fillLight.position.set(-maxDim * 1.2, maxDim * 0.4, maxDim);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, isWhiteBg ? 0.9 : 1.1);
  rimLight.position.set(-maxDim * 0.5, maxDim * 0.85, -maxDim);
  scene.add(rimLight);

  const cam = new THREE.PerspectiveCamera(34, width / height, 0.1, 2000);
  const d = maxDim * 1.66;
  const [px, py, pz] = getCameraOffset(viewAngle, d);
  cam.position.set(px, py, pz);
  cam.lookAt(0, 0, 0);

  sharedThumbRenderer.render(scene, cam);
  const url = sharedThumbRenderer.domElement.toDataURL("image/png");
  for (const item of disposables) {
    item.geo.dispose();
    item.mat.dispose();
  }
  return url;
}

/**
 * Exports all visible 3D designs as one clean, ultra-high-resolution PNG catalogue sheet
 * (e.g. 2400×1800 for a 4×3 grid) with pure white background and zero text/watermark.
 */
export function exportCatalogueGridPng(
  meshList: Triangle3D[][],
  cols = 4,
  studioBg: "white" | "dark" = "white",
  viewAngle: "three-quarter" | "iso" | "front" | "top" | "side" = "three-quarter"
): string {
  const cellW = 600;
  const cellH = 480;
  const rows = Math.max(1, Math.ceil(meshList.length / cols));
  const canvas = document.createElement("canvas");
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = studioBg === "white" ? "#FFFFFF" : "#0B1120";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < meshList.length; i++) {
    renderThumbSnapshot(meshList[i], studioBg, viewAngle, cellW, cellH);
    if (sharedThumbRenderer) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      ctx.drawImage(sharedThumbRenderer.domElement, col * cellW, row * cellH, cellW, cellH);
    }
  }
  return canvas.toDataURL("image/png");
}

export function StlThumbnail3D({
  triangles,
  alt,
  studioBg = "white",
  viewAngle = "three-quarter",
  clean = false,
}: {
  triangles: Triangle3D[];
  alt: string;
  studioBg?: "white" | "dark";
  viewAngle?: "three-quarter" | "iso" | "front" | "top" | "side";
  clean?: boolean;
}) {
  const [src, setSrc] = useState<string>("");

  useEffect(() => {
    setSrc(renderThumbSnapshot(triangles, studioBg, viewAngle));
  }, [triangles, studioBg, viewAngle]);

  if (!src) {
    return (
      <div
        className={`w-full ${clean ? "aspect-[4/3]" : "h-40"} rounded-lg animate-pulse ${
          studioBg === "white" ? "bg-slate-100" : "bg-slate-900"
        }`}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={`w-full ${clean ? "aspect-[4/3]" : "h-40"} object-contain rounded-lg ${
        studioBg === "white" ? "bg-white" : "bg-slate-950 border border-slate-800"
      }`}
    />
  );
}
