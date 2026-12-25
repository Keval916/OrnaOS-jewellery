"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Gem, MessageCircle, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Product = { id: string; code: string; name: string; category: string; purityLabel: string; availableQty: number; estimatedUnitPriceInr: string | null };
type PublicData = { company: { name: string; city: string | null; phone: string | null }; products: Product[]; slots: string[]; priceNote: string };

export default function PublicVisitBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState("");
  const [data, setData] = useState<PublicData | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(false);

  useEffect(() => { void params.then((value) => setToken(value.token)); }, [params]);
  useEffect(() => {
    if (!token) return;
    fetch(`/api/customer-experience/public?token=${encodeURIComponent(token)}`).then(async (res) => {
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Booking link is unavailable");
      setData(json);
      if (json.slots?.[0]) setStartsAt(json.slots[0]);
    }).catch((error: Error) => setMessage(error.message));
  }, [token]);

  const estimate = useMemo(() => data?.products.filter((p) => selected.includes(p.id)).reduce((sum, p) => sum + Number(p.estimatedUnitPriceInr ?? 0), 0) ?? 0, [data, selected]);
  async function submit() {
    setBusy(true); setMessage("");
    const res = await fetch("/api/customer-experience/public", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, customerName: name, customerPhone: phone, startsAt, productIds: selected }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) setMessage(json.error || "Could not book your visit.");
    else { setBooked(true); setMessage(`Visit reserved for ${new Date(json.visit.startsAt).toLocaleString()}. The selected pieces and estimate are held for 24 hours.`); }
    setBusy(false);
  }

  if (message && !data && !booked) return <main className="mx-auto mt-16 max-w-xl rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">{message}</main>;
  if (!data) return <main className="mx-auto mt-16 max-w-xl rounded-xl border bg-white p-6 text-sm text-slate-500">Loading showroom catalogue…</main>;

  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
    <header className="rounded-2xl border bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3"><div className="rounded-xl bg-indigo-600 p-3 text-white"><Gem className="h-5 w-5" /></div><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Showroom visit</p><h1 className="text-2xl font-bold">{data.company.name}</h1><p className="text-sm text-slate-500">{data.company.city || ""} · Pick pieces and reserve a visit time.</p></div></div>
    </header>
    {booked ? <Card><CardContent className="space-y-4 pt-6"><p className="text-sm text-emerald-700">{message}</p>{data.company.phone && <a className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white" href={`https://wa.me/${data.company.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`I booked a showroom visit at ${data.company.name}.` )}`}><MessageCircle className="h-4 w-4" />Message showroom on WhatsApp</a>}</CardContent></Card> : <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><ShoppingBag className="h-4 w-4" />Select pieces to prepare</CardTitle></CardHeader><CardContent className="space-y-3">{data.products.length ? data.products.map((product) => <label key={product.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 hover:border-indigo-300"><span className="flex items-center gap-3"><input type="checkbox" checked={selected.includes(product.id)} onChange={(event) => setSelected((old) => event.target.checked ? [...old, product.id] : old.filter((id) => id !== product.id))} /><span><span className="block text-sm font-semibold">{product.name}</span><span className="text-xs text-slate-500">{product.code} · {product.category} · {product.purityLabel}</span></span></span><span className="text-right text-sm">{product.estimatedUnitPriceInr ? `₹${Number(product.estimatedUnitPriceInr).toLocaleString("en-IN")}` : "Rate unavailable"}</span></label>) : <p className="text-sm text-slate-500">No pieces are currently available to reserve.</p>}<p className="text-xs text-slate-500">{data.priceNote}</p></CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />Reserve a slot</CardTitle></CardHeader><CardContent className="space-y-3"><input className="h-10 w-full rounded-lg border px-3 text-sm" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} /><input className="h-10 w-full rounded-lg border px-3 text-sm" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} /><select className="h-10 w-full rounded-lg border px-3 text-sm" value={startsAt} onChange={(e) => setStartsAt(e.target.value)}>{data.slots.map((slot) => <option key={slot} value={slot}>{new Date(slot).toLocaleString()}</option>)}</select><div className="rounded-lg bg-slate-50 p-3 text-sm"><span className="text-slate-600">Locked estimate: </span><strong>₹{estimate.toLocaleString("en-IN")}</strong></div>{message && <p className="text-xs text-red-600">{message}</p>}<Button className="w-full" disabled={busy || !name.trim() || phone.trim().length < 8 || !startsAt || !data.slots.length} onClick={() => void submit()}>{busy ? "Booking…" : "Book showroom visit"}</Button></CardContent></Card>
    </div>}
  </main>;
}
