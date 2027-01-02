"use client";

import { useEffect, useRef, useState } from "react";
import { ShoppingBag, Barcode, Trash2, Printer, RefreshCw, CheckCircle2, Camera, X, UserCheck, CreditCard } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toaster";
import { calculateJewelleryPrice, D, toFineWeight } from "@/lib/decimal";
import { invoiceWhatsAppMessage, whatsAppLink } from "@/lib/whatsapp";

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <path d="M16 3C8.82 3 3 8.82 3 16c0 2.31.61 4.56 1.77 6.54L3 29l6.65-1.74A12.94 12.94 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z" fill="#25D366" />
      <path fillRule="evenodd" clipRule="evenodd" d="M12.66 9.88c-.25-.56-.52-.57-.76-.58h-.65c-.23 0-.59.09-.9.43-.31.34-1.18 1.15-1.18 2.81 0 1.66 1.21 3.26 1.38 3.49.17.23 2.33 3.74 5.75 5.09 2.84 1.12 3.42.9 4.04.84.62-.06 1.99-.81 2.27-1.6.28-.79.28-1.46.2-1.6-.08-.14-.31-.23-.65-.4-.34-.17-1.99-.98-2.3-1.09-.31-.11-.53-.17-.76.17-.23.34-.87 1.09-1.07 1.32-.2.23-.39.25-.73.08-.34-.17-1.42-.52-2.71-1.67-1-.89-1.68-1.99-1.88-2.33-.2-.34-.02-.52.15-.69.15-.15.34-.39.51-.59.17-.2.23-.34.34-.56.11-.23.06-.42-.03-.59-.08-.17-.74-1.83-1.04-2.5Z" fill="#FFFFFF" />
    </svg>
  );
}

interface ProductItem {
  id: string;
  code: string;
  barcodeValue: string;
  name: string;
  purityLabel: string;
  netWeightG: string;
  makingChargeType: "PER_GRAM" | "FIXED" | "PERCENTAGE";
  makingChargeVal: string;
  stoneCharges: string;
  wastagePct: string;
  stockQty: number;
}

interface CartLine {
  product: ProductItem;
  qty: number;
  ratePerGram: number;
}

export default function PosBillingPage() {
  const scanRef = useRef<HTMLInputElement | null>(null);
  const [scanCode, setScanCode] = useState("");
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; phone: string }>>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});
  const [defaultTaxPct, setDefaultTaxPct] = useState(3);
  const [taxLabel, setTaxLabel] = useState("GST");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [paymentMode, setPaymentMode] = useState<"UPI" | "CASH" | "CARD" | "BANK_TRANSFER">("UPI");
  const [discount, setDiscount] = useState("0");
  const [paidAmount, setPaidAmount] = useState("");
  const [useOldGold, setUseOldGold] = useState(false);
  const [oldGold, setOldGold] = useState({
    itemDescription: "Old 22K Chain",
    grossWeightG: "5.000",
    meltedPurityPct: "90.0",
    deductionPct: "2.0",
  });
  const [lastInvoice, setLastInvoice] = useState<{
    id: string;
    invoiceNo: string;
    grandTotal: string;
    balanceDue: string;
    customerName: string;
    customerPhone?: string | null;
  } | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  const [camNote, setCamNote] = useState("");
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  function stopCameraScan() {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    setCamOpen(false);
  }

  async function startCameraScan() {
    setError("");
    setCamNote("Point camera at a jewellery barcode or QR tag...");
    setCamOpen(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      } catch {
        // Fallback for laptop/desktop built-in or USB webcams that reject facingMode: "environment"
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }
      camStreamRef.current = stream;
      if (camVideoRef.current) {
        camVideoRef.current.srcObject = stream;
        await camVideoRef.current.play();
      }
      const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      if (!BD) {
        setCamNote("Camera opened! Your browser doesn't support built-in BarcodeDetector — use a USB barcode scanner into the box above (press F2) or Chrome/Edge.");
        return;
      }
      const detector = new BD({ formats: ["code_128", "qr_code", "ean_13", "ean_8"] });
      const loop = async () => {
        if (!camStreamRef.current || !camVideoRef.current) return;
        try {
          const hits = await detector.detect(camVideoRef.current);
          if (hits.length > 0 && hits[0].rawValue) {
            const code = hits[0].rawValue.trim();
            setScanCode(code);
            const match = products.find(
              (p) => p.barcodeValue.toLowerCase() === code.toLowerCase() || p.code.toLowerCase() === code.toLowerCase()
            );
            if (match) {
              addProductToCart(match);
              setScanCode("");
              stopCameraScan();
              return;
            }
            setCamNote(`Scanned "${code}" — click Add or check stock.`);
            stopCameraScan();
            return;
          }
        } catch {
          // continue scanning
        }
        requestAnimationFrame(() => void loop());
      };
      requestAnimationFrame(() => void loop());
    } catch {
      setCamNote("Camera permission denied or no camera found. Connect a USB barcode scanner or type SKU + Enter.");
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/products").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/rates").then((r) => r.json()),
    ]).then(([pData, partyData, rData]) => {
      setProducts((pData.products || []).filter((p: ProductItem) => p.stockQty > 0));
      setCustomers(partyData.customers || []);
      const map: Record<string, number> = {};
      for (const r of rData.latest || []) {
        map[r.purityLabel] = Number(r.ratePerGram);
      }
      setRatesMap(map);
      if (typeof rData.defaultTaxPct === "number") setDefaultTaxPct(rData.defaultTaxPct);
      if (typeof rData.taxLabel === "string") setTaxLabel(rData.taxLabel);
    });
    scanRef.current?.focus();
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

  // Keyboard shortcuts: F2 focus scanner, F9 submit
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        scanRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function addProductToCart(product: ProductItem) {
    setError("");
    const rate = ratesMap[product.purityLabel] ?? 7200;
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stockQty) {
          setError(`Only ${product.stockQty} available for ${product.code}`);
          return prev;
        }
        return prev.map((l) => (l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product, qty: 1, ratePerGram: rate }];
    });
  }

  function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = scanCode.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) =>
        p.barcodeValue.toLowerCase() === q ||
        p.code.toLowerCase() === q ||
        p.name.toLowerCase().includes(q)
    );
    if (!match) {
      setError(`No in-stock product found for "${scanCode}"`);
      return;
    }
    addProductToCart(match);
    setScanCode("");
    scanRef.current?.focus();
  }

  // Exact deterministic totals — applies selected customer's custom price rules!
  const selectedCustomer = customers.find((c) => c.id === customerId) as ({
    makingDiscountPct?: string | number | null;
    makingOverrideType?: "PER_GRAM" | "FIXED" | "PERCENTAGE" | null;
    makingOverrideVal?: string | number | null;
    wastageOverridePct?: string | number | null;
    rateAdjustmentPerGram?: string | number | null;
    gstOverridePct?: string | number | null;
  }) | undefined;
  const effectiveGstPct =
    selectedCustomer?.gstOverridePct !== null && selectedCustomer?.gstOverridePct !== undefined
      ? Number(selectedCustomer.gstOverridePct)
      : defaultTaxPct;

  let subtotal = D(0);
  let totalGst = D(0);
  const lineCalcs = cart.map((line) => {
    const rateAdj = Number(selectedCustomer?.rateAdjustmentPerGram ?? 0);
    const effectiveRate = Math.max(0, Number(line.ratePerGram) + rateAdj);
    const baseMakingType = selectedCustomer?.makingOverrideType || line.product.makingChargeType;
    const rawMakingVal =
      selectedCustomer?.makingOverrideType && selectedCustomer?.makingOverrideVal !== null && selectedCustomer?.makingOverrideVal !== undefined
        ? Number(selectedCustomer.makingOverrideVal)
        : Number(line.product.makingChargeVal);
    const discPct = Number(selectedCustomer?.makingDiscountPct ?? 0);
    const effectiveMakingVal = rawMakingVal * (1 - Math.min(100, Math.max(0, discPct)) / 100);
    const effectiveWastagePct =
      selectedCustomer?.wastageOverridePct !== null && selectedCustomer?.wastageOverridePct !== undefined
        ? Number(selectedCustomer.wastageOverridePct)
        : Number(line.product.wastagePct);

    const calc = calculateJewelleryPrice({
      netWeightG: line.product.netWeightG,
      ratePerGram: effectiveRate,
      makingChargeType: baseMakingType,
      makingChargeVal: effectiveMakingVal,
      stoneCharges: line.product.stoneCharges,
      wastagePct: effectiveWastagePct,
      gstPct: effectiveGstPct,
    });
    const lineSub = D(calc.taxableAmount).mul(line.qty);
    const lineGst = D(calc.gstAmount).mul(line.qty);
    subtotal = subtotal.plus(lineSub);
    totalGst = totalGst.plus(lineGst);
    return { ...line, calc, effectiveRate, lineSub: lineSub.toFixed(2) };
  });

  const rate24k = ratesMap["24K (999)"] ?? 7850;
  let oldGoldCredit = D(0);
  if (useOldGold) {
    const rawPurity = Number(oldGold.meltedPurityPct);
    const clampedPurity = rawPurity > 0 && rawPurity <= 100 ? rawPurity : 0;
    const effPct = clampedPurity > 0 ? Math.min(100, Math.max(0, clampedPurity - Number(oldGold.deductionPct))) : 0;
    const fine = toFineWeight(oldGold.grossWeightG, effPct);
    oldGoldCredit = fine.mul(rate24k).toDecimalPlaces(2);
  }

  const grandTotal = D(
    Math.max(0, subtotal.minus(D(discount)).plus(totalGst).minus(oldGoldCredit).toNumber())
  ).toDecimalPlaces(2);

  async function completeSale() {
    if (cart.length === 0) return;
    setSubmitting(true);
    setError("");
    try {
      const paid = paidAmount.trim() === "" ? Number(grandTotal.toFixed(2)) : Number(paidAmount);
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_SALE",
          customerId: customerId || null,
          paymentMode,
          discountAmount: Number(discount || 0),
          paidAmount: paid,
          items: cart.map((l) => ({
            productId: l.product.id,
            qty: l.qty,
            ratePerGram: l.ratePerGram,
          })),
          oldGold: useOldGold
            ? {
                itemDescription: oldGold.itemDescription,
                grossWeightG: Number(oldGold.grossWeightG),
                meltedPurityPct: Number(oldGold.meltedPurityPct),
                deductionPct: Number(oldGold.deductionPct),
                ratePerGram24k: rate24k,
              }
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Billing failed — please check your calculation.";
        setError(msg);
        showToast.error(msg);
        return;
      }
      showToast.success(`Invoice ${data.invoice.invoiceNo} created cleanly.`);
      const cust = customers.find((c) => c.id === customerId);
      setLastInvoice({
        id: data.invoice.id,
        invoiceNo: data.invoice.invoiceNo,
        grandTotal: data.invoice.grandTotal,
        balanceDue: data.invoice.balanceDue,
        customerName: cust?.name || "Walk-in Customer",
        customerPhone: cust?.phone || null,
      });
      setCart([]);
      setPaidAmount("");
      setDiscount("0");
      setUseOldGold(false);
      // Refresh available stock
      const refreshed = await fetch("/api/products").then((r) => r.json());
      setProducts((refreshed.products || []).filter((p: ProductItem) => p.stockQty > 0));
    } finally {
      setSubmitting(false);
    }
  }

  const cgstHalf = totalGst.div(2).toDecimalPlaces(2);
  const sgstHalf = totalGst.minus(cgstHalf).toDecimalPlaces(2);
  const effectivePaid = paidAmount.trim() === "" ? grandTotal : D(paidAmount || 0);
  const balanceRemaining = D(Math.max(0, grandTotal.minus(effectivePaid).toNumber())).toDecimalPlaces(2);
  const step1Done = cart.length > 0;
  const step2Done = step1Done && (Boolean(customerId) || useOldGold);
  const step3Done = step1Done && grandTotal.gt(0);

  return (
    <div className="space-y-5 animate-soft-in">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                Fast POS Billing
              </h1>
              <Badge variant="success">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                Live {taxLabel} Ready
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Fast 4-step showroom checkout • Press <kbd className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">F2</kbd> to focus barcode scanner
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="gold">
            {taxLabel === "VAT" ? "UAE FTA • 5% VAT Auto" : "HSN 7113 • CGST/SGST Auto"}
          </Badge>
        </div>
      </div>

      {/* Live 4-Step Visual Progress Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className={`rounded-2xl border p-3.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${step1Done ? "border-emerald-200 bg-emerald-50/70" : "border-indigo-200 bg-indigo-50/70 ring-1 ring-indigo-200/60"}`}>
          <span className={`h-7 w-7 shrink-0 rounded-full font-bold flex items-center justify-center text-xs text-white shadow-xs ${step1Done ? "bg-emerald-600" : "bg-[#4F46E5]"}`}>{step1Done ? "✓" : "1"}</span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">Add Jewellery</p>
            <p className="text-[11px] text-slate-600 truncate">{step1Done ? `${cart.length} item(s) added` : "Scan tag or click below"}</p>
          </div>
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${step2Done ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200/80 bg-white"}`}>
          <span className={`h-7 w-7 shrink-0 rounded-full font-bold flex items-center justify-center text-xs text-white shadow-xs ${step2Done ? "bg-emerald-600" : "bg-slate-400"}`}>{step2Done ? "✓" : "2"}</span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">Customer &amp; Exchange</p>
            <p className="text-[11px] text-slate-600 truncate">{useOldGold ? "Old gold applied" : customerId ? "Customer selected" : "Optional walk-in"}</p>
          </div>
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${step3Done ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200/80 bg-white"}`}>
          <span className={`h-7 w-7 shrink-0 rounded-full font-bold flex items-center justify-center text-xs text-white shadow-xs ${step3Done ? "bg-emerald-600" : "bg-slate-400"}`}>{step3Done ? "✓" : "3"}</span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">Check Bill &amp; {taxLabel}</p>
            <p className="text-[11px] text-slate-600 truncate tabular-nums">{step3Done ? `Total ₹${Number(grandTotal.toFixed(2)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Auto-calculated"}</p>
          </div>
        </div>
        <div className={`rounded-2xl border p-3.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${lastInvoice ? "border-emerald-300 bg-emerald-50" : "border-slate-200/80 bg-white"}`}>
          <span className={`h-7 w-7 shrink-0 rounded-full font-bold flex items-center justify-center text-xs text-white shadow-xs ${lastInvoice ? "bg-emerald-600" : "bg-slate-400"}`}>{lastInvoice ? "✓" : "4"}</span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">Pay &amp; Print PDF</p>
            <p className="text-[11px] text-slate-600 truncate">{lastInvoice ? `Saved ${lastInvoice.invoiceNo}` : "Cash / UPI / Card"}</p>
          </div>
        </div>
      </div>

      {/* Post-Sale Success Card */}
      {lastInvoice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div>
              <p className="font-bold">Bill Created Successfully: {lastInvoice.invoiceNo}</p>
              <p className="text-[11px] text-emerald-800">
                Customer: {lastInvoice.customerName} • Grand Total: ₹{Number(lastInvoice.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" asChild>
              <a href={`/api/sales/${lastInvoice.id}/pdf`} target="_blank" rel="noreferrer">
                <Printer className="h-3.5 w-3.5" /> Print Invoice PDF
              </a>
            </Button>
            {(() => {
              const link = whatsAppLink(
                lastInvoice.customerPhone,
                invoiceWhatsAppMessage({
                  customerName: lastInvoice.customerName,
                  invoiceNo: lastInvoice.invoiceNo,
                  grandTotal: lastInvoice.grandTotal,
                  balanceDue: lastInvoice.balanceDue,
                })
              );
              return link ? (
                <Button size="sm" variant="outline" className="h-8 w-8 p-0 bg-white border-emerald-300" asChild>
                  <a href={link} target="_blank" rel="noreferrer" title="Send invoice on WhatsApp">
                    <WhatsAppIcon className="h-4 w-4" />
                  </a>
                </Button>
              ) : null;
            })()}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: STEP 1 — Scanner + Quick Catalogue */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge className="bg-[#4F46E5] text-white border-transparent">STEP 1</Badge>
                <CardTitle className="text-sm">Scan Tag or Type Jewellery Code</CardTitle>
              </div>
              <span className="text-[11px] font-medium text-slate-400">USB scanner ready</span>
            </CardHeader>
            <CardContent className="pt-1">
              <form onSubmit={handleScanSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Barcode className="absolute left-3 top-2.5 h-4 w-4 text-[#4F46E5]" />
                  <Input
                    ref={scanRef}
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    placeholder="Scan barcode or enter code (e.g. ORN-RNG-0001) + Enter..."
                    className="pl-9 font-mono"
                  />
                </div>
                <Button type="submit">Add</Button>
                <Button type="button" variant="outline" onClick={() => (camOpen ? stopCameraScan() : void startCameraScan())}>
                  {camOpen ? <X className="h-4 w-4" /> : <Camera className="h-4 w-4 text-[#4F46E5]" />}
                  {camOpen ? "Close" : "Camera"}
                </Button>
              </form>
              {camOpen && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-900 p-2 text-center">
                  <video ref={camVideoRef} className="mx-auto max-h-52 rounded-lg" muted playsInline />
                  <p className="mt-1.5 text-[11px] text-slate-200">{camNote}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Or Click an In-Stock Item to Add (Live Rates Applied)</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto">
              {products.map((p) => {
                const liveRate = ratesMap[p.purityLabel] ?? 7200;
                const livePrice = calculateJewelleryPrice({
                  netWeightG: p.netWeightG,
                  ratePerGram: liveRate,
                  makingChargeType: p.makingChargeType,
                  makingChargeVal: p.makingChargeVal,
                  stoneCharges: p.stoneCharges,
                  wastagePct: p.wastagePct,
                  gstPct: defaultTaxPct,
                });
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductToCart(p)}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-[#4F46E5] hover:bg-indigo-50/30 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#4F46E5]">{p.code}</span>
                      <Badge variant="gold">{p.purityLabel}</Badge>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-900 truncate">{p.name}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-slate-500">
                        {Number(p.netWeightG).toFixed(3)}g • Stock: {p.stockQty}
                      </span>
                      <span className="font-bold text-slate-900">
                        ₹{Number(livePrice.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right: STEPS 2, 3, 4 — Customer, Totals & Payment */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2"><Badge variant="secondary">STEP 2</Badge> Customer &amp; Bill ({cart.length} item(s))</span>
                <UserCheck className="h-4 w-4 text-slate-400" />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-600">Select Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto rounded-lg border border-slate-100 px-2.5">
                {lineCalcs.map((line) => (
                  <div key={line.product.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{line.product.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {line.product.code} • {Number(line.product.netWeightG).toFixed(3)}g × ₹{line.effectiveRate.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/g + Making ₹
                        {Number(line.calc.makingCharge).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center rounded-md border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((c) =>
                              c
                                .map((x) => (x.product.id === line.product.id ? { ...x, qty: x.qty - 1 } : x))
                                .filter((x) => x.qty > 0)
                            )
                          }
                          className="px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="px-2 text-[11px] font-bold tabular-nums">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => addProductToCart(line.product)}
                          disabled={line.qty >= line.product.stockQty}
                          className="px-1.5 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title={`Increase quantity (max stock: ${line.product.stockQty})`}
                        >
                          +
                        </button>
                      </div>
                      <span className="font-semibold tabular-nums">₹{Number(line.lineSub).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      <button
                        type="button"
                        onClick={() => setCart((c) => c.filter((x) => x.product.id !== line.product.id))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {cart.length === 0 && (
                  <p className="py-6 text-center text-slate-400">Add a ring, bangle, or earring from Step 1 to start the bill.</p>
                )}
              </div>

              {/* Old Gold Exchange Toggle */}
              <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-2.5 space-y-2">
                <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useOldGold}
                    onChange={(e) => setUseOldGold(e.target.checked)}
                  />
                  <RefreshCw className="h-3.5 w-3.5 text-[#C9A35C]" />
                  Apply Old Gold Exchange (Optional)
                </label>
                {useOldGold && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-3 gap-2">
                      <Input
                        placeholder="Gross g"
                        type="number"
                        step="0.001"
                        value={oldGold.grossWeightG}
                        onChange={(e) => setOldGold({ ...oldGold, grossWeightG: e.target.value })}
                      />
                      <Input
                        placeholder="Purity %"
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="100"
                        value={oldGold.meltedPurityPct}
                        onChange={(e) => setOldGold({ ...oldGold, meltedPurityPct: e.target.value })}
                      />
                      <Input
                        placeholder="Deduct %"
                        type="number"
                        step="0.1"
                        value={oldGold.deductionPct}
                        onChange={(e) => setOldGold({ ...oldGold, deductionPct: e.target.value })}
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      Live 24K Rate: ₹{rate24k}/g → Fine Gold Credit: <b>₹{oldGoldCredit.toFixed(2)}</b>
                    </p>
                  </div>
                )}
              </div>

              {/* STEP 3 — Totals */}
              <div className="space-y-1.5 border-t border-slate-200 pt-2.5 tabular-nums">
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="secondary">STEP 3</Badge>
                  <span className="font-semibold text-slate-700">Check Bill Amount &amp; {taxLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Taxable Subtotal</span>
                  <span>₹{subtotal.toNumber().toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between">
                  {taxLabel === "VAT" ? (
                    <>
                      <span className="text-slate-500">VAT ({effectiveGstPct}%)</span>
                      <span>AED {totalGst.toFixed(2)}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500">CGST ({(effectiveGstPct / 2).toFixed(1)}%) + SGST ({(effectiveGstPct / 2).toFixed(1)}%)</span>
                      <span>₹{cgstHalf.toNumber().toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + ₹{sgstHalf.toNumber().toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </>
                  )}
                </div>
                {useOldGold && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Old Gold Credit</span>
                    <span>- ₹{oldGoldCredit.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Discount (₹)</span>
                  <Input
                    type="number"
                    placeholder="Discount ₹"
                    value={discount === "0" ? "" : discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-28 h-7 text-right text-xs"
                  />
                </div>
                <div className="flex justify-between text-base font-bold text-[#4F46E5] pt-1.5 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>₹{Number(grandTotal.toFixed(2)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* STEP 4 — Collect Payment & Create Bill */}
              <div className="space-y-2 border-t border-slate-200 pt-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">STEP 4</Badge>
                  <span className="font-semibold text-slate-700 flex items-center gap-1"><CreditCard className="h-3.5 w-3.5" /> Collect Payment &amp; Print</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600 font-medium">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value as "UPI" | "CASH" | "CARD" | "BANK_TRANSFER")}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    >
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD">Card</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-slate-600 font-medium">Paid Amount (₹)</label>
                      {grandTotal.gt(0) && (
                        <button
                          type="button"
                          onClick={() => setPaidAmount(grandTotal.toFixed(2))}
                          className="text-[10px] font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                        >
                          Fill Full
                        </button>
                      )}
                    </div>
                    <Input
                      type="number"
                      placeholder={grandTotal.toFixed(2)}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>
                {step1Done && balanceRemaining.gt(0) && (
                  <p className="text-[11px] font-medium text-amber-700">
                    Remaining balance due from customer: ₹{Number(balanceRemaining.toFixed(2)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                )}

                <Button
                  className="w-full"
                  size="lg"
                  disabled={cart.length === 0 || submitting}
                  onClick={completeSale}
                >
                  {submitting ? "Creating Invoice..." : "Create Bill & Save Invoice"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
