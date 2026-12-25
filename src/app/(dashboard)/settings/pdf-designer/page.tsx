"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ExternalLink, Palette, RefreshCw, Save, Upload } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

interface PdfConfig {
  invoiceTitle: string;
  footerText: string;
  signatoryLabel: string;
  logoPosition: "LEFT" | "CENTER" | "RIGHT";
  showLogo: boolean;
  showQr: boolean;
  showBorder: boolean;
  showAmountWords: boolean;
  showTagline: boolean;
  showNetWeight: boolean;
  showSignatures: boolean;
  showGstLine: boolean;
  primaryColor: string;
  accentColor: string;
}

const DEFAULT_CFG: PdfConfig = {
  invoiceTitle: "GST TAX INVOICE",
  footerText: "Thank you for your business! Subject to local jurisdiction. Verify applicable GST / HUID compliance.",
  signatoryLabel: "",
  logoPosition: "LEFT",
  showLogo: true,
  showQr: true,
  showBorder: true,
  showAmountWords: true,
  showTagline: true,
  showNetWeight: true,
  showSignatures: true,
  showGstLine: true,
  primaryColor: "#4F46E5",
  accentColor: "#C9A35C",
};

const TEMPLATES = [
  { id: "ROYAL_GOLD", name: "Royal Gold", desc: "Ivory & Champagne", swatch: "bg-[#FFFBF2] border-[#C9A35C] text-[#78350F]" },
  { id: "MODERN_INDIGO", name: "Modern Indigo", desc: "Crisp Indigo Banner", swatch: "bg-[#4F46E5] border-[#4F46E5] text-white" },
  { id: "BOUTIQUE_LUXE", name: "Boutique Luxe", desc: "Obsidian & Gold", swatch: "bg-[#0F172A] border-[#C9A35C] text-[#F5E1B8]" },
  { id: "CLASSIC_MINIMAL", name: "Classic Minimal", desc: "Ink-Saving Clean", swatch: "bg-white border-slate-400 text-slate-900" },
] as const;

export default function PdfDesignerPage() {
  const [company, setCompany] = useState<{
    name: string;
    tagline: string;
    gstNumber: string;
    phone: string;
    address: string;
    logoPath: string | null;
    pdfTemplate: string;
  } | null>(null);
  const [cfg, setCfg] = useState<PdfConfig>(DEFAULT_CFG);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.company) return;
        const c = d.company;
        setCompany({
          name: c.name || "",
          tagline: c.tagline || "",
          gstNumber: c.gstNumber || "",
          phone: c.phone || "",
          address: c.address || "",
          logoPath: c.logoPath || null,
          pdfTemplate: c.pdfTemplate || "ROYAL_GOLD",
        });
        setCfg({
          ...DEFAULT_CFG,
          signatoryLabel: `For ${c.name || "Company"}`,
          primaryColor: c.primaryColor || "#4F46E5",
          accentColor: c.accentColor || "#C9A35C",
          ...(c.pdfConfig || {}),
        });
      });
  }, []);

  async function renderPreview(nextCompany = company, nextCfg = cfg) {
    if (!nextCompany) return;
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/pdf/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: nextCompany.name,
          companyTagline: nextCompany.tagline,
          companyAddress: nextCompany.address,
          companyPhone: nextCompany.phone,
          companyGst: nextCompany.gstNumber,
          companyLogoDataUrl: nextCompany.logoPath,
          pdfTemplate: nextCompany.pdfTemplate,
          pdfConfig: nextCfg,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } finally {
      setLoadingPreview(false);
    }
  }

  useEffect(() => {
    if (!company) return;
    const timer = setTimeout(() => {
      void renderPreview(company, cfg);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company, cfg]);

  async function saveDesign() {
    if (!company) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_COMPANY",
          name: company.name,
          tagline: company.tagline,
          gstNumber: company.gstNumber,
          phone: company.phone,
          address: company.address,
          logoPath: company.logoPath,
          pdfTemplate: company.pdfTemplate,
          primaryColor: cfg.primaryColor,
          accentColor: cfg.accentColor,
          pdfConfig: cfg,
        }),
      });
      if (res.ok) {
        setMsg("PDF design & logo saved! Every invoice PDF will now use this exact design.");
        setTimeout(() => setMsg(""), 4000);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!company) {
    return <p className="text-xs text-slate-500 p-6">Loading PDF Designer...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="outline">
            <Link href="/settings"><ArrowLeft className="h-3.5 w-3.5" /> Settings</Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Palette className="h-5 w-5 text-[#4F46E5]" />
              Custom PDF Invoice Designer
            </h1>
            <p className="text-xs text-slate-500">Customize logo, colors, template style, text &amp; toggles with live full A4 PDF preview.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => renderPreview()} disabled={loadingPreview}>
            <RefreshCw className={`h-3.5 w-3.5 ${loadingPreview ? "animate-spin" : ""}`} /> Refresh Preview
          </Button>
          {previewUrl && (
            <Button size="sm" variant="outline" asChild>
              <a href={previewUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /> Full Tab</a>
            </Button>
          )}
          <Button size="sm" onClick={saveDesign} disabled={saving}>
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save PDF Design"}
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT CONTROLS */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Design Controls</CardTitle>
            <CardDescription className="text-xs">Changes update the real PDF preview automatically</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {/* Template Cards */}
            <div>
              <p className="font-semibold text-slate-700 mb-1.5">Template Style</p>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map((tpl) => {
                  const active = company.pdfTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setCompany({ ...company, pdfTemplate: tpl.id })}
                      className={`rounded-lg border-2 p-2 text-left cursor-pointer ${
                        active ? "border-[#4F46E5] ring-2 ring-indigo-100 bg-indigo-50/30" : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className={`h-5 w-full rounded border mb-1 flex items-center px-1.5 text-[9px] font-bold ${tpl.swatch}`}>{tpl.name}</div>
                      <p className="text-[10px] text-slate-500">{tpl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logo Upload & Position */}
            <div className="rounded-lg border p-3 space-y-2.5 bg-slate-50/60">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-slate-700">Company Logo</p>
                <div className="flex items-center gap-2">
                  {company.logoPath && (
                    <Button size="sm" variant="ghost" type="button" onClick={() => setCompany({ ...company, logoPath: null })}>Remove</Button>
                  )}
                  <label className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50">
                    <Upload className="h-3 w-3" /> Upload Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const img = new Image();
                          img.onload = () => {
                            const canvas = document.createElement("canvas");
                            const max = 280;
                            const scale = Math.min(1, max / Math.max(img.width, img.height));
                            canvas.width = Math.max(1, Math.round(img.width * scale));
                            canvas.height = Math.max(1, Math.round(img.height * scale));
                            const ctx = canvas.getContext("2d");
                            if (!ctx) return;
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            setCompany({ ...company, logoPath: canvas.toDataURL("image/png") });
                          };
                          img.src = String(reader.result || "");
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["LEFT", "CENTER", "RIGHT"] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setCfg({ ...cfg, logoPosition: pos })}
                    className={`rounded border py-1 text-[11px] font-medium cursor-pointer ${
                      cfg.logoPosition === pos ? "bg-[#4F46E5] text-white border-[#4F46E5]" : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Pickers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary Color</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={cfg.primaryColor} onChange={(e) => setCfg({ ...cfg, primaryColor: e.target.value })} className="h-8 w-10 rounded border cursor-pointer" />
                  <Input value={cfg.primaryColor} onChange={(e) => setCfg({ ...cfg, primaryColor: e.target.value })} className="h-8 font-mono text-[11px]" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Accent / Gold Color</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={cfg.accentColor} onChange={(e) => setCfg({ ...cfg, accentColor: e.target.value })} className="h-8 w-10 rounded border cursor-pointer" />
                  <Input value={cfg.accentColor} onChange={(e) => setCfg({ ...cfg, accentColor: e.target.value })} className="h-8 font-mono text-[11px]" />
                </div>
              </div>
            </div>

            {/* Text Customization */}
            <div className="space-y-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Invoice Title</label>
                <Input value={cfg.invoiceTitle} onChange={(e) => setCfg({ ...cfg, invoiceTitle: e.target.value })} className="h-8 text-xs" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Authorized Signatory Text</label>
                <Input value={cfg.signatoryLabel} onChange={(e) => setCfg({ ...cfg, signatoryLabel: e.target.value })} className="h-8 text-xs" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Footer / Terms &amp; Conditions</label>
                <textarea
                  rows={3}
                  className="w-full rounded-md border border-slate-200 p-2 text-xs"
                  value={cfg.footerText}
                  onChange={(e) => setCfg({ ...cfg, footerText: e.target.value })}
                />
              </div>
            </div>

            {/* Show / Hide Toggles */}
            <div className="grid grid-cols-2 gap-2.5 rounded-lg border p-3">
              {[
                ["showLogo", "Show Logo"],
                ["showBorder", "Outer Border Frame"],
                ["showQr", "Verification QR Code"],
                ["showAmountWords", "Amount in Words"],
                ["showNetWeight", "Total Metal Weight"],
                ["showSignatures", "Signature Lines"],
                ["showTagline", "Show Tagline"],
                ["showGstLine", "Address & GSTIN"],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-700">{label}</span>
                  <Switch
                    checked={Boolean(cfg[key as keyof PdfConfig])}
                    onCheckedChange={(v) => setCfg({ ...cfg, [key]: v })}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* RIGHT LIVE FULL A4 PDF PREVIEW */}
        <Card className="xl:col-span-7 overflow-hidden">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm">Live Full A4 PDF Preview</CardTitle>
              <CardDescription className="text-xs">Rendered directly by the real invoice PDF engine</CardDescription>
            </div>
            {loadingPreview && <span className="text-[11px] text-[#4F46E5] font-medium">Rendering PDF...</span>}
          </CardHeader>
          <CardContent className="p-2 bg-slate-200">
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="Live PDF Invoice Preview"
                className="w-full h-[780px] rounded border border-slate-300 bg-white"
              />
            ) : (
              <div className="h-[780px] flex items-center justify-center text-xs text-slate-500">Generating preview...</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
