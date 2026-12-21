"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2, Sparkles, AlertTriangle, CheckCircle2, Send } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface VoiceCommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  placeholder: string;
  submitLabel?: string;
  examples?: string[];
  autoSubmitOnStop?: boolean;
  preferredTool?: "create_karigar";
  onResult?: (reply: string, data: unknown) => void | Promise<void>;
}

export function VoiceCommandDialog({
  open,
  onOpenChange,
  title,
  description,
  placeholder,
  submitLabel = "Run AI Command",
  examples = [],
  autoSubmitOnStop = false,
  preferredTool,
  onResult,
}: VoiceCommandDialogProps) {
  const [lang, setLang] = useState<"gu-IN" | "hi-IN" | "en-IN">("gu-IN");
  const [autoSubmit, setAutoSubmit] = useState(true);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    try {
      const savedLang = window.localStorage.getItem("ornaos_voice_lang");
      if (savedLang === "gu-IN" || savedLang === "hi-IN" || savedLang === "en-IN") setLang(savedLang);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [replyOk, setReplyOk] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [toolUsed, setToolUsed] = useState("");

  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    if (!open) {
      recRef.current?.stop();
      recRef.current = null;
      setListening(false);
    }
  }, [open]);

  async function runCommand(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setReply("");
    setErrorMsg("");
    setToolUsed("");
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          ...(preferredTool ? { preferredTool } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || `Request failed (HTTP ${res.status}).`);
        return;
      }
      const replyText = data.reply || "Processed successfully.";
      const isFailure = data.data === null || /please specify|already exists|not found|disabled/i.test(replyText);
      setReply(replyText);
      setReplyOk(!isFailure);
      setToolUsed(data.toolUsed || "");
      if (!isFailure) {
        await onResult?.(replyText, data.data);
        setCommand("");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error.");
    } finally {
      setBusy(false);
    }
  }

  function startMic() {
    setErrorMsg("");
    setReply("");
    const SpeechRecCtor =
      typeof window !== "undefined"
        ? ((window as unknown as {
            SpeechRecognition?: new () => BrowserSpeechRecognition;
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }).SpeechRecognition ||
            (window as unknown as {
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }).webkitSpeechRecognition)
        : undefined;

    if (!SpeechRecCtor) {
      setErrorMsg("Live browser microphone recognition is not supported here. Please use Chrome/Edge or type your command below.");
      return;
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      transcriptRef.current = "";

      rec.onresult = (ev) => {
        let combined = "";
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i][0].transcript + " ";
        }
        const text = combined.trim();
        transcriptRef.current = text;
        setCommand(text);
      };

      rec.onerror = (ev) => {
        setErrorMsg(`Microphone notice (${ev.error}). Check browser mic permission or type below.`);
        setListening(false);
      };

      rec.onend = () => {
        setListening(false);
        if ((autoSubmitOnStop || autoSubmit) && transcriptRef.current.trim()) {
          void runCommand(transcriptRef.current.trim());
        }
      };

      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setErrorMsg("Could not start microphone. Allow microphone access or type your command below.");
    }
  }

  function stopMic() {
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mic className="h-4 w-4 text-[#4F46E5]" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          {/* Mic Controls Row */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <select
              value={lang}
              onChange={(e) => {
                const next = e.target.value as "gu-IN" | "hi-IN" | "en-IN";
                setLang(next);
                try {
                  window.localStorage.setItem("ornaos_voice_lang", next);
                } catch {
                  // ignore storage errors
                }
              }}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
              disabled={listening}
            >
              <option value="gu-IN">Gujarati → English</option>
              <option value="hi-IN">Hindi → English</option>
              <option value="en-IN">English (India)</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSubmit}
                onChange={(e) => setAutoSubmit(e.target.checked)}
              />
              Auto-save after speaking
            </label>

            {!listening ? (
              <Button type="button" size="sm" onClick={startMic} disabled={busy}>
                <Mic className="h-3.5 w-3.5" /> Start Mic
              </Button>
            ) : (
              <Button type="button" size="sm" variant="destructive" onClick={stopMic}>
                <Square className="h-3.5 w-3.5" /> Stop Listening
              </Button>
            )}

            {listening && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-red-600 ml-auto">
                <span className="h-2 w-2 rounded-full bg-red-600 animate-ping" />
                Listening...
              </span>
            )}
          </div>

          {/* Quick Example Chips */}
          {examples.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setCommand(ex)}
                  className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5] cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          )}

          {/* Transcript / Command Editor */}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void runCommand(command);
            }}
          >
            <Textarea
              rows={3}
              placeholder={placeholder}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
            />

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {reply && (
              <div
                className={`rounded-lg border p-2.5 space-y-1 ${
                  replyOk
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                    : "border-amber-200 bg-amber-50/80 text-amber-900"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {replyOk ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  )}
                  <span>{reply}</span>
                </div>
                {toolUsed && (
                  <div className={`flex items-center gap-1 text-[10px] ${replyOk ? "text-emerald-700" : "text-amber-700"}`}>
                    <Sparkles className="h-3 w-3" />
                    <span>Tool:</span>
                    <Badge variant="secondary" className="text-[10px] py-0">{toolUsed}</Badge>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button type="submit" disabled={busy || !command.trim()}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {busy ? "Processing..." : submitLabel}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
