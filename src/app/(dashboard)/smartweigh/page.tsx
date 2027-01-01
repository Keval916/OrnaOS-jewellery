"use client";

import { useEffect, useRef, useState } from "react";
import { useLiveRates } from "@/lib/hooks/useLiveRates";
import Link from "next/link";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import {
  Scale,
  Tag,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Settings,
  ShieldAlert,
  Usb,
  RefreshCw,
  Copy,
  Download,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { generateTsplLabel, generateZplLabel } from "@/lib/smartweigh/labels";
import { parseScaleResponse } from "@/lib/smartweigh/protocols";

interface JewelleryTagRow {
  id: string;
  tagCode: string;
  itemName: string;
  category: string;
  purityLabel: string;
  grossWeightG: string;
  stoneWeightG: string;
  netMetalWeightG: string;
  fineGoldEqG: string;
  huid?: string | null;
  estimatedValue: string;
  source: string;
  reprintCount: number;
  createdAt: string;
}

const PURITY_MAP: Record<string, number> = {
  "24K (999)": 99.9,
  "22K (916)": 91.6,
  "18K (750)": 75.0,
  "14K (585)": 58.5,
  "Silver (999)": 99.9,
};

export default function SmartWeighTaggingPage() {
  const [tags, setTags] = useState<JewelleryTagRow[]>([]);
  const [selectedTag, setSelectedTag] = useState<JewelleryTagRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [source, setSource] = useState<"HARDWARE_SCALE" | "MANUAL_ENTRY">("MANUAL_ENTRY");
  const [scaleConnected, setScaleConnected] = useState(false);
  const [baudRate, setBaudRate] = useState(9600);
  const [lastRawFrame, setLastRawFrame] = useState("");
  const [scaleOverload, setScaleOverload] = useState(false);
  const serialPortRef = useRef<{ close: () => Promise<void> } | null>(null);
  const serialReaderRef = useRef<{ cancel: () => Promise<void> } | null>(null);
  const [category, setCategory] = useState("Ring");
  const [itemName, setItemName] = useState("");
  const [purityLabel, setPurityLabel] = useState("22K (916)");
  const [grossWeight, setGrossWeight] = useState("0.000");
  const [stoneWeight, setStoneWeight] = useState("0.000");
  const { ratesMap } = useLiveRates();
  const [rateManuallySet, setRateManuallySet] = useState(false);
  const [ratePerGram, setRatePerGram] = useState("0");

  useEffect(() => {
    const live = ratesMap[purityLabel] ?? ratesMap["22K (916)"] ?? ratesMap["24K (999)"] ?? 0;
    if (!rateManuallySet && live > 0) {
      setRatePerGram(String(live));
    }
  }, [ratesMap, purityLabel, rateManuallySet]);
  const [makingChargeVal, setMakingChargeVal] = useState("650");
  const [huid, setHuid] = useState("");
  const [templateFormat, setTemplateFormat] = useState<"ZPL" | "TSPL">("ZPL");
  const [isStable, setIsStable] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const barcodeSvgRef = useRef<SVGSVGElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");

  async function loadTags() {
    const res = await fetch("/api/smartweigh/tags");
    if (res.ok) {
      const d = await res.json();
      setTags(d.tags || []);
    }
  }

  useEffect(() => {
    void loadTags();
  }, []);

  async function connectHardwareScale() {
    setErr("");
    setMsg("");
    setSelectedTag(null);
    const nav = navigator as unknown as {
      serial?: {
        requestPort: () => Promise<{
          open: (opts: { baudRate: number }) => Promise<void>;
          close: () => Promise<void>;
          readable: ReadableStream<Uint8Array> | null;
        }>;
      };
    };
    if (!nav.serial) {
      setErr("Web Serial API is not supported in this browser. Use Chrome or Edge for USB/Serial weighing scales, or use Manual Entry Mode.");
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate });
      serialPortRef.current = port;
      setScaleConnected(true);
      setSource("HARDWARE_SCALE");
      setIsStable(false);
      setScaleOverload(false);
      setLastRawFrame("");
      setMsg(`Hardware weighing scale connected (${baudRate} baud). Place item on pan and wait for STABLE reading...`);

      if (port.readable) {
        const decoder = new TextDecoderStream();
        void port.readable.pipeTo(decoder.writable as unknown as WritableStream<Uint8Array>);
        const reader = decoder.readable.getReader();
        serialReaderRef.current = reader;
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value) continue;
          buffer += value;
          const lines = buffer.split(/[\r\n]+/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            setLastRawFrame(trimmed);
            const parsed = parseScaleResponse(trimmed);
            if (parsed.isOverload) {
              setScaleOverload(true);
              setIsStable(false);
              setErr("Scale OVERLOAD detected — remove excess weight from pan.");
              continue;
            }
            if (parsed.ok) {
              setScaleOverload(false);
              setErr("");
              setGrossWeight(Number(parsed.weightGrams).toFixed(3));
              setIsStable(parsed.isStable);
            }
          }
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not connect to weighing scale.";
      if (!/No port selected/i.test(message)) {
        setErr(`Scale connection failed: ${message}`);
      }
      setScaleConnected(false);
      setSource("MANUAL_ENTRY");
    }
  }

  async function disconnectHardwareScale() {
    try {
      await serialReaderRef.current?.cancel();
    } catch {
      // ignore
    }
    try {
      await serialPortRef.current?.close();
    } catch {
      // ignore
    }
    serialReaderRef.current = null;
    serialPortRef.current = null;
    setScaleConnected(false);
    setSource("MANUAL_ENTRY");
    setMsg("Weighing scale disconnected. Switched to Manual Entry Mode.");
  }

  useEffect(() => {
    return () => {
      void serialReaderRef.current?.cancel().catch(() => undefined);
      void serialPortRef.current?.close().catch(() => undefined);
    };
  }, []);

  const purityPct = PURITY_MAP[purityLabel] ?? 91.6;
  const grossN = Math.max(0, Number(grossWeight || 0));
  const stoneN = Math.max(0, Number(stoneWeight || 0));
  const netN = Math.max(0, grossN - stoneN);
  const fineEqN = (netN * purityPct) / 100;
  const estValN = netN * Number(ratePerGram || 0) + netN * Number(makingChargeVal || 0);

  // Active preview data (either a clicked saved tag from history OR the live form!)
  const previewTag = selectedTag
    ? {
        tagCode: selectedTag.tagCode,
        itemName: selectedTag.itemName,
        category: selectedTag.category,
        purityLabel: selectedTag.purityLabel,
        grossWeightG: Number(selectedTag.grossWeightG).toFixed(3),
        stoneWeightG: Number(selectedTag.stoneWeightG).toFixed(3),
        netMetalWeightG: Number(selectedTag.netMetalWeightG).toFixed(3),
        fineGoldEqG: Number(selectedTag.fineGoldEqG).toFixed(3),
        huid: selectedTag.huid || "",
        estimatedValue: Math.round(Number(selectedTag.estimatedValue)),
      }
    : {
        tagCode: `JW-${category.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, "X")}-NEW`,
        itemName: itemName.trim() || `${purityLabel} ${category}`,
        category,
        purityLabel,
        grossWeightG: grossN.toFixed(3),
        stoneWeightG: stoneN.toFixed(3),
        netMetalWeightG: netN.toFixed(3),
        fineGoldEqG: fineEqN.toFixed(3),
        huid: huid.trim(),
        estimatedValue: Math.round(estValN),
      };

  // Live ZPL / TSPL printer command (always ready to copy/download!)
  const livePrinterPayload = (templateFormat === "TSPL" ? generateTsplLabel : generateZplLabel)({
    tagCode: previewTag.tagCode,
    barcodeValue: previewTag.tagCode,
    itemName: previewTag.itemName,
    category: previewTag.category,
    purityLabel: previewTag.purityLabel,
    grossWeightG: previewTag.grossWeightG,
    stoneWeightG: previewTag.stoneWeightG,
    netMetalWeightG: previewTag.netMetalWeightG,
    fineGoldEqG: previewTag.fineGoldEqG,
    huid: previewTag.huid || undefined,
    makingChargeText: `MC:₹${makingChargeVal}/g`,
    companyName: "OrnaOS",
  });

  // Render REAL SCANNABLE Code128 Barcode + QR Code
  useEffect(() => {
    if (barcodeSvgRef.current) {
      try {
        JsBarcode(barcodeSvgRef.current, previewTag.tagCode, {
          format: "CODE128",
          displayValue: false,
          width: 1.8,
          height: 36,
          margin: 0,
          background: "#FFFFFF",
          lineColor: "#0F172A",
        });
      } catch {
        // ignore invalid transient code
      }
    }
    const qrPayload = JSON.stringify({
      t: previewTag.tagCode,
      p: previewTag.purityLabel,
      g: previewTag.grossWeightG,
      n: previewTag.netMetalWeightG,
      f: previewTag.fineGoldEqG,
    });
    void QRCode.toDataURL(qrPayload, { width: 88, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [previewTag.tagCode, previewTag.purityLabel, previewTag.grossWeightG, previewTag.netMetalWeightG, previewTag.fineGoldEqG]);

  function openLabelPrintWindow() {
    const svgHtml = barcodeSvgRef.current?.outerHTML ?? "";
    const w = window.open("", "_blank", "width=460,height=300");
    if (!w) {
      setErr("Popup blocked — please allow popups to print the jewellery tag.");
      return;
    }
    w.document.write(`<!doctype html>
<html>
<head>
  <title>Print Tag ${previewTag.tagCode}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 12px; display: flex; justify-content: center; }
    .tag { width: 320px; border: 1.5px solid #1e293b; border-radius: 8px; padding: 10px 12px; }
    .row { display: flex; justify-content: space-between; align-items: center; }
    .code { font-family: monospace; font-weight: 700; font-size: 13px; color: #312e81; }
    .badge { font-size: 10px; font-weight: 700; border: 1px solid #b45309; padding: 1px 6px; border-radius: 99px; }
    .name { font-size: 12px; font-weight: 600; margin: 4px 0 6px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; font-size: 10px; margin-bottom: 6px; }
    .box { border: 1px solid #cbd5e1; border-radius: 4px; padding: 3px; text-align: center; }
    .media { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; }
    svg { max-width: 210px; height: 38px; }
    img { width: 58px; height: 58px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body onload="window.print()">
  <div class="tag">
    <div class="row"><span class="code">${previewTag.tagCode}</span><span class="badge">${previewTag.purityLabel}</span></div>
    <div class="name">${previewTag.itemName}</div>
    <div class="grid">
      <div class="box"><div>Gross</div><b>${previewTag.grossWeightG}g</b></div>
      <div class="box"><div>Stone</div><b>${previewTag.stoneWeightG}g</b></div>
      <div class="box"><div>Net</div><b>${previewTag.netMetalWeightG}g</b></div>
    </div>
    <div class="row" style="font-size:10px;">
      <span>Fine: <b>${previewTag.fineGoldEqG}g</b></span>
      <span>${previewTag.huid ? "HUID: " + previewTag.huid : ""}</span>
      <b>₹${previewTag.estimatedValue.toLocaleString("en-IN")}</b>
    </div>
    <div class="media">${svgHtml}${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR"/>` : ""}</div>
  </div>
</body>
</html>`);
    w.document.close();
  }

  function downloadPrinterFile() {
    const ext = templateFormat === "TSPL" ? "tspl" : "zpl";
    const blob = new Blob([livePrinterPayload], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${previewTag.tagCode}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`Downloaded ${previewTag.tagCode}.${ext} for direct thermal printing.`);
  }

  function toggleTagSelection(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function downloadBatchThermalFile() {
    const picked = tags.filter((t) => selectedIds.includes(t.id));
    if (picked.length === 0) return;
    const ext = templateFormat === "TSPL" ? "tspl" : "zpl";
    const fn = templateFormat === "TSPL" ? generateTsplLabel : generateZplLabel;
    const combined = picked
      .map((t) =>
        fn({
          tagCode: t.tagCode,
          barcodeValue: t.tagCode,
          itemName: t.itemName,
          category: t.category,
          purityLabel: t.purityLabel,
          grossWeightG: Number(t.grossWeightG).toFixed(3),
          stoneWeightG: Number(t.stoneWeightG).toFixed(3),
          netMetalWeightG: Number(t.netMetalWeightG).toFixed(3),
          fineGoldEqG: Number(t.fineGoldEqG).toFixed(3),
          huid: t.huid || undefined,
          companyName: "OrnaOS",
        })
      )
      .join("\n\n");
    const blob = new Blob([combined], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ornaos-batch-${picked.length}-tags.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`Downloaded batch file with ${picked.length} ${templateFormat} barcode tag(s).`);
  }

  async function printSelectedTagsSheet() {
    const picked = tags.filter((t) => selectedIds.includes(t.id));
    if (picked.length === 0) return;

    const cards = await Promise.all(
      picked.map(async (t) => {
        const tempSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        try {
          JsBarcode(tempSvg, t.tagCode, {
            format: "CODE128",
            displayValue: false,
            width: 1.5,
            height: 30,
            margin: 0,
            background: "#FFFFFF",
            lineColor: "#0F172A",
          });
        } catch {
          // skip
        }
        const qr = await QRCode.toDataURL(
          JSON.stringify({
            t: t.tagCode,
            p: t.purityLabel,
            g: Number(t.grossWeightG).toFixed(3),
            n: Number(t.netMetalWeightG).toFixed(3),
            f: Number(t.fineGoldEqG).toFixed(3),
          }),
          { width: 72, margin: 1 }
        ).catch(() => "");
        return `<div class="tag">
          <div class="row"><span class="code">${t.tagCode}</span><span class="badge">${t.purityLabel}</span></div>
          <div class="name">${t.itemName}</div>
          <div class="row meta"><span>G:${Number(t.grossWeightG).toFixed(3)}g</span><span>N:${Number(t.netMetalWeightG).toFixed(3)}g</span><span><b>₹${Math.round(Number(t.estimatedValue)).toLocaleString("en-IN")}</b></span></div>
          <div class="media">${tempSvg.outerHTML}${qr ? `<img src="${qr}" alt="QR"/>` : ""}</div>
        </div>`;
      })
    );

    const w = window.open("", "_blank", "width=900,height=650");
    if (!w) {
      setErr("Popup blocked — please allow popups to print the multi-tag sheet.");
      return;
    }
    w.document.write(`<!doctype html>
<html>
<head>
  <title>OrnaOS Multi-Tag Sheet (${picked.length} Tags)</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 14px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .tag { border: 1.5px solid #1e293b; border-radius: 6px; padding: 8px; page-break-inside: avoid; }
    .row { display: flex; justify-content: space-between; align-items: center; }
    .code { font-family: monospace; font-weight: 700; font-size: 11px; color: #312e81; }
    .badge { font-size: 9px; font-weight: 700; border: 1px solid #b45309; padding: 1px 5px; border-radius: 99px; }
    .name { font-size: 10px; font-weight: 600; margin: 3px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { font-size: 9px; color: #334155; margin-bottom: 4px; }
    .media { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    svg { max-width: 150px; height: 28px; }
    img { width: 44px; height: 44px; }
    @media print { body { margin: 6mm; } }
  </style>
</head>
<body onload="window.print()">
  <div class="grid">${cards.join("")}</div>
</body>
</html>`);
    w.document.close();
  }

  async function captureAndGenerateTag(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const mRes = await fetch("/api/smartweigh/measurements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          moduleScope: "SHOWROOM",
          workflowType: "TAGGING",
          grossWeight: grossN,
          stoneWeight: stoneN,
          unit: "g",
          isStable,
          purityPct,
        }),
      });
      const mJson = await mRes.json();
      if (!mRes.ok) {
        setErr(mJson.error || "Invalid weight measurement.");
        return;
      }

      const tRes = await fetch("/api/smartweigh/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_TAG",
          measurementId: mJson.measurement?.id,
          category,
          itemName: itemName.trim() || `${purityLabel} ${category}`,
          purityLabel,
          purityPct,
          grossWeightG: grossN,
          stoneWeightG: stoneN,
          ratePerGram: Number(ratePerGram || 0),
          makingChargeVal: Number(makingChargeVal || 0),
          makingChargeType: "PER_GRAM",
          huid: huid.trim() || undefined,
          source: mJson.measurement?.source,
          templateFormat,
        }),
      });
      const tJson = await tRes.json();
      if (!tRes.ok) {
        setErr(tJson.error || "Could not generate jewellery tag.");
        return;
      }

      setSelectedTag(tJson.tag);
      setMsg(`Created scannable tag ${tJson.tag.tagCode} (${Number(tJson.tag.netMetalWeightG).toFixed(3)}g net) and queued ${templateFormat} print job.`);
      setItemName("");
      setHuid("");
      await loadTags();
    } finally {
      setSaving(false);
    }
  }

  async function reprintTag(tag: JewelleryTagRow) {
    const res = await fetch("/api/smartweigh/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REPRINT_TAG", tagId: tag.id, templateFormat }),
    });
    const d = await res.json();
    if (res.ok) {
      setSelectedTag(d.tag);
      setMsg(`Loaded & queued reprint #${d.tag.reprintCount} for ${d.tag.tagCode} (audit logged).`);
      await loadTags();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#4F46E5]" />
            Orna SmartWeigh — Automatic Jewellery Tagging
          </h1>
          <p className="text-xs text-slate-500">
            Weigh item → verify purity &amp; stone deduction → generate real scannable Code128 + QR jewellery tag → print directly.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/settings/hardware">
            <Settings className="h-3.5 w-3.5" /> Hardware &amp; Devices
          </Link>
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Live Weight Capture &amp; Tag Builder</CardTitle>
                <CardDescription>Source is strictly recorded for audit &amp; legal metrology transparency</CardDescription>
              </div>
              <Badge variant={source === "HARDWARE_SCALE" ? "success" : "secondary"}>
                {source === "HARDWARE_SCALE" ? "DEVICE READING — NOT ATTESTED" : "MANUAL ENTRY"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={captureAndGenerateTag} className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Measured Gross Weight ({isStable ? "STABLE" : "STABILIZING..."})
                  </p>
                  <p className="text-4xl font-bold tabular-nums text-[#F5E1B8] mt-1">
                    {grossN.toFixed(3)} <span className="text-lg font-normal text-slate-300">g</span>
                  </p>
                  {lastRawFrame && (
                    <p className="text-[10px] font-mono text-slate-400 mt-1">
                      Raw scale frame: {lastRawFrame}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!scaleConnected && (
                    <select
                      value={baudRate}
                      onChange={(e) => setBaudRate(Number(e.target.value))}
                      className="h-9 rounded-md border border-white/20 bg-slate-800 px-2 text-xs text-white"
                      title="Serial Baud Rate (check scale manual)"
                    >
                      <option value={9600}>9600 baud</option>
                      <option value={2400}>2400 baud</option>
                      <option value={4800}>4800 baud</option>
                      <option value={19200}>19200 baud</option>
                    </select>
                  )}
                  {!scaleConnected ? (
                    <Button type="button" variant="outline" className="bg-white/10 text-white border-white/20 hover:bg-white/20" onClick={() => void connectHardwareScale()}>
                      <Usb className="h-3.5 w-3.5 text-emerald-400" /> Connect Weighing Scale
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" className="bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30" onClick={() => void disconnectHardwareScale()}>
                      <Usb className="h-3.5 w-3.5" /> Disconnect Scale
                    </Button>
                  )}
                  <Button type="button" variant="outline" className="bg-white/10 text-white border-white/20 hover:bg-white/20" onClick={() => { setSelectedTag(null); setSource("MANUAL_ENTRY"); setIsStable(true); }}>
                    Manual Entry Mode
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600">Category</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={category} onChange={(e) => { setSelectedTag(null); setCategory(e.target.value); }}>
                    <option>Ring</option>
                    <option>Bangle</option>
                    <option>Necklace</option>
                    <option>Earring</option>
                    <option>Pendant</option>
                    <option>Chain</option>
                    <option>Bracelet</option>
                    <option>Mangalsutra</option>
                    <option>Coin</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-slate-600">Item Name / Description</label>
                  <Input className="mt-1" placeholder="e.g. Floral 22K Ladies Ring" value={itemName} onChange={(e) => { setSelectedTag(null); setItemName(e.target.value); }} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-slate-600">Gross Weight (g) *</label>
                  <Input className="mt-1 tabular-nums" type="number" step="0.001" min="0" value={grossWeight} onChange={(e) => { setSelectedTag(null); setGrossWeight(e.target.value); }} required />
                </div>
                <div>
                  <label className="text-slate-600">Stone / Non-Metal (g)</label>
                  <Input className="mt-1 tabular-nums" type="number" step="0.001" min="0" value={stoneWeight} onChange={(e) => { setSelectedTag(null); setStoneWeight(e.target.value); }} />
                </div>
                <div>
                  <label className="text-slate-600">Verified Purity</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={purityLabel} onChange={(e) => { setSelectedTag(null); setPurityLabel(e.target.value); }}>
                    {Object.keys(PURITY_MAP).map((k) => <option key={k}>{k}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-slate-600">HUID (Optional)</label>
                  <Input className="mt-1" placeholder="6-char HUID" value={huid} onChange={(e) => { setSelectedTag(null); setHuid(e.target.value); }} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600">Gold Rate (₹/g)</label>
                  <Input className="mt-1 tabular-nums" type="number" value={ratePerGram} onChange={(e) => { setRateManuallySet(true); setRatePerGram(e.target.value); }} />
                </div>
                <div>
                  <label className="text-slate-600">Making Charge (₹/g)</label>
                  <Input className="mt-1 tabular-nums" type="number" value={makingChargeVal} onChange={(e) => setMakingChargeVal(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-600">Thermal Label Format</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={templateFormat} onChange={(e) => setTemplateFormat(e.target.value as "ZPL" | "TSPL")}>
                    <option value="ZPL">ZPL (Zebra Compatible)</option>
                    <option value="TSPL">TSPL (TSC / Godex / Argox)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div>
                  <p className="text-[11px] text-slate-500">Net Metal Weight</p>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{netN.toFixed(3)} g</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Fine Gold Eq.</p>
                  <p className="text-lg font-bold text-[#967332] tabular-nums">{fineEqN.toFixed(3)} g</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Est. Valuation</p>
                  <p className="text-lg font-bold text-emerald-700 tabular-nums">₹{Math.round(estValN).toLocaleString("en-IN")}</p>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={saving || grossN <= 0 || !isStable || scaleOverload}>
                <Tag className="h-4 w-4" />
                {saving ? "Generating Tag..." : "Save Measurement & Generate Jewellery Tag"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live Scannable Visual Jewellery Tag Preview */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-1.5">
                <Printer className="h-4 w-4 text-[#4F46E5]" /> Live Scannable Tag
              </CardTitle>
              {selectedTag && (
                <Badge variant="success" className="text-[10px]">Saved Tag</Badge>
              )}
            </div>
            <CardDescription>
              Real Code128 barcode + QR code ({templateFormat}). Click any saved row below to preview &amp; print.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border-2 border-dashed border-[#C9A35C]/70 bg-gradient-to-br from-amber-50/60 via-white to-slate-50 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="font-mono font-bold text-[#4F46E5] text-[12px]">
                  {previewTag.tagCode}
                </span>
                <Badge variant="gold" className="text-[10px]">{previewTag.purityLabel}</Badge>
              </div>
              <p className="mt-1.5 font-semibold text-slate-900 truncate">
                {previewTag.itemName}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px] text-slate-700 tabular-nums">
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Gross</span>
                  <b>{previewTag.grossWeightG}g</b>
                </div>
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Stone</span>
                  <b>{previewTag.stoneWeightG}g</b>
                </div>
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Net</span>
                  <b>{previewTag.netMetalWeightG}g</b>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-600 tabular-nums">
                <span>Fine: <b>{previewTag.fineGoldEqG}g</b></span>
                <span>{previewTag.huid ? `HUID: ${previewTag.huid}` : "HUID: —"}</span>
                <span className="font-bold text-emerald-700">₹{previewTag.estimatedValue.toLocaleString("en-IN")}</span>
              </div>
              {/* REAL SCANNABLE CODE128 BARCODE + QR CODE */}
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded bg-white border border-slate-200 p-2">
                <svg ref={barcodeSvgRef} className="max-w-[180px] h-9 flex-1" />
                {qrDataUrl && <img src={qrDataUrl} alt="Tag QR Code" className="h-12 w-12 shrink-0" />}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <Button type="button" size="sm" onClick={openLabelPrintWindow}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(livePrinterPayload);
                  setMsg(`Copied ${templateFormat} code for ${previewTag.tagCode} to clipboard.`);
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={downloadPrinterFile}>
                <Download className="h-3.5 w-3.5" /> .{templateFormat.toLowerCase()}
              </Button>
            </div>

            <details className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
              <summary className="cursor-pointer text-[11px] font-medium text-slate-600 select-none">
                Advanced: Thermal Printer Code ({templateFormat} for Zebra / TSC)
              </summary>
              <pre className="mt-2 rounded-lg bg-slate-900 text-slate-100 p-2.5 text-[10px] font-mono overflow-x-auto max-h-[140px] whitespace-pre-wrap">
                {livePrinterPayload}
              </pre>
            </details>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 text-[#C9A35C] shrink-0 mt-0.5" />
              <span>Only real weights are recorded: either from a connected USB/Serial hardware scale or explicit manual entry by authorized staff. No simulated or random weights are generated.</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Recent Tagged Inventory ({tags.length})</CardTitle>
              <CardDescription>
                Check multiple rows for 1-click multi-tag printing (A4 sticker sheet or batch .{templateFormat.toLowerCase()} thermal file).
              </CardDescription>
            </div>
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void printSelectedTagsSheet()}>
                  <Printer className="h-3.5 w-3.5" /> Print Selected ({selectedIds.length})
                </Button>
                <Button size="sm" variant="outline" onClick={downloadBatchThermalFile}>
                  <Download className="h-3.5 w-3.5" /> Batch .{templateFormat.toLowerCase()}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                  Clear
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-2 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all tags"
                    checked={tags.length > 0 && selectedIds.length === tags.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? tags.map((t) => t.id) : [])}
                  />
                </th>
                <th className="py-2 pr-3">Tag Code</th>
                <th className="py-2 px-3">Item</th>
                <th className="py-2 px-3">Purity</th>
                <th className="py-2 px-3 text-right">Gross / Net / Fine</th>
                <th className="py-2 px-3 text-right">Est. Value</th>
                <th className="py-2 px-3">Source</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tags.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => setSelectedTag(t)}
                  className={`cursor-pointer hover:bg-indigo-50/50 transition-colors ${selectedTag?.id === t.id ? "bg-indigo-50/80" : ""}`}
                >
                  <td className="py-2.5 pr-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(t.id)}
                      onChange={() => toggleTagSelection(t.id)}
                      aria-label={`Select ${t.tagCode}`}
                    />
                  </td>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#4F46E5]">{t.tagCode}</td>
                  <td className="py-2.5 px-3">{t.itemName}</td>
                  <td className="py-2.5 px-3">{t.purityLabel}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {Number(t.grossWeightG).toFixed(3)} / {Number(t.netMetalWeightG).toFixed(3)} / {Number(t.fineGoldEqG).toFixed(3)} g
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">₹{Math.round(Number(t.estimatedValue)).toLocaleString("en-IN")}</td>
                  <td className="py-2.5 px-3">
                    <Badge variant={t.source === "SIMULATED_DEMO" ? "gold" : "secondary"}>{t.source}</Badge>
                  </td>
                  <td className="py-2.5 pl-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="outline" onClick={() => void reprintTag(t)}>
                      <RefreshCw className="h-3 w-3" /> Reprint ({t.reprintCount})
                    </Button>
                  </td>
                </tr>
              ))}
              {tags.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-slate-400">No jewellery tags generated yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
