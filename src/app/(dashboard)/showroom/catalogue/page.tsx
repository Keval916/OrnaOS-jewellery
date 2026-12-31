"use client";

import { useEffect, useState } from "react";
import { Gem, Plus, Printer, Sparkles, AlertTriangle, CheckCircle2, QrCode, Pencil, Trash2, Share2, Copy } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { resolveProductImage } from "@/lib/jewellery-image";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BarcodeCanvas, QrCodeCanvas } from "@/components/printing/BarcodeLabel";
import { calculateJewelleryPrice, D } from "@/lib/decimal";

interface ProductRow {
  id: string;
  code: string;
  barcodeValue: string;
  name: string;
  category: string;
  purityLabel: string;
  grossWeightG: string;
  stoneWeightG: string;
  netWeightG: string;
  makingChargeType: string;
  makingChargeVal: string;
  stoneCharges: string;
  stockQty: number;
  reorderLevel: number;
  status: string;
  locationTray: string | null;
  aiTags: string[];
  aiDesignStyle: string | null;
  isDemo: boolean;
  images: Array<{ filePath: string }>;
}

export default function CataloguePage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [catError, setCatError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [labelProduct, setLabelProduct] = useState<ProductRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [dupNotice, setDupNotice] = useState("");
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [includeSamplePrice, setIncludeSamplePrice] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [waCustomers, setWaCustomers] = useState<Array<{ id: string; name: string; phone: string | null }>>([]);
  const [selectedWaCustomerId, setSelectedWaCustomerId] = useState("");
  const [quickWaName, setQuickWaName] = useState("");
  const [quickWaPhone, setQuickWaPhone] = useState("");
  const [waCloudReady, setWaCloudReady] = useState(false);

  useEffect(() => {
    fetch("/api/whatsapp/send")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setWaCloudReady(Boolean(d?.configured)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetch("/api/parties")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = ((d?.customers || []) as Array<{ id: string; name: string; phone: string | null }>).filter(
          (c) => c.phone && c.phone.replace(/\D/g, "").length >= 10,
        );
        setWaCustomers(list);
        if (list[0]) setSelectedWaCustomerId(list[0].id);
      })
      .catch(() => undefined);
  }, []);

  const availableCategories = Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort();
  const visibleProducts = categoryFilter === "ALL" ? products : products.filter((p) => p.category === categoryFilter);
  const selectedWaCustomer = waCustomers.find((c) => c.id === selectedWaCustomerId) || null;

  function buildSampleText(chosen: ProductRow[]) {
    const lines = chosen.map((p, i) => {
      const rate = ratesMap[p.purityLabel] ?? ratesMap["22K (916)"] ?? 0;
      const est = rate > 0
        ? calculateJewelleryPrice({
            netWeightG: p.netWeightG,
            ratePerGram: rate,
            makingChargeType: p.makingChargeType as "PER_GRAM" | "FIXED" | "PERCENTAGE",
            makingChargeVal: p.makingChargeVal,
            stoneCharges: p.stoneCharges,
          }).totalAmount
        : null;
      const absImg = p.images[0]?.filePath
        ? (p.images[0].filePath.startsWith("http") ? p.images[0].filePath : `${window.location.origin}${p.images[0].filePath}`)
        : null;
      return (
        `${i + 1}. *${p.name}* (${p.code})\n   • ${p.purityLabel} | Net: ${Number(p.netWeightG).toFixed(3)} g` +
        (includeSamplePrice && est ? ` | Est: ₹${Number(est).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : " | Reply for today's best price") +
        (absImg ? `\n   • Photo: ${absImg}` : "")
      );
    });
    return `*Jewellery Design Samples*\n\n${lines.join("\n\n")}\n\nReply with the design code to reserve on hold!`;
  }

  async function shareSamplesDirect() {
    const chosen = products.filter((p) => selectedSampleIds.includes(p.id));
    if (chosen.length === 0) return;
    const text = buildSampleText(chosen);
    const firstImgUrl = chosen.find((p) => p.images[0]?.filePath)?.images[0]?.filePath;

    const rawPhone = selectedWaCustomer?.phone?.replace(/\D/g, "") || "";
    const waPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;

    // 1. If Meta WhatsApp Cloud API is configured AND a customer phone is selected,
    //    auto-send ONE single combined Image + Caption message directly to that exact number!
    if (waCloudReady && waPhone) {
      let imageBase64: string | undefined;
      let imageUrl: string | undefined;
      if (firstImgUrl) {
        if (firstImgUrl.startsWith("http://") || firstImgUrl.startsWith("https://")) {
          imageUrl = firstImgUrl;
        } else {
          try {
            const abs = typeof window !== "undefined" ? new URL(firstImgUrl, window.location.origin).href : firstImgUrl;
            const resp = await fetch(abs);
            const blob = await resp.blob();
            imageBase64 = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ""));
              reader.readAsDataURL(blob);
            });
          } catch {
            imageBase64 = undefined;
          }
        }
      }
      const sendResp = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients: [{ name: selectedWaCustomer?.name, phone: waPhone }],
          caption: text,
          imageBase64,
          imageUrl,
        }),
      });
      const sendData = (await sendResp.json().catch(() => ({}))) as { ok?: boolean; error?: string; sentCount?: number };
      if (sendResp.ok && (sendData.sentCount ?? 0) > 0) {
        setSuccessMsg(`Auto-sent ${chosen.length} design sample(s) with photo as 1 single message to ${selectedWaCustomer?.name}!`);
        return;
      }
      setCatError(sendData.error || "WhatsApp Cloud API send failed — falling back to WhatsApp Web.");
    }

    // 2. Free browser mode: When a specific customer is selected, DO NOT call navigator.share()
    //    (because OS Share Sheet forces you to re-pick the contact in WhatsApp!).
    //    Instead copy the product photo PNG to Clipboard & open the exact customer chat without sending a separate text bubble.
    let copiedImg = false;
    if (firstImgUrl && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      try {
        const pngBlob = await new Promise<Blob | null>((resolve) => {
          const im = new Image();
          im.crossOrigin = "anonymous";
          im.onload = () => {
            const c = document.createElement("canvas");
            c.width = im.naturalWidth || im.width;
            c.height = im.naturalHeight || im.height;
            const ctx = c.getContext("2d");
            if (!ctx) return resolve(null);
            ctx.drawImage(im, 0, 0);
            c.toBlob(resolve, "image/png");
          };
          im.onerror = () => resolve(null);
          im.src = firstImgUrl;
        });
        if (pngBlob) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
          copiedImg = true;
        }
      } catch {
        copiedImg = false;
      }
    }
    const url = waPhone
      ? `https://wa.me/${waPhone}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setSuccessMsg(
      copiedImg
        ? `Opened ${selectedWaCustomer ? selectedWaCustomer.name + "'s exact" : "WhatsApp"} chat (no contact picker!). Press Ctrl+V to paste the photo, click "Copy List" to add the caption underneath, and hit Send once so both go as 1 message.`
        : `Opened ${selectedWaCustomer ? selectedWaCustomer.name + "'s exact" : "WhatsApp"} chat with ${chosen.length} sample(s) ready!`,
    );
  }

  function addQuickWaCustomer(e: React.FormEvent) {
    e.preventDefault();
    let name = quickWaName.trim();
    let phone = quickWaPhone.trim();
    if (name.replace(/\D/g, "").length >= 10 && phone.replace(/\D/g, "").length < 10) {
      [name, phone] = [phone, name];
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (!name || cleanPhone.length < 10) return;
    const id = `wa-${Date.now()}`;
    setWaCustomers((prev) => [{ id, name, phone: cleanPhone }, ...prev]);
    setSelectedWaCustomerId(id);
    setQuickWaName("");
    setQuickWaPhone("");
    setSuccessMsg(`Selected ${name} (${cleanPhone}) for WhatsApp sharing.`);
  }

  const [form, setForm] = useState({
    name: "",
    category: "Ring",
    purityLabel: "22K (916)",
    grossWeightG: "3.200",
    stoneWeightG: "0.000",
    makingChargeType: "PER_GRAM" as "PER_GRAM" | "FIXED" | "PERCENTAGE",
    makingChargeVal: "650",
    stoneCharges: "0",
    huidCode: "",
    locationTray: "Tray-A1",
    stockQty: "1",
    reorderLevel: "1",
    description: "",
    aiTags: "",
    aiDesignStyle: "",
    imageBase64: "",
    imageName: "",
  });

  async function load(q = "") {
    setLoadingList(true);
    try {
      const [pRes, rRes] = await Promise.all([
        fetch(`/api/products?q=${encodeURIComponent(q)}`),
        fetch("/api/rates"),
      ]);
      if (pRes.ok) {
        const data = await pRes.json();
        setProducts(data.products || []);
      } else {
        const errJson = await pRes.json().catch(() => ({}));
        setCatError(errJson.error || `Could not load products (HTTP ${pRes.status}).`);
      }
      if (rRes.ok) {
        const rData = await rRes.json();
        const map: Record<string, number> = {};
        for (const r of rData.latest || []) {
          map[r.purityLabel] = Number(r.ratePerGram);
        }
        setRatesMap(map);
      }
    } catch {
      setCatError("Network error while loading catalogue. Please refresh.");
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    void load();
    const onRates = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: Array<{ purityLabel: string; ratePerGram: string }> }>).detail;
      if (detail?.latest) {
        const map: Record<string, number> = {};
        for (const r of detail.latest) map[r.purityLabel] = Number(r.ratePerGram);
        setRatesMap(map);
      }
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    return () => window.removeEventListener("ornaos:rates-updated", onRates);
  }, []);

  async function handleImageUpload(file: File) {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setForm((f) => ({ ...f, imageBase64: dataUrl, imageName: file.name }));
      setAnalyzing(true);
      setAiNotice("");
      setDupNotice("");
      try {
        const res = await fetch("/api/ai/image-recognize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: dataUrl, fileName: file.name }),
        });
        if (res.ok) {
          const data = await res.json();
          setForm((f) => ({
            ...f,
            category: data.category || f.category,
            name: f.name || data.suggestedName || "",
            description: data.description || f.description,
            aiDesignStyle: data.designStyle || "",
            aiTags: Array.isArray(data.tags) ? data.tags.join(", ") : f.aiTags,
          }));
          setAiNotice(data.notice || "");
          if (data.possibleDuplicate) {
            setDupNotice(`Possible duplicate image matches ${data.possibleDuplicate.code} (${data.possibleDuplicate.name})`);
          }
        }
      } finally {
        setAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async function aiAutofillCharges() {
    const netWt = Math.max(0.1, Number(form.grossWeightG || 0) - Number(form.stoneWeightG || 0));
    const res = await fetch("/api/ai/price-autofill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: form.category,
        purityLabel: form.purityLabel,
        netWeightG: netWt,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setForm((f) => ({
        ...f,
        makingChargeType: d.makingChargeType,
        makingChargeVal: String(d.makingChargeVal),
      }));
      setAiNotice(`AI Auto-Filled: ${d.reason} • Est. Total ₹${Number(d.breakdown.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    }
  }

  function openEditProduct(p: ProductRow) {
    setEditingId(p.id);
    setCatError("");
    setForm({
      name: p.name,
      category: p.category,
      purityLabel: p.purityLabel,
      grossWeightG: p.grossWeightG,
      stoneWeightG: p.stoneWeightG,
      makingChargeType: p.makingChargeType as "PER_GRAM" | "FIXED" | "PERCENTAGE",
      makingChargeVal: p.makingChargeVal,
      stoneCharges: p.stoneCharges,
      huidCode: "",
      locationTray: p.locationTray || "",
      stockQty: String(p.stockQty),
      reorderLevel: String(p.reorderLevel),
      description: "",
      aiTags: p.aiTags.join(", "),
      aiDesignStyle: p.aiDesignStyle || "",
      imageBase64: "",
      imageName: "",
    });
    setAddOpen(true);
  }

  async function deleteProduct(p: ProductRow) {
    setCatError("");
    const res = await fetch(`/api/products?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setCatError(d.error || "Could not delete product.");
      return;
    }
    await load(search);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setCatError("");
    try {
      const res = await fetch("/api/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name: form.name,
          category: form.category,
          purityLabel: form.purityLabel,
          grossWeightG: Number(form.grossWeightG),
          stoneWeightG: Number(form.stoneWeightG),
          makingChargeType: form.makingChargeType,
          makingChargeVal: Number(form.makingChargeVal),
          stoneCharges: Number(form.stoneCharges),
          huidCode: form.huidCode || undefined,
          locationTray: form.locationTray || undefined,
          stockQty: Number(form.stockQty),
          reorderLevel: Number(form.reorderLevel),
          description: form.description || undefined,
          aiTags: form.aiTags
            .split(",")
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
          aiDesignStyle: form.aiDesignStyle || undefined,
          imageBase64: form.imageBase64 || undefined,
          imageName: form.imageName || undefined,
        }),
      });
      if (res.ok) {
        const result = await res.json().catch(() => ({}));
        setAddOpen(false);
        setEditingId(null);
        setSuccessMsg(
          editingId
            ? `Updated product "${form.name}".`
            : `Added "${form.name}" (${result.product?.code || "New SKU"}) to your catalogue & live stock!`
        );
        setTimeout(() => setSuccessMsg(""), 5000);
        setForm({
          name: "",
          category: "Ring",
          purityLabel: "22K (916)",
          grossWeightG: "3.200",
          stoneWeightG: "0.000",
          makingChargeType: "PER_GRAM",
          makingChargeVal: "650",
          stoneCharges: "0",
          huidCode: "",
          locationTray: "Tray-A1",
          stockQty: "1",
          reorderLevel: "1",
          description: "",
          aiTags: "",
          aiDesignStyle: "",
          imageBase64: "",
          imageName: "",
        });
        await load(search);
      } else {
        const errJson = await res.json().catch(() => ({}));
        const msg =
          typeof errJson.error === "string"
            ? errJson.error
            : errJson.error?.fieldErrors
              ? "Please check product name, category, purity & positive gross weight."
              : `Could not save product (HTTP ${res.status}).`;
        setCatError(msg);
      }
    } catch {
      setCatError("Network error while saving product. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Gem className="h-5 w-5 text-[#C9A35C]" />
            Jewellery Product Catalogue &amp; Inventory
          </h1>
          <p className="text-xs text-slate-500">
            Upload photos for AI visual tagging, auto-generate unique SKUs, and print Code128/QR labels.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href="/api/products/tags-pdf" target="_blank" rel="noreferrer">
              <Printer className="h-3.5 w-3.5" /> Print Tag Sheet (PDF)
            </a>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingId(null);
              setCatError("");
              setAddOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Add Product
          </Button>
        </div>
      </div>

      {/* Clear 3-Step Catalogue Workflow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-[#4F46E5] text-white font-bold flex items-center justify-center text-[11px]">1</span>
          <div>
            <p className="font-semibold text-slate-900">Add Jewellery Item</p>
            <p className="text-slate-600 text-[11px]">Click <strong>+ Add Product</strong>, enter weight &amp; purity (photo optional).</p>
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-[#C9A35C] text-white font-bold flex items-center justify-center text-[11px]">2</span>
          <div>
            <p className="font-semibold text-slate-900">Auto-Price &amp; Generate Barcode</p>
            <p className="text-slate-600 text-[11px]">Live gold rate calculates selling price &amp; creates unique SKU + QR.</p>
          </div>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-[11px]">3</span>
          <div>
            <p className="font-semibold text-slate-900">Print Tag or Sell in POS</p>
            <p className="text-slate-600 text-[11px]">Click <strong>Label</strong> to print tag, or scan it in POS Billing to sell.</p>
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-slate-500 text-[11px]">Total Designs (SKUs)</p>
          <p className="text-lg font-bold text-slate-900 tabular-nums">{products.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-slate-500 text-[11px]">Total Pieces in Stock</p>
          <p className="text-lg font-bold text-emerald-700 tabular-nums">{products.reduce((a, p) => a + p.stockQty, 0)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-slate-500 text-[11px]">Total Net Gold Weight</p>
          <p className="text-lg font-bold text-[#967332] tabular-nums">
            {products.reduce((a, p) => a + Number(p.netWeightG) * p.stockQty, 0).toFixed(3)} g
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-slate-500 text-[11px]">Low Stock Alerts</p>
          <p className="text-lg font-bold text-amber-600 tabular-nums">
            {products.filter((p) => p.stockQty <= p.reorderLevel).length}
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {successMsg}
        </div>
      )}

      {catError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {catError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            void load(e.target.value);
          }}
          placeholder="Search by SKU code, name, category, or AI tag (e.g. bridal, filigree)..."
          className="max-w-md"
        />
        {visibleProducts.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setSelectedSampleIds(
                selectedSampleIds.length === visibleProducts.length ? [] : visibleProducts.map((p) => p.id),
              )
            }
          >
            {selectedSampleIds.length === visibleProducts.length ? "Clear Samples" : `Select All (${visibleProducts.length})`}
          </Button>
        )}
      </div>

      {/* Category Filter Pills */}
      {availableCategories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
              categoryFilter === "ALL"
                ? "bg-[#4F46E5] text-white border-[#4F46E5]"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            All ({products.length})
          </button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? "bg-[#4F46E5] text-white border-[#4F46E5]"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {cat} ({products.filter((p) => p.category === cat).length})
            </button>
          ))}
        </div>
      )}

      {selectedSampleIds.length > 0 && (
        <div className="sticky top-16 z-20 rounded-xl border border-emerald-200 bg-emerald-50/95 backdrop-blur px-4 py-3 shadow-sm space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-emerald-900">
                {selectedSampleIds.length} Jewellery Sample(s) Selected
              </span>
              <label className="flex items-center gap-1.5 text-emerald-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSamplePrice}
                  onChange={(e) => setIncludeSamplePrice(e.target.checked)}
                />
                Include Live Price
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-white h-8"
                onClick={async () => {
                  const chosen = products.filter((p) => selectedSampleIds.includes(p.id));
                  await navigator.clipboard.writeText(buildSampleText(chosen));
                  setSuccessMsg(`Copied ${chosen.length} jewellery sample(s) to clipboard!`);
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy List
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-8"
                onClick={() => void shareSamplesDirect()}
              >
                <Share2 className="h-3.5 w-3.5" /> Send WhatsApp{selectedWaCustomer ? ` to ${selectedWaCustomer.name}` : ""}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => setSelectedSampleIds([])}>
                Clear
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-200/70">
            <select
              value={selectedWaCustomerId}
              onChange={(e) => setSelectedWaCustomerId(e.target.value)}
              className="h-8 rounded-lg border border-emerald-300 bg-white px-2 text-xs min-w-[200px]"
            >
              <option value="">Choose Customer (or leave blank)</option>
              {waCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
            <form onSubmit={addQuickWaCustomer} className="flex flex-wrap items-center gap-1.5">
              <Input className="h-8 w-36 bg-white text-xs" placeholder="New Name" value={quickWaName} onChange={(e) => setQuickWaName(e.target.value)} />
              <Input className="h-8 w-36 bg-white text-xs" placeholder="10-digit Phone" value={quickWaPhone} onChange={(e) => setQuickWaPhone(e.target.value)} />
              <Button type="submit" size="sm" variant="outline" className="h-8 bg-white text-xs">+ Add Customer</Button>
            </form>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loadingList && products.length === 0 && (
          <div className="col-span-full rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            Loading jewellery catalogue...
          </div>
        )}
        {!loadingList && products.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center space-y-3">
            <Gem className="h-10 w-10 text-[#C9A35C] mx-auto" />
            <div>
              <p className="text-sm font-bold text-slate-900">No products in your catalogue yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Start by adding your first ring, bangle, necklace, or earring to generate its barcode &amp; live selling price.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null);
                setCatError("");
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Your First Jewellery Product
            </Button>
          </div>
        )}
        {visibleProducts.map((p) => (
          <Card key={p.id} className={`overflow-hidden transition-all ${selectedSampleIds.includes(p.id) ? "ring-2 ring-emerald-500 border-emerald-400" : ""}`}>
            <div className="aspect-[16/10] bg-white border-b border-slate-100 relative flex items-center justify-center">
              <img
                src={resolveProductImage(p.images[0]?.filePath, p.name, p.category)}
                alt={p.name}
                className="h-full w-full object-contain p-2"
                loading="lazy"
              />
              <div className="absolute top-2 left-2 flex gap-1 items-center">
                <label
                  title="Select as WhatsApp Design Sample"
                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/95 border border-slate-300 shadow-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedSampleIds.includes(p.id)}
                    onChange={() =>
                      setSelectedSampleIds((prev) =>
                        prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                      )
                    }
                  />
                </label>
                <Badge>{p.category}</Badge>
                <Badge variant="gold">{p.purityLabel}</Badge>
              </div>
              {p.isDemo && (
                <Badge variant="secondary" className="absolute top-2 right-2">
                  DEMO
                </Badge>
              )}
            </div>
            <CardContent className="p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-[#4F46E5] font-semibold">{p.code}</p>
                  <h3 className="font-semibold text-sm text-slate-900">{p.name}</h3>
                </div>
                <Badge variant={p.stockQty <= p.reorderLevel ? "warning" : "success"}>
                  Qty: {p.stockQty}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-50 p-2 text-[11px] tabular-nums">
                <div>
                  <span className="text-slate-400 block">Gross</span>
                  <span className="font-semibold">{Number(p.grossWeightG).toFixed(3)}g</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Net Gold</span>
                  <span className="font-semibold">{Number(p.netWeightG).toFixed(3)}g</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Tray</span>
                  <span className="font-semibold">{p.locationTray || "-"}</span>
                </div>
              </div>

              {p.aiTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {p.aiTags.slice(0, 4).map((tag) => (
                    <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block">
                    Making: ₹{p.makingChargeVal} ({p.makingChargeType.toLowerCase()})
                  </span>
                  <span className="font-bold text-sm text-[#4F46E5] tabular-nums">
                    Live Price: ₹
                    {Number(
                      calculateJewelleryPrice({
                        netWeightG: p.netWeightG,
                        ratePerGram: ratesMap[p.purityLabel] ?? 7200,
                        makingChargeType: p.makingChargeType as "PER_GRAM" | "FIXED" | "PERCENTAGE",
                        makingChargeVal: p.makingChargeVal,
                        stoneCharges: p.stoneCharges,
                        gstPct: 3,
                      }).totalAmount
                    ).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit" onClick={() => openEditProduct(p)}>
                    <Pencil className="h-3.5 w-3.5 text-slate-500" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" title="Delete" onClick={() => deleteProduct(p)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setLabelProduct(p)}>
                    <QrCode className="h-3.5 w-3.5" /> Label
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Add Product + AI Photo Recognition Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Jewellery Product (AI Image Tagging)</DialogTitle>
            <DialogDescription>
              Upload a photo for AI category/style tagging. Enter exact scale weight &amp; purity manually.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveProduct} className="space-y-3 text-xs">
            <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/30 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" />
                  Upload Jewellery Photograph (Local Vision AI)
                </span>
                {analyzing && <Badge>Analyzing photo...</Badge>}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file);
                }}
                className="block w-full text-xs text-slate-600"
              />
              {aiNotice && (
                <p className="text-[11px] text-amber-700 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {aiNotice}
                </p>
              )}
              {dupNotice && (
                <p className="text-[11px] text-red-600 font-medium flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {dupNotice}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-slate-700">Product Name *</label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="font-medium text-slate-700">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  {["Ring", "Necklace", "Bangle", "Earring", "Chain", "Bracelet", "Pendant", "Coin"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Purity *</label>
                <select
                  value={form.purityLabel}
                  onChange={(e) => setForm({ ...form, purityLabel: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  {["24K (999)", "22K (916)", "18K (750)", "14K (585)", "Silver 999", "Silver 925"].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-700">Gross Wt (g) *</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={form.grossWeightG}
                    onChange={(e) => setForm({ ...form, grossWeightG: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Stone Wt (g)</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={form.stoneWeightG}
                    onChange={(e) => setForm({ ...form, stoneWeightG: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700">Making Charge Type</label>
                <select
                  value={form.makingChargeType}
                  onChange={(e) =>
                    setForm({ ...form, makingChargeType: e.target.value as "PER_GRAM" | "FIXED" | "PERCENTAGE" })
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="PER_GRAM">Per Gram (₹/g)</option>
                  <option value="FIXED">Fixed (₹)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-700">Making Value</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.makingChargeVal}
                    onChange={(e) => setForm({ ...form, makingChargeVal: e.target.value })}
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Stone Charges (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.stoneCharges}
                    onChange={(e) => setForm({ ...form, stoneCharges: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-700">Stock Qty</label>
                  <Input
                    type="number"
                    value={form.stockQty}
                    onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Tray / Location</label>
                  <Input
                    value={form.locationTray}
                    onChange={(e) => setForm({ ...form, locationTray: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700">AI Searchable Tags (comma-separated)</label>
                <Input value={form.aiTags} onChange={(e) => setForm({ ...form, aiTags: e.target.value })} />
              </div>
            </div>

            <div>
              <label className="font-medium text-slate-700">Short Description</label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>

            {(() => {
              const netWt = Math.max(0, Number(form.grossWeightG || 0) - Number(form.stoneWeightG || 0));
              const rate = ratesMap[form.purityLabel] ?? 7200;
              const live = calculateJewelleryPrice({
                netWeightG: netWt,
                ratePerGram: rate,
                makingChargeType: form.makingChargeType,
                makingChargeVal: Number(form.makingChargeVal || 0),
                stoneCharges: Number(form.stoneCharges || 0),
                gstPct: 3,
              });
              return (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>
                    Net Wt: <b>{D(netWt).toFixed(3)}g</b> @ Live {form.purityLabel} Rate <b>₹{rate}/g</b>
                  </span>
                  <span className="font-bold text-[#4F46E5] tabular-nums">
                    Est. Selling Price (incl. 3% GST): ₹{Number(live.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              );
            })()}

            <div className="flex justify-between items-center gap-2 pt-2">
              <Button type="button" variant="gold" size="sm" onClick={aiAutofillCharges}>
                <Sparkles className="h-3.5 w-3.5" /> AI Auto-Fill Making &amp; Price
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Product & Generate Barcode"}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Barcode & QR Tag Preview */}
      <Dialog open={Boolean(labelProduct)} onOpenChange={() => setLabelProduct(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Printable Barcode &amp; QR Tag</DialogTitle>
            <DialogDescription>{labelProduct?.code}</DialogDescription>
          </DialogHeader>
          {labelProduct && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-300 bg-white p-4 text-center space-y-2">
                <p className="text-xs font-bold text-slate-900">{labelProduct.name}</p>
                <p className="text-[11px] text-slate-600">
                  {labelProduct.purityLabel} • G:{Number(labelProduct.grossWeightG).toFixed(3)}g • N:
                  {Number(labelProduct.netWeightG).toFixed(3)}g
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <BarcodeCanvas value={labelProduct.barcodeValue} height={36} />
                  <QrCodeCanvas value={labelProduct.code} size={64} />
                </div>
              </div>
              <Button className="w-full" asChild>
                <a href={`/api/products/tags-pdf?ids=${labelProduct.id}`} target="_blank" rel="noreferrer">
                  <Printer className="h-4 w-4" /> Open Printable Tag PDF
                </a>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
