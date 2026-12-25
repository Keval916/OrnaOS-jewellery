"use client";

import { useEffect, useRef, useState } from "react";
import {
  Share2,
  Download,
  Copy,
  CheckCircle2,
  ImagePlus,
  Users,
  Sparkles,
  MessageCircle,
  Upload,
  CheckSquare,
  Square,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLiveRates } from "@/lib/hooks/useLiveRates";

interface CustomerParty {
  id: string;
  name: string;
  phone: string | null;
  city?: string | null;
}

interface CatalogueProduct {
  id: string;
  code: string;
  name: string;
  category: string;
  purityLabel: string;
  grossWeightG: string;
  netWeightG: string;
  stockQty: number;
  liveEstimatedPrice?: string | null;
}

type PosterTheme = "royal_midnight" | "luxury_ivory" | "bridal_maroon" | "modern_indigo";

const POSTER_THEMES: Record<PosterTheme, { name: string; bg1: string; bg2: string; accent: string; text: string; sub: string; cardBg: string }> = {
  royal_midnight: {
    name: "Royal Gold & Midnight",
    bg1: "#0F172A",
    bg2: "#1E1B4B",
    accent: "#C9A35C",
    text: "#FFFFFF",
    sub: "#E2E8F0",
    cardBg: "rgba(255,255,255,0.07)",
  },
  luxury_ivory: {
    name: "Luxury Ivory & Gold",
    bg1: "#FFFDF7",
    bg2: "#F8EFE0",
    accent: "#967332",
    text: "#1E293B",
    sub: "#475569",
    cardBg: "rgba(255,255,255,0.92)",
  },
  bridal_maroon: {
    name: "Bridal Festive Maroon",
    bg1: "#450A0A",
    bg2: "#7F1D1D",
    accent: "#F5D08A",
    text: "#FFFFFF",
    sub: "#FEE2E2",
    cardBg: "rgba(0,0,0,0.22)",
  },
  modern_indigo: {
    name: "Modern Indigo Studio",
    bg1: "#312E81",
    bg2: "#4F46E5",
    accent: "#FDE68A",
    text: "#FFFFFF",
    sub: "#E0E7FF",
    cardBg: "rgba(255,255,255,0.12)",
  },
};

const MESSAGE_TEMPLATES = [
  {
    id: "making_off",
    label: "Making Charge Off",
    headline: "FLAT 25% OFF",
    subheadline: "On Making Charges • 22K Hallmarked Gold",
    message: "Special Showroom Offer! Flat 25% OFF on Making Charges across our latest 22K HUID Hallmarked Gold Collection. Visit us today or reply to book your private viewing!",
  },
  {
    id: "bridal",
    label: "Bridal Collection",
    headline: "NEW BRIDAL EDIT",
    subheadline: "Royal Kundan, Antique & Diamond Sets",
    message: "Introducing our New Bridal Collection! Handcrafted necklaces, bangles & solitaire rings now ready in showroom. Reply on WhatsApp for live video preview & today's rate.",
  },
  {
    id: "festive",
    label: "Festive / Dhanteras",
    headline: "FESTIVE SPECIAL",
    subheadline: "Zero Deduction on Old Gold Exchange",
    message: "Festive Blessings! Enjoy 0% Deduction on Old Gold Exchange + Assured Gifts on Diamond Jewellery. Valid for a limited time only. Visit our showroom today!",
  },
  {
    id: "product",
    label: "Product Showcase",
    headline: "FEATURED PIECE",
    subheadline: "Limited Edition • Certified Jewellery",
    message: "Just Arrived! Check out this exclusive featured design at our showroom. Message us back to reserve it on a 2-hour hold or ask for exact weight & price.",
  },
];

export default function ShowroomMarketingPage() {
  const { ratesMap } = useLiveRates();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [customers, setCustomers] = useState<CustomerParty[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueProduct[]>([]);
  const [selectedProdIds, setSelectedProdIds] = useState<string[]>([]);
  const [prodSearchQ, setProdSearchQ] = useState("");
  const [includePrice, setIncludePrice] = useState(true);
  const [searchQ, setSearchQ] = useState("");
  const [msgNotice, setMsgNotice] = useState("");
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [cloudApiReady, setCloudApiReady] = useState(false);
  const [isSendingBulk, setIsSendingBulk] = useState(false);

  // Branded Offer Post State
  const [theme, setTheme] = useState<PosterTheme>("royal_midnight");
  const [layout, setLayout] = useState<"center" | "split" | "badge">("center");
  const [customBg1, setCustomBg1] = useState("#0F172A");
  const [customBg2, setCustomBg2] = useState("#1E1B4B");
  const [customAccent, setCustomAccent] = useState("#C9A35C");
  const [customText, setCustomText] = useState("#FFFFFF");
  const [productScale, setProductScale] = useState(100);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [bgThreshold, setBgThreshold] = useState(38);
  const [rawProductUrl, setRawProductUrl] = useState("");

  const [shopName, setShopName] = useState("Your Jewellery Showroom");
  const [shopPhone, setShopPhone] = useState("+91 98XXXXXXXX");
  const [shopCity, setShopCity] = useState("Ahmedabad");
  const [headline, setHeadline] = useState("FLAT 25% OFF");
  const [subheadline, setSubheadline] = useState("On Making Charges • 22K Hallmarked Gold");
  const [showLiveRate, setShowLiveRate] = useState(true);
  const [whatsappMessage, setWhatsappMessage] = useState(MESSAGE_TEMPLATES[0].message);

  const [logoDataUrl, setLogoDataUrl] = useState<string>("");
  const [productDataUrl, setProductDataUrl] = useState<string>("");

  // Load real showroom customers + real catalogue products
  useEffect(() => {
    fetch("/api/parties")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = (d?.customers || []) as CustomerParty[];
        setCustomers(list);
        const validIds = list.filter((c) => c.phone && c.phone.replace(/\D/g, "").length >= 10).map((c) => c.id);
        setSelectedIds(validIds);
      })
      .catch(() => undefined);

    fetch("/api/products")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setCatalogue((d?.products || []) as CatalogueProduct[]);
      })
      .catch(() => undefined);

    fetch("/api/whatsapp/send")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setCloudApiReady(Boolean(d?.configured));
      })
      .catch(() => undefined);
  }, []);

  // Client-side Transparent Background Removal (samples corner pixels + soft edge feathering)
  useEffect(() => {
    if (!rawProductUrl) {
      setProductDataUrl("");
      return;
    }
    if (!autoRemoveBg) {
      setProductDataUrl(rawProductUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const maxDim = 900;
      const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * sc));
      c.height = Math.max(1, Math.round(img.height * sc));
      const ctx = c.getContext("2d");
      if (!ctx) return setProductDataUrl(rawProductUrl);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const imageData = ctx.getImageData(0, 0, c.width, c.height);
      const data = imageData.data;

      // Average the 4 corner pixels to detect the background color
      const idx = (x: number, y: number) => (y * c.width + x) * 4;
      const corners = [
        idx(2, 2),
        idx(c.width - 3, 2),
        idx(2, c.height - 3),
        idx(c.width - 3, c.height - 3),
      ];
      let br = 0, bg = 0, bb = 0;
      for (const p of corners) {
        br += data[p];
        bg += data[p + 1];
        bb += data[p + 2];
      }
      br /= 4; bg /= 4; bb /= 4;

      const thr = bgThreshold;
      const feather = 18;
      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i] - br;
        const dg = data[i + 1] - bg;
        const db = data[i + 2] - bb;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < thr) {
          data[i + 3] = 0; // fully transparent
        } else if (dist < thr + feather) {
          data[i + 3] = Math.round(((dist - thr) / feather) * 255); // smooth feathered edge
        }
      }
      ctx.putImageData(imageData, 0, 0);
      setProductDataUrl(c.toDataURL("image/png"));
    };
    img.src = rawProductUrl;
  }, [rawProductUrl, autoRemoveBg, bgThreshold]);

  // Sync preset theme colors when user clicks a preset
  const applyThemePreset = (key: PosterTheme) => {
    setTheme(key);
    const th = POSTER_THEMES[key];
    setCustomBg1(th.bg1);
    setCustomBg2(th.bg2);
    setCustomAccent(th.accent);
    setCustomText(th.text);
  };

  // Re-render 1080x1080 HD Branded Poster Canvas whenever inputs change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const S = 1080;
    canvas.width = S;
    canvas.height = S;
    const th = {
      ...POSTER_THEMES[theme],
      bg1: customBg1,
      bg2: customBg2,
      accent: customAccent,
      text: customText,
    };

    const drawPoster = (logoImg?: HTMLImageElement, prodImg?: HTMLImageElement) => {
      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, layout === "split" ? S : 0, S);
      grad.addColorStop(0, th.bg1);
      grad.addColorStop(1, th.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, S, S);

      // Luxury Split subtle diagonal panel
      if (layout === "split") {
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.moveTo(0, S * 0.62);
        ctx.lineTo(S, S * 0.44);
        ctx.lineTo(S, S);
        ctx.lineTo(0, S);
        ctx.closePath();
        ctx.fill();
      }

      // Decorative double gold frame
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = layout === "badge" ? 10 : 6;
      ctx.strokeRect(36, 36, S - 72, S - 72);
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 52, S - 104, S - 104);

      // Soft ambient corner shimmer
      const glow = ctx.createRadialGradient(S / 2, 340, 40, S / 2, 340, 440);
      glow.addColorStop(0, "rgba(201,163,92,0.22)");
      glow.addColorStop(1, "rgba(201,163,92,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, S, S);

      // Top Brand Header (Custom Logo + Showroom Name)
      let topY = 88;
      if (logoImg) {
        const maxH = 92;
        const maxW = 240;
        const ratio = Math.min(maxW / logoImg.width, maxH / logoImg.height);
        const lw = logoImg.width * ratio;
        const lh = logoImg.height * ratio;
        ctx.save();
        ctx.fillStyle = "rgba(255,255,255,0.94)";
        ctx.beginPath();
        ctx.roundRect((S - lw) / 2 - 14, topY - 8, lw + 28, lh + 16, 16);
        ctx.fill();
        ctx.drawImage(logoImg, (S - lw) / 2, topY, lw, lh);
        ctx.restore();
        topY += lh + 24;
      }

      ctx.fillStyle = th.accent;
      ctx.font = "bold 34px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(shopName.toUpperCase(), S / 2, topY + 26);
      topY += 56;

      // Optional Product Showcase Photo (supports transparent PNG cleanly!)
      if (prodImg) {
        const factor = productScale / 100;
        const boxW = Math.round(520 * factor);
        const boxH = Math.round(370 * factor);
        const bx = (S - boxW) / 2;
        const by = topY + 12;
        ctx.save();
        if (!autoRemoveBg) {
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, 28);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.clip();
        }
        const scale = autoRemoveBg
          ? Math.min(boxW / prodImg.width, boxH / prodImg.height)
          : Math.max(boxW / prodImg.width, boxH / prodImg.height);
        const pw = prodImg.width * scale;
        const ph = prodImg.height * scale;
        if (autoRemoveBg) {
          ctx.shadowColor = "rgba(0,0,0,0.35)";
          ctx.shadowBlur = 28;
          ctx.shadowOffsetY = 14;
        }
        ctx.drawImage(prodImg, bx + (boxW - pw) / 2, by + (boxH - ph) / 2, pw, ph);
        ctx.restore();

        if (!autoRemoveBg) {
          ctx.strokeStyle = th.accent;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.roundRect(bx, by, boxW, boxH, 28);
          ctx.stroke();
        }

        topY = Math.min(S - 290, by + boxH + 34);
      } else {
        // Luxury geometric diamond emblem when no product photo is uploaded
        const cy = topY + 100;
        ctx.fillStyle = th.accent;
        ctx.beginPath();
        ctx.moveTo(S / 2, cy - 68);
        ctx.lineTo(S / 2 + 68, cy);
        ctx.lineTo(S / 2, cy + 68);
        ctx.lineTo(S / 2 - 68, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = th.bg1;
        ctx.beginPath();
        ctx.moveTo(S / 2, cy - 42);
        ctx.lineTo(S / 2 + 42, cy);
        ctx.lineTo(S / 2, cy + 42);
        ctx.lineTo(S / 2 - 42, cy);
        ctx.closePath();
        ctx.fill();
        topY = cy + 128;
      }

      // Main Offer Headline
      ctx.fillStyle = th.text;
      ctx.font = "900 84px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(headline.slice(0, 22), S / 2, Math.min(S - 230, topY + 42));

      // Subheadline
      ctx.fillStyle = th.sub;
      ctx.font = "500 32px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(subheadline.slice(0, 48), S / 2, Math.min(S - 178, topY + 94));

      // Live Rate Pill (optional)
      const r22 = ratesMap["22K (916)"];
      const r24 = ratesMap["24K (999)"];
      if (showLiveRate && (r22 || r24)) {
        const pillText = [
          r24 ? `24K ₹${Math.round(r24).toLocaleString("en-IN")}/g` : "",
          r22 ? `22K ₹${Math.round(r22).toLocaleString("en-IN")}/g` : "",
        ].filter(Boolean).join("   |   ");
        ctx.fillStyle = th.cardBg;
        ctx.beginPath();
        ctx.roundRect(S / 2 - 270, S - 156, 540, 50, 25);
        ctx.fill();
        ctx.strokeStyle = th.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = th.accent;
        ctx.font = "bold 24px 'Segoe UI', Arial, sans-serif";
        ctx.fillText(pillText, S / 2, S - 122);
      }

      // Footer Contact
      ctx.fillStyle = th.sub;
      ctx.font = "600 24px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(`${shopCity}  •  WhatsApp: ${shopPhone}`, S / 2, S - 74);
    };

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = src;
      });

    Promise.all([
      logoDataUrl ? loadImg(logoDataUrl).catch(() => undefined) : Promise.resolve(undefined),
      productDataUrl ? loadImg(productDataUrl).catch(() => undefined) : Promise.resolve(undefined),
    ]).then(([logo, prod]) => drawPoster(logo, prod));
  }, [theme, layout, customBg1, customBg2, customAccent, customText, productScale, autoRemoveBg, shopName, shopPhone, shopCity, headline, subheadline, showLiveRate, logoDataUrl, productDataUrl, ratesMap]);

  function addQuickCustomer(e: React.FormEvent) {
    e.preventDefault();
    let name = quickName.trim();
    let phone = quickPhone.trim();
    // Auto-swap if user accidentally typed phone in the name box and name in the phone box
    const nameDigits = name.replace(/\D/g, "");
    const phoneDigits = phone.replace(/\D/g, "");
    if (nameDigits.length >= 10 && phoneDigits.length < 10) {
      const tmp = name;
      name = phone;
      phone = tmp;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (!name || cleanPhone.length < 10) {
      setMsgNotice("Please enter both a customer name and a valid 10-digit WhatsApp number.");
      return;
    }
    const newId = `local-${Date.now()}`;
    setCustomers((prev) => [{ id: newId, name, phone: cleanPhone, city: shopCity }, ...prev]);
    setSelectedIds((prev) => [newId, ...prev]);
    setQuickName("");
    setQuickPhone("");
    setMsgNotice(`Added ${name} (${cleanPhone}) to your WhatsApp send list!`);
  }

  function handleUpload(setter: (url: string) => void) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => setter(String(reader.result || ""));
      reader.readAsDataURL(file);
    };
  }

  function downloadPosterPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${shopName.replace(/\s+/g, "_")}_Offer_Post.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setMsgNotice("Downloaded 1080×1080 HD Offer Poster PNG — attach it in WhatsApp!");
  }

  async function copyCaption() {
    const text = `*${shopName}*\n\n${headline}\n${subheadline}\n\n${whatsappMessage}\n\nCity: ${shopCity} | Call/WhatsApp: ${shopPhone}`;
    await navigator.clipboard.writeText(text);
    setMsgNotice("Copied WhatsApp caption to clipboard!");
  }

  function buildCaptionText() {
    return `*${shopName}*\n*${headline}* — ${subheadline}\n\n${whatsappMessage}\n\nCity: ${shopCity} | Call/WhatsApp: ${shopPhone}`;
  }

  function buildWaChatUrl(phone: string) {
    const digits = phone.replace(/\D/g, "");
    const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${cleanPhone}`;
  }

  async function autoSendViaCloudApi(targets: CustomerParty[]) {
    const canvas = canvasRef.current;
    if (!canvas || targets.length === 0) return;
    setIsSendingBulk(true);
    setMsgNotice(`Sending combined HD Poster + Caption directly to ${targets.length} customer(s)...`);
    try {
      const imageBase64 = canvas.toDataURL("image/png");
      const caption = buildCaptionText();
      const resp = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients: targets.map((t) => ({ name: t.name, phone: t.phone! })),
          caption,
          imageBase64,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        sentCount?: number;
        failedCount?: number;
        error?: string;
        results?: Array<{ phone: string; name?: string; ok: boolean; error?: string }>;
      };
      if (!resp.ok) {
        setMsgNotice(data.error || "Failed to send via WhatsApp Cloud API.");
        return;
      }
      const okPhones = new Set((data.results || []).filter((r) => r.ok).map((r) => r.phone.slice(-10)));
      const okIds = targets
        .filter((t) => t.phone && okPhones.has(t.phone.replace(/\D/g, "").slice(-10)))
        .map((t) => t.id);
      setSentIds((prev) => Array.from(new Set([...prev, ...okIds])));
      setMsgNotice(
        `Sent ${data.sentCount ?? 0} combined Image + Caption message(s) directly to WhatsApp!${
          (data.failedCount ?? 0) > 0 ? ` (${data.failedCount} failed — check token or opted-in number)` : ""
        }`,
      );
    } catch {
      setMsgNotice("Network error while calling WhatsApp Cloud API.");
    } finally {
      setIsSendingBulk(false);
    }
  }

  async function sendImageAndTextWhatsApp(phone: string, customerId: string, customerName: string) {
    // 1. If Meta WhatsApp Business Cloud API is configured, auto-send ONE single Image+Caption message directly to this exact phone number!
    if (cloudApiReady) {
      await autoSendViaCloudApi([{ id: customerId, name: customerName, phone }]);
      return;
    }

    // 2. Free WhatsApp Web mode (NEVER uses navigator.share so WhatsApp does NOT ask "who to send to?"):
    //    Opens the EXACT selected contact chat WITHOUT a separate text message, and copies the HD PNG image
    //    to the clipboard so Ctrl+V opens the single Image+Caption composer!
    const canvas = canvasRef.current;
    setSentIds((p) => (p.includes(customerId) ? p : [...p, customerId]));

    let copiedImg = false;
    if (canvas && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      try {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
        if (blob) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          copiedImg = true;
        }
      } catch {
        copiedImg = false;
      }
    }

    window.open(buildWaChatUrl(phone), "_blank", "noopener,noreferrer");
    setMsgNotice(
      copiedImg
        ? `Opened ${customerName}'s exact WhatsApp chat (no contact picker!). Press Ctrl+V to paste the HD Poster, click "Copy Text" to add the caption underneath, and hit Send once so both go as 1 message.`
        : `Opened ${customerName}'s exact WhatsApp chat. Click "Save PNG" to attach the poster + "Copy Text" for the caption box so both go as 1 message.`,
    );
  }

  const filteredCustomers = customers.filter((c) => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.phone || "").includes(q);
  });

  const toggleCustomer = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleAll = () => {
    const withPhone = filteredCustomers.filter((c) => c.phone && c.phone.replace(/\D/g, "").length >= 10).map((c) => c.id);
    if (selectedIds.length === withPhone.length && withPhone.length > 0) setSelectedIds([]);
    else setSelectedIds(withPhone);
  };

  const selectedCustomers = customers.filter((c) => selectedIds.includes(c.id) && c.phone);

  const filteredCatalogue = catalogue.filter((p) => {
    const q = prodSearchQ.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  const selectedProducts = catalogue.filter((p) => selectedProdIds.includes(p.id));

  function toggleProduct(id: string) {
    setSelectedProdIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function buildSampleMessage() {
    const itemsText = selectedProducts
      .map(
        (p, i) =>
          `${i + 1}. *${p.name}* (${p.code})\n   • ${p.purityLabel} | Net: ${Number(p.netWeightG).toFixed(3)} g` +
          (includePrice && p.liveEstimatedPrice ? ` | Est: ₹${Number(p.liveEstimatedPrice).toLocaleString("en-IN")}` : " | Reply for today's best price"),
      )
      .join("\n\n");
    return `*${shopName} — Jewellery Design Samples*\n\n${itemsText}\n\nCity: ${shopCity} | Call/WhatsApp: ${shopPhone}\nReply with the design code to reserve on hold!`;
  }

  async function copySamplesText() {
    if (selectedProducts.length === 0) return;
    await navigator.clipboard.writeText(buildSampleMessage());
    setMsgNotice(`Copied ${selectedProducts.length} design sample(s) ready to paste in WhatsApp!`);
  }

  function sendSamplesToCustomer(phone: string, customerName: string) {
    if (selectedProducts.length === 0) {
      setMsgNotice("Select at least 1 product from Catalogue Samples first.");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(buildSampleMessage())}`, "_blank", "noopener,noreferrer");
    setMsgNotice(`Opened WhatsApp for ${customerName} with ${selectedProducts.length} design sample(s)!`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-emerald-600" />
            WhatsApp Marketing &amp; Offer Post Studio
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create branded 1080×1080 offer posters with your <strong>own showroom logo &amp; product photo</strong>, and share via WhatsApp to single or multiple customers in one click.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void copyCaption()}>
            <Copy className="h-3.5 w-3.5" /> Copy Caption
          </Button>
          <Button size="sm" onClick={downloadPosterPng}>
            <Download className="h-3.5 w-3.5" /> Download HD Poster
          </Button>
        </div>
      </div>

      {msgNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msgNotice}</span>
        </div>
      )}

      <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
        cloudApiReady
          ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
          : "border-amber-200 bg-amber-50/70 text-amber-900"
      }`}>
        <div>
          <strong>{cloudApiReady ? "Auto-Send Active (Meta WhatsApp Cloud API)" : "Manual Browser Mode (Meta WhatsApp Cloud API not connected yet)"}</strong>
          <p className="text-[11px] opacity-90 mt-0.5">
            {cloudApiReady
              ? "1 click automatically sends Image + Caption together as 1 single message directly to every selected customer number."
              : "To auto-send Image + Caption together as 1 message directly to selected numbers (no contact picker, no Ctrl+V), add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in .env.local or Vercel."}
          </p>
        </div>
        {cloudApiReady && selectedCustomers.length > 0 && (
          <Button
            size="sm"
            disabled={isSendingBulk}
            onClick={() => void autoSendViaCloudApi(selectedCustomers)}
            className="shrink-0 bg-emerald-600 hover:bg-emerald-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {isSendingBulk ? "Sending..." : `Auto-Send All (${selectedCustomers.length})`}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Poster Builder + Templates + Customers */}
        <div className="lg:col-span-7 space-y-4">
          <Tabs defaultValue="poster" className="space-y-4">
            <TabsList className="bg-white border border-slate-200 p-1 rounded-xl">
              <TabsTrigger value="poster">
                <Sparkles className="h-3.5 w-3.5 mr-1" /> 1. Branded Offer Post
              </TabsTrigger>
              <TabsTrigger value="whatsapp">
                <Users className="h-3.5 w-3.5 mr-1" /> 2. Single / Multi WhatsApp ({selectedCustomers.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="poster" className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Quick Offer Templates</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {MESSAGE_TEMPLATES.map((tpl) => (
                    <Button
                      key={tpl.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => {
                        setHeadline(tpl.headline);
                        setSubheadline(tpl.subheadline);
                        setWhatsappMessage(tpl.message);
                      }}
                    >
                      {tpl.label}
                    </Button>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Design, Own Logo &amp; Product Photo</CardTitle>
                  <CardDescription className="text-xs">Every jeweller can upload their own logo &amp; product photo — rendered locally in HD.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {/* Theme selector */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(POSTER_THEMES) as PosterTheme[]).map((key) => {
                      const th = POSTER_THEMES[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyThemePreset(key)}
                          className={`rounded-lg border p-2 text-left transition cursor-pointer ${
                            theme === key ? "border-[#4F46E5] ring-2 ring-indigo-200" : "border-slate-200"
                          }`}
                        >
                          <div className="h-5 w-full rounded" style={{ background: `linear-gradient(90deg, ${th.bg1}, ${th.bg2})` }} />
                          <p className="text-[10px] font-semibold mt-1 text-slate-700">{th.name}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Colours & Layout */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <label className="text-[10px] font-medium text-slate-600 flex flex-col gap-1">
                      BG Start
                      <input type="color" value={customBg1} onChange={(e) => setCustomBg1(e.target.value)} className="h-7 w-full rounded cursor-pointer" />
                    </label>
                    <label className="text-[10px] font-medium text-slate-600 flex flex-col gap-1">
                      BG End
                      <input type="color" value={customBg2} onChange={(e) => setCustomBg2(e.target.value)} className="h-7 w-full rounded cursor-pointer" />
                    </label>
                    <label className="text-[10px] font-medium text-slate-600 flex flex-col gap-1">
                      Gold Accent
                      <input type="color" value={customAccent} onChange={(e) => setCustomAccent(e.target.value)} className="h-7 w-full rounded cursor-pointer" />
                    </label>
                    <label className="text-[10px] font-medium text-slate-600 flex flex-col gap-1">
                      Text Colour
                      <input type="color" value={customText} onChange={(e) => setCustomText(e.target.value)} className="h-7 w-full rounded cursor-pointer" />
                    </label>
                    <label className="text-[10px] font-medium text-slate-600 flex flex-col gap-1">
                      Layout Style
                      <select value={layout} onChange={(e) => setLayout(e.target.value as typeof layout)} className="h-7 rounded border border-slate-300 bg-white text-[11px] px-1">
                        <option value="center">Classic Center</option>
                        <option value="split">Luxury Split</option>
                        <option value="badge">Bold Border</option>
                      </select>
                    </label>
                  </div>

                  {/* Uploads */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 cursor-pointer hover:bg-slate-100">
                      <Upload className="h-4 w-4 text-[#4F46E5]" />
                      <span className="font-medium text-slate-700">{logoDataUrl ? "Change Showroom Logo ✓" : "Upload Showroom Logo"}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleUpload(setLogoDataUrl)} />
                    </label>
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 cursor-pointer hover:bg-slate-100">
                      <ImagePlus className="h-4 w-4 text-[#C9A35C]" />
                      <span className="font-medium text-slate-700">{rawProductUrl ? "Change Product Photo ✓" : "Upload Product Photo"}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleUpload(setRawProductUrl)} />
                    </label>
                  </div>

                  {/* Auto Transparent PNG Background Removal Controls */}
                  {rawProductUrl && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer font-semibold text-emerald-900">
                          <input type="checkbox" checked={autoRemoveBg} onChange={(e) => setAutoRemoveBg(e.target.checked)} />
                          Auto Remove Background → Transparent PNG
                        </label>
                        <span className="text-[10px] text-emerald-700">Size: {productScale}%</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {autoRemoveBg && (
                          <label className="text-[10px] text-slate-700 space-y-1">
                            <span>BG Sensitivity ({bgThreshold})</span>
                            <input type="range" min={12} max={95} value={bgThreshold} onChange={(e) => setBgThreshold(Number(e.target.value))} className="w-full" />
                          </label>
                        )}
                        <label className="text-[10px] text-slate-700 space-y-1">
                          <span>Product Size ({productScale}%)</span>
                          <input type="range" min={60} max={135} value={productScale} onChange={(e) => setProductScale(Number(e.target.value))} className="w-full" />
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-medium text-slate-700">Showroom Name</label>
                      <Input value={shopName} onChange={(e) => setShopName(e.target.value)} />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700">WhatsApp / Phone</label>
                      <Input value={shopPhone} onChange={(e) => setShopPhone(e.target.value)} />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700">City</label>
                      <Input value={shopCity} onChange={(e) => setShopCity(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-medium text-slate-700">Offer Headline</label>
                      <Input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="FLAT 25% OFF" />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700">Subheadline</label>
                      <Input value={subheadline} onChange={(e) => setSubheadline(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label className="font-medium text-slate-700">WhatsApp Message Text</label>
                    <Textarea rows={3} value={whatsappMessage} onChange={(e) => setWhatsappMessage(e.target.value)} />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={showLiveRate} onChange={(e) => setShowLiveRate(e.target.checked)} />
                    <span className="text-slate-700">Include live 24K / 22K gold rate badge on poster</span>
                  </label>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="whatsapp" className="space-y-4">
              <Card>
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">Select Single or Multiple Customers</CardTitle>
                    <CardDescription className="text-xs">
                      Download the HD poster first, then click <strong>Send WhatsApp</strong> for each opted-in customer (safe against spam blocks).
                    </CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={toggleAll}>
                    {selectedIds.length > 0 ? "Clear / Toggle All" : "Select All"}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {/* Inline Quick Add Number */}
                  <form onSubmit={addQuickCustomer} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <label className="sm:col-span-5 text-[10px] font-semibold text-slate-600 space-y-1">
                      Customer Name
                      <Input className="h-8 bg-white text-xs font-normal" placeholder="e.g. Nileshbhai" value={quickName} onChange={(e) => setQuickName(e.target.value)} />
                    </label>
                    <label className="sm:col-span-5 text-[10px] font-semibold text-slate-600 space-y-1">
                      WhatsApp Number
                      <Input className="h-8 bg-white text-xs font-normal" placeholder="e.g. 9924687696" value={quickPhone} onChange={(e) => setQuickPhone(e.target.value)} />
                    </label>
                    <Button type="submit" size="sm" className="sm:col-span-2 h-8 text-xs">+ Add</Button>
                  </form>
                  <Input placeholder="Search customer name or phone..." value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {filteredCustomers.length === 0 ? (
                      <p className="p-6 text-center text-slate-400">No customers found. Add customers in Showroom → Customers &amp; Suppliers.</p>
                    ) : (
                      filteredCustomers.map((c) => {
                        const validPhone = Boolean(c.phone && c.phone.replace(/\D/g, "").length >= 10);
                        const checked = selectedIds.includes(c.id);
                        const isSent = sentIds.includes(c.id);
                        return (
                          <div key={c.id} className="flex items-center justify-between px-3 py-2.5 hover:bg-slate-50">
                            <button
                              type="button"
                              disabled={!validPhone}
                              onClick={() => toggleCustomer(c.id)}
                              className="flex items-center gap-2.5 text-left disabled:opacity-40 cursor-pointer"
                            >
                              {checked ? <CheckSquare className="h-4 w-4 text-[#4F46E5]" /> : <Square className="h-4 w-4 text-slate-300" />}
                              <div>
                                <p className="font-semibold text-slate-900">{c.name}</p>
                                <p className="text-[10px] text-slate-500">{c.phone || "No phone"} {c.city ? `• ${c.city}` : ""}</p>
                              </div>
                            </button>
                            {validPhone && (
                              <button
                                type="button"
                                onClick={() => void sendImageAndTextWhatsApp(c.phone!, c.id, c.name)}
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                  isSent ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-emerald-600 text-white hover:bg-emerald-700"
                                }`}
                              >
                                <Share2 className="h-3 w-3" /> {isSent ? "Sent ✓" : "Send Image + Text"}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {selectedCustomers.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#4F46E5]">Selected Queue ({selectedCustomers.length} Customers)</span>
                        <div className="flex items-center gap-2">
                          {cloudApiReady && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isSendingBulk}
                              onClick={() => void autoSendViaCloudApi(selectedCustomers)}
                              className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700"
                            >
                              {isSendingBulk ? "Sending..." : `Auto-Send All (${selectedCustomers.length})`}
                            </Button>
                          )}
                          <Badge variant="success">Sent: {selectedCustomers.filter((c) => sentIds.includes(c.id)).length} / {selectedCustomers.length}</Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedCustomers.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => void sendImageAndTextWhatsApp(c.phone!, c.id, c.name)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                              sentIds.includes(c.id)
                                ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                : "bg-white text-slate-800 border-slate-300 hover:border-emerald-500"
                            }`}
                          >
                            <MessageCircle className="h-3 w-3 text-emerald-600" />
                            {c.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* RIGHT: Live 1080x1080 HD Poster Preview */}
        <div className="lg:col-span-5">
          <Card className="sticky top-20 overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center justify-between">
                <span>Live HD Offer Poster (1080×1080)</span>
                <Badge variant="gold">WhatsApp Ready</Badge>
              </CardTitle>
              <CardDescription className="text-[11px]">Upload your own logo &amp; product photo — updates instantly.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-slate-200 shadow-sm bg-slate-900">
                <canvas ref={canvasRef} className="w-full h-auto block" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={downloadPosterPng} size="sm" className="w-full">
                  <Download className="h-3.5 w-3.5" /> Save PNG
                </Button>
                <Button onClick={() => void copyCaption()} variant="outline" size="sm" className="w-full">
                  <Copy className="h-3.5 w-3.5" /> Copy Text
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
