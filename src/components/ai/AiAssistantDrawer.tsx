"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Send, X, Loader2, ExternalLink, Database, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolUsed?: string;
  links?: Array<{ label: string; href: string }>;
  pendingConfirmation?: { id: string; title: string; summary: string; handled?: "CONFIRMED" | "REJECTED" } | null;
}

const QUICK_PROMPTS = [
  "Check free karigar and assign 10 rings",
  "Audit strong gold loss alerts",
  "Fetch live Ahmedabad gold rates",
  "Calculate price for 8g 22K bangle",
  "Add new karigar Sureshbhai Soni phone 9825012345 specialty Bangles",
  "Edit karigar Sureshbhai Soni phone 9876543210 specialty Necklace",
  "Delete karigar Sureshbhai Soni",
  "Show today's sales",
  "How much gold is outstanding with Rameshbhai?",
  "Find rings under ₹20,000",
];

export function AiAssistantDrawer({
  open,
  onClose,
  aiEnabled = true,
}: {
  open: boolean;
  onClose: () => void;
  aiEnabled?: boolean;
}) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Namaste! I am OrnaAI (trained for OrnaOS in English / ગુજરાતી / हिन्दी). Ask me to add a karigar, assign work to free karigars, audit strong gold loss alerts, fetch Ahmedabad live rates, auto-calculate jewellery prices, or query any showroom/workshop record.",
    },
  ]);

  if (!open) return null;

  async function ask(query: string) {
    const q = query.trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply || data.error || "Unable to respond.",
          toolUsed: data.toolUsed,
          links: data.links,
          pendingConfirmation: data.pendingConfirmation ?? null,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmation(msgIndex: number, confirmationId: string, decision: "CONFIRMED" | "REJECTED") {
    const res = await fetch("/api/ai/control-center", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "HANDLE_CONFIRMATION", confirmationId, decision }),
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === msgIndex && m.pendingConfirmation
            ? { ...m, pendingConfirmation: { ...m.pendingConfirmation, handled: decision } }
            : m
        )
      );
      router.refresh();
    }
  }

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l border-slate-200 bg-white shadow-2xl flex flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-[#F5E1B8]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">OrnaAI Autonomous Agent</p>
            <p className="text-[11px] text-slate-500">ornaos-ai • EN / GU / HI • Verified Actions</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {!aiEnabled ? (
        <div className="p-6 text-center space-y-2">
          <Badge variant="warning">AI Assistant Disabled</Badge>
          <p className="text-xs text-slate-600">
            The company owner has disabled AI features in Settings / AI Control Center. Core business operations continue normally.
          </p>
        </div>
      ) : (
        <>
          <div className="border-b border-slate-100 p-2.5 flex gap-1.5 overflow-x-auto bg-white">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => ask(p)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#4F46E5] text-white"
                      : "bg-slate-100 text-slate-800 border border-slate-200/70"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.pendingConfirmation && (
                    <div className="mt-2.5 rounded-lg border border-indigo-200 bg-white p-2.5 space-y-2">
                      <p className="font-semibold text-slate-900">{m.pendingConfirmation.title}</p>
                      <p className="text-[11px] text-slate-600">{m.pendingConfirmation.summary}</p>
                      {m.pendingConfirmation.handled ? (
                        <Badge variant={m.pendingConfirmation.handled === "CONFIRMED" ? "success" : "secondary"}>
                          {m.pendingConfirmation.handled === "CONFIRMED" ? "Confirmed & Executed" : "Rejected"}
                        </Badge>
                      ) : (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleConfirmation(idx, m.pendingConfirmation!.id, "REJECTED")}
                          >
                            <XCircle className="h-3.5 w-3.5 text-red-500" /> Reject
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleConfirmation(idx, m.pendingConfirmation!.id, "CONFIRMED")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Confirm &amp; Execute
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {m.toolUsed && (
                    <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                      <Database className="h-3 w-3 text-[#4F46E5]" />
                      Verified DB Tool: <code>{m.toolUsed}</code>
                    </div>
                  )}
                  {m.links && m.links.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.links.map((l) => (
                        <Link
                          key={l.href}
                          href={l.href}
                          onClick={onClose}
                          className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-[#4F46E5] border border-indigo-200 hover:bg-indigo-50"
                        >
                          {l.label}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" />
                Executing verified OrnaAI action...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="border-t border-slate-200 p-3 flex items-center gap-2 bg-white"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask or command in English, ગુજરાતી or हिन्दी..."
              className="text-xs"
            />
            <Button type="submit" size="icon" disabled={loading || !input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
