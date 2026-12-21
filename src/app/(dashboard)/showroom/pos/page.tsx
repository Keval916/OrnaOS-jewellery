"use client";

import { useEffect, useRef, useState } from "react";
import { ShoppingBag, Barcode, Trash2, Printer, RefreshCw, CheckCircle2, Camera, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { calculateJewelleryPrice, D, toFineWeight } from "@/lib/decimal";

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
  const [lastInvoice, setLastInvoice] = useState<{ id: string; invoiceNo: string } | null>(null);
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
    });
    scanRef.current?.focus();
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

  // Exact deterministic totals
  let subtotal = D(0);
  let totalGst = D(0);
  const lineCalcs = cart.map((line) => {
    const calc = calculateJewelleryPrice({
      netWeightG: line.product.netWeightG,
      ratePerGram: line.ratePerGram,
      makingChargeType: line.product.makingChargeType,
      makingChargeVal: line.product.makingChargeVal,
      stoneCharges: line.product.stoneCharges,
      wastagePct: line.product.wastagePct,
      gstPct: 3,
    });
    const lineSub = D(calc.taxableAmount).mul(line.qty);
    const lineGst = D(calc.gstAmount).mul(line.qty);
    subtotal = subtotal.plus(lineSub);
    totalGst = totalGst.plus(lineGst);
    return { ...line, calc, lineSub: lineSub.toFixed(2) };
  });

  const rate24k = ratesMap["24K (999)"] ?? 7850;
  let oldGoldCredit = D(0);
  if (useOldGold) {
    const effPct = Math.max(0, Number(oldGold.meltedPurityPct) - Number(oldGold.deductionPct));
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
        setError(data.error || "Billing failed");
        return;
      }
      setLastInvoice({ id: data.invoice.id, invoiceNo: data.invoice.invoiceNo });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#4F46E5]" />
            Fast POS Billing
          </h1>
          <p className="text-xs text-slate-500">
            Scan barcode or type SKU • Shortcut: <kbd className="rounded bg-slate-200 px-1">F2</kbd> focus scanner
          </p>
        </div>
        {lastInvoice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>Saved {lastInvoice.invoiceNo}</span>
            <Button size="sm" variant="outline" asChild>
              <a href={`/api/sales/${lastInvoice.id}/pdf`} target="_blank" rel="noreferrer">
                <Printer className="h-3.5 w-3.5" /> Print Invoice PDF
              </a>
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Scanner + Quick Catalogue */}
        <div className="lg:col-span-7 space-y-4">
          <Card>
            <CardContent className="p-4">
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
                  {camOpen ? "Close" : "Camera Scan"}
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
            <CardHeader>
              <CardTitle>In-Stock Quick Select (Live Gold/Silver Rates Applied)</CardTitle>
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
                  gstPct: 3,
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
                        ₹{Number(livePrice.totalAmount).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right: Bill Summary & Payment */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Current Bill ({cart.length} item(s))</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-600">Customer</label>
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

              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {lineCalcs.map((line) => (
                  <div key={line.product.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{line.product.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {line.product.code} • {Number(line.product.netWeightG).toFixed(3)}g × ₹{line.ratePerGram}/g + Making ₹
                        {line.calc.makingCharge}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold tabular-nums">₹{Number(line.lineSub).toLocaleString("en-IN")}</span>
                      <button
                        type="button"
                        onClick={() => setCart((c) => c.filter((x) => x.product.id !== line.product.id))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {cart.length === 0 && (
                  <p className="py-6 text-center text-slate-400">Scan or click an item to start billing.</p>
                )}
              </div>

              {/* Old Gold Exchange Toggle */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useOldGold}
                    onChange={(e) => setUseOldGold(e.target.checked)}
                  />
                  <RefreshCw className="h-3.5 w-3.5 text-[#C9A35C]" />
                  Apply Old Gold Exchange Deduction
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
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Live 24K Rate: ₹{rate24k}/g → Fine Gold Credit: <b>₹{oldGoldCredit.toFixed(2)}</b>
                    </p>
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="space-y-1.5 border-t border-slate-200 pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Taxable Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">GST (3%)</span>
                  <span>₹{totalGst.toFixed(2)}</span>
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
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-28 h-7 text-right text-xs"
                  />
                </div>
                <div className="flex justify-between text-base font-bold text-[#4F46E5] pt-1 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>₹{Number(grandTotal.toFixed(2)).toLocaleString("en-IN")}</span>
                </div>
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
                  <label className="text-slate-600 font-medium">Paid Amount (₹)</label>
                  <Input
                    type="number"
                    placeholder={grandTotal.toFixed(2)}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              <Button
                className="w-full"
                size="lg"
                disabled={cart.length === 0 || submitting}
                onClick={completeSale}
              >
                {submitting ? "Generating Invoice..." : "Complete Sale & Post Ledgers"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
