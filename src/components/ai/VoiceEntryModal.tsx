"use client";

import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Volume2,
  VolumeX,
  RotateCcw,
  Send,
  XCircle,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface VoiceParsedResult {
  transactionType: string;
  karigarName: string | null;
  weightGrams: number | null;
  accountCreditGrams?: number | null;
  totalGoldGrams?: number | null;
  purityLabel: string | null;
  productCategory: string | null;
  productName: string | null;
  quantity: number | null;
  languageDetected: string;
  transcript: string;
  confidence: number;
  notes: string;
  agentReply?: string;
  engineUsed?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  language: string;
  engine?: string;
  failed?: boolean;
  retryPrompt?: string;
}

interface VoiceEntryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed?: (parsed: VoiceParsedResult) => void;
  onApplyToForm?: (parsed: VoiceParsedResult) => void;
  title?: string;
}

type SpeechMode = "gu-IN" | "hi-IN" | "en-IN" | "gemini-wav";

const GEMINI_VOICES = [
  { id: "gu-in-techagent-1", label: "Gujarati Female (Vadodara — Tech Advisor 1)" },
  { id: "gu-in-concierge-1", label: "Gujarati Male (Gujarat — Concierge 1)" },
];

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

function browserFallbackSpeak(text: string, language: string, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const targetLang = language === "Gujarati" ? "gu-IN" : language === "Hindi" ? "hi-IN" : "en-IN";
    utter.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2))) ||
      voices.find((v) => v.lang.toLowerCase().includes("in"));
    if (match) utter.voice = match;
    utter.rate = 0.98;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

async function blobTo16kWav(blob: Blob): Promise<Blob> {
  const arrayBuf = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const targetSampleRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offline = new OfflineAudioContext(1, targetLength, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);

    const wavBuffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(wavBuffer);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetSampleRate, true);
    view.setUint32(28, targetSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    return new Blob([wavBuffer], { type: "audio/wav" });
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function VoiceEntryModal({
  open,
  onOpenChange,
  onConfirmed,
  onApplyToForm,
  title = "AI Voice Agent (Gujarati / Hindi / English)",
}: VoiceEntryModalProps) {
  const [speechMode, setSpeechMode] = useState<SpeechMode>("gu-IN");
  const [voiceName, setVoiceName] = useState("gu-in-techagent-1");
  const [activeVoiceStatus, setActiveVoiceStatus] = useState("");
  const [ttsEnabled, setTtsEnabled] = useState(true);

  useEffect(() => {
    try {
      const savedVoice = window.localStorage.getItem("ornaos_gemini_voice");
      if (savedVoice && GEMINI_VOICES.some((v) => v.id === savedVoice)) {
        setVoiceName(savedVoice);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const [speaking, setSpeaking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [lastSentPrompt, setLastSentPrompt] = useState("");
  const [parsing, setParsing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [parsed, setParsed] = useState<VoiceParsedResult | null>(null);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveTranscriptRef = useRef<string>("");
  const chunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const audioCacheRef = useRef<Map<string, Blob>>(new Map());
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const parsedRef = useRef<VoiceParsedResult | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);

  useEffect(() => {
    parsedRef.current = parsed;
  }, [parsed]);

  useEffect(() => {
    messagesRef.current = messages;
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function stopSpeaking() {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  useEffect(() => {
    if (!open) stopSpeaking();
  }, [open]);

  function appendChat(msg: Omit<ChatMessage, "id">) {
    setMessages((prev) => [...prev, { ...msg, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }]);
  }

  async function speakAgentReply(text: string, language: string, forceSpeak = false, overrideVoice?: string) {
    if ((!ttsEnabled && !forceSpeak) || !text?.trim()) return;
    stopSpeaking();
    setSpeaking(true);
    const chosenVoice = overrideVoice || voiceName;
    const langCode: "gu-IN" | "hi-IN" | "en-IN" =
      speechMode === "hi-IN"
        ? "hi-IN"
        : speechMode === "en-IN"
          ? "en-IN"
          : language === "Hindi"
            ? "hi-IN"
            : language === "English"
              ? "en-IN"
              : "gu-IN";
    const cacheKey = `${langCode}::${chosenVoice}::${text}`;

    // Instant 0 ms replay from in-memory cache
    const cachedBlob = audioCacheRef.current.get(cacheKey);
    if (cachedBlob) {
      setActiveVoiceStatus(`Playing ${chosenVoice} (instant cache)`);
      const url = URL.createObjectURL(cachedBlob);
      activeAudioUrlRef.current = url;
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      audio.onended = () => {
        setSpeaking(false);
        if (activeAudioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          activeAudioUrlRef.current = null;
        }
      };
      await audio.play().catch(() => setSpeaking(false));
      return;
    }

    try {
      const res = await fetch("/api/ai/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voiceName: chosenVoice, language: langCode }),
      });

      const ct = res.headers.get("content-type") || "";
      if (res.ok && ct.includes("audio/")) {
        const usedVoice = res.headers.get("X-TTS-Voice") || chosenVoice;
        const usedModel = res.headers.get("X-TTS-Model") || "gemini";
        setActiveVoiceStatus(`Playing ${usedVoice} (${usedModel})`);
        const blob = await res.blob();
        if (audioCacheRef.current.size > 40) audioCacheRef.current.clear();
        audioCacheRef.current.set(cacheKey, blob);
        const url = URL.createObjectURL(blob);
        activeAudioUrlRef.current = url;
        const audio = new Audio(url);
        activeAudioRef.current = audio;
        audio.onended = () => {
          setSpeaking(false);
          if (activeAudioUrlRef.current === url) {
            URL.revokeObjectURL(url);
            activeAudioUrlRef.current = null;
          }
        };
        audio.onerror = () => {
          browserFallbackSpeak(text, language, () => setSpeaking(false));
        };
        await audio.play().catch(() => {
          setSpeaking(false);
          setMessage("Voice reply ready — click the speaker icon next to the message to play.");
        });
        return;
      }

      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
        const msg = j.reason || j.error || `HTTP ${res.status}`;
        setActiveVoiceStatus(`Browser Fallback (${msg})`);
        setErrorMsg(`Gemini voice unavailable (${msg}) — using browser fallback voice.`);
      } else if (ct.includes("application/json")) {
        const j = (await res.json().catch(() => ({}))) as { reason?: string };
        if (j.reason) {
          setActiveVoiceStatus(`Browser Fallback (${j.reason})`);
          setErrorMsg(`Google AI Studio voice unavailable (${j.reason}) — using browser fallback voice.`);
        }
      }
    } catch {
      // Fall back to browser speechSynthesis
    }

    browserFallbackSpeak(text, language, () => setSpeaking(false));
  }

  async function executeConfirm(entry: VoiceParsedResult) {
    const toKarigar = Number(entry.weightGrams || 0);
    const toAccount = Number(entry.accountCreditGrams || 0);
    if (!onApplyToForm && toKarigar <= 0 && toAccount <= 0) {
      setErrorMsg("Please enter a valid gold weight (> 0g) before confirming.");
      return;
    }

    if (onApplyToForm) {
      onApplyToForm(entry);
      onOpenChange(false);
      setParsed(null);
      setTranscript("");
      setMessage("");
      setErrorMsg("");
      return;
    }

    setPosting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/ai/voice/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Confirmation failed.");
        return;
      }

      const doneMsg =
        entry.languageDetected === "Gujarati"
          ? data.isSplit
            ? `જી, કન્ફર્મ થઈ ગયું! ${data.karigarName || "કારીગર"} ને ${data.issuedToKarigarG}g સોનું (${data.jobCardNo}) અને આપણા એકાઉન્ટમાં ${data.creditedToAccountG}g જમા (${data.accountRef}) થઈ ગયું છે.`
            : data.isCreditOnly
            ? `જી, આપણા એકાઉન્ટમાં ${data.creditedToAccountG}g સોનું જમા (${data.accountRef}) થઈ ગયું છે.`
            : `જી, ${data.karigarName || entry.karigarName || "કારીગર"} ને ${entry.weightGrams}g સોનું અને જોબ કાર્ડ ${data.jobCardNo || ""} અસાઇન થઈ ગયું છે.`
          : entry.languageDetected === "Hindi"
          ? data.isSplit
            ? `जी, हो गया! ${data.karigarName} को ${data.issuedToKarigarG}g सोना (${data.jobCardNo}) और हमारे खाते में ${data.creditedToAccountG}g जमा (${data.accountRef}) कर दिया गया है।`
            : data.message
          : data.message || "Transaction recorded successfully.";

      setMessage(doneMsg);
      setParsed(null);
      appendChat({ role: "assistant", text: doneMsg, language: entry.languageDetected, engine: "posted" });
      await speakAgentReply(doneMsg, entry.languageDetected);
      onConfirmed?.(entry);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error while posting entry.");
    } finally {
      setPosting(false);
    }
  }

  async function handleVoiceAgentResponse(data: {
    transcript?: string;
    intent?: string;
    languageDetected?: string;
    reply?: string;
    parsed?: VoiceParsedResult | null;
    engineUsed?: string;
  }) {
    const lang = data.languageDetected || data.parsed?.languageDetected || "Gujarati";

    if (data.intent === "CONFIRM_YES" && parsedRef.current) {
      appendChat({ role: "assistant", text: data.reply || "Confirmed, posting now...", language: lang, engine: data.engineUsed });
      await executeConfirm(parsedRef.current);
      return;
    }

    if (data.intent === "CONFIRM_NO") {
      setParsed(null);
      const cancelMsg = data.reply || "Cancelled.";
      appendChat({ role: "assistant", text: cancelMsg, language: lang, engine: data.engineUsed });
      void speakAgentReply(cancelMsg, lang);
      return;
    }

    if (data.parsed) {
      setParsed(data.parsed);
    }

    const replyText = data.reply || data.parsed?.agentReply;
    if (replyText) {
      appendChat({ role: "assistant", text: replyText, language: lang, engine: data.engineUsed });
      void speakAgentReply(replyText, lang);
    } else {
      appendChat({
        role: "assistant",
        text: "Voice agent did not receive a reply. Click 'Ask Again' to retry.",
        language: lang,
        failed: true,
        retryPrompt: data.transcript || lastSentPrompt,
      });
    }
  }

  async function sendVoiceTurn(textToSend: string, isRetry = false) {
    const clean = textToSend.trim();
    if (!clean) {
      setErrorMsg("Please speak or type a message first.");
      return;
    }
    setParsing(true);
    setMessage("");
    setErrorMsg("");
    setLastSentPrompt(clean);
    if (!isRetry) {
      appendChat({ role: "user", text: clean, language: speechMode === "gu-IN" ? "Gujarati" : speechMode === "hi-IN" ? "Hindi" : "English" });
      setTranscript("");
    }

    try {
      const historyPayload = messagesRef.current.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      const res = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: clean,
          history: historyPayload,
          hasPendingConfirmation: Boolean(parsedRef.current),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = data.error || `Request failed (HTTP ${res.status}).`;
        setErrorMsg(err);
        appendChat({
          role: "assistant",
          text: `${err} — Click Ask Again to retry.`,
          language: "English",
          failed: true,
          retryPrompt: clean,
        });
        return;
      }
      await handleVoiceAgentResponse(data);
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Network error.";
      setErrorMsg(errText);
      appendChat({
        role: "assistant",
        text: `No reply received (${errText}). Click Ask Again to retry.`,
        language: "English",
        failed: true,
        retryPrompt: clean,
      });
    } finally {
      setParsing(false);
    }
  }

  async function startRecording() {
    setMessage("");
    setErrorMsg("");
    stopSpeaking();

    const SpeechRecCtor =
      typeof window !== "undefined"
        ? ((window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition; webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
            .SpeechRecognition ||
            (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition)
        : undefined;

    if (speechMode !== "gemini-wav" && SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = speechMode;
        rec.continuous = true;
        rec.interimResults = true;
        liveTranscriptRef.current = "";
        setTranscript("");

        rec.onresult = (ev) => {
          let combined = "";
          for (let i = 0; i < ev.results.length; i++) {
            combined += ev.results[i][0].transcript + " ";
          }
          const clean = combined.trim();
          liveTranscriptRef.current = clean;
          setTranscript(clean);
        };

        rec.onerror = (ev) => {
          setErrorMsg(`Mic notice (${ev.error}). Switch to "HD Mic (Gemini + Whisper)" or type below.`);
          setRecording(false);
        };

        rec.onend = () => {
          setRecording(false);
          if (liveTranscriptRef.current.trim()) {
            void sendVoiceTurn(liveTranscriptRef.current.trim());
          }
        };

        speechRecRef.current = rec;
        rec.start();
        setRecording(true);
        return;
      } catch {
        // Fall through to WAV
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const rawBlob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        setParsing(true);
        try {
          const wavBlob = await blobTo16kWav(rawBlob);
          const form = new FormData();
          form.append("audio", wavBlob, "voice.wav");
          form.append("lang", speechMode === "gu-IN" ? "Gujarati" : speechMode === "hi-IN" ? "Hindi" : "Gujarati, Hindi, or English");
          form.append("history", JSON.stringify(messagesRef.current.slice(-6).map((m) => ({ role: m.role, text: m.text }))));
          form.append("hasPendingConfirmation", parsedRef.current ? "true" : "false");

          const res = await fetch("/api/ai/voice", { method: "POST", body: form });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setErrorMsg(data.error || `Audio failed (HTTP ${res.status}).`);
            return;
          }
          if (data.transcript) {
            setLastSentPrompt(data.transcript);
            appendChat({ role: "user", text: data.transcript, language: data.languageDetected || "Gujarati" });
          }
          if (data.warning) {
            setErrorMsg(data.warning);
            return;
          }
          await handleVoiceAgentResponse(data);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : "Could not process recorded audio.");
        } finally {
          setParsing(false);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setErrorMsg("Microphone permission denied or unavailable. Type or paste Gujarati / Hindi / English text below.");
    }
  }

  function stopRecording() {
    if (speechRecRef.current) {
      speechRecRef.current.stop();
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }

  const isSplitEntry = parsed && (parsed.transactionType === "SPLIT_GOLD_ENTRY" || ((parsed.weightGrams || 0) > 0 && (parsed.accountCreditGrams || 0) > 0));
  const isCreditOnly = parsed && parsed.transactionType === "COMPANY_GOLD_CREDIT" && (parsed.weightGrams || 0) <= 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-[#4F46E5]" />
              {title}
            </span>
            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setParsed(null);
                    setMessage("");
                    setErrorMsg("");
                  }}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:border-slate-400 cursor-pointer"
                >
                  New Chat
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (ttsEnabled) stopSpeaking();
                  setTtsEnabled((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#4F46E5] cursor-pointer"
              >
                {ttsEnabled ? (
                  <Volume2 className={`h-3.5 w-3.5 text-[#4F46E5] ${speaking ? "animate-pulse" : ""}`} />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                )}
                {speaking ? "Speaking..." : ttsEnabled ? "Voice On" : "Muted"}
              </button>
            </div>
          </DialogTitle>
          <DialogDescription>
            Ask live karigar status, issue gold, or split gold (e.g. 7g → 3g to Rameshbhai + 4g credit to our account). Confirm by clicking OR saying &quot;Yes / હા&quot;.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Controls Row */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={speechMode}
              onChange={(e) => {
                const nextMode = e.target.value as SpeechMode;
                setSpeechMode(nextMode);
                const isMale = voiceName === "gu-in-concierge-1";
                const sample =
                  nextMode === "hi-IN"
                    ? isMale
                      ? "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी पुरुष आवाज़ चालू है।"
                      : "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी महिला आवाज़ चालू है।"
                    : nextMode === "en-IN"
                      ? isMale
                        ? "Hello! I am OrnaOS Voice Assistant. English male voice is now active."
                        : "Hello! I am OrnaOS Voice Assistant. English female voice is now active."
                      : isMale
                        ? "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી પુરુષ અવાજ ચાલુ છે."
                        : "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી સ્ત્રી અવાજ ચાલુ છે.";
                const langName = nextMode === "hi-IN" ? "Hindi" : nextMode === "en-IN" ? "English" : "Gujarati";
                void speakAgentReply(sample, langName, true, voiceName);
              }}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800"
            >
              <option value="gu-IN">Gujarati Mic (ગુજરાતી)</option>
              <option value="hi-IN">Hindi Mic (हिन्दी)</option>
              <option value="en-IN">English Mic (India)</option>
              <option value="gemini-wav">HD Mic (Gemini + Whisper)</option>
            </select>

            <div
              className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
              role="group"
              aria-label="Voice gender"
            >
              {GEMINI_VOICES.map((v) => {
                const active = voiceName === v.id;
                const isMale = v.id === "gu-in-concierge-1";
                const langPrefix = speechMode === "hi-IN" ? "Hindi" : speechMode === "en-IN" ? "English" : "Gujarati";
                const langName = langPrefix;
                const previewText =
                  speechMode === "hi-IN"
                    ? isMale
                      ? "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी पुरुष आवाज़ चालू है।"
                      : "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी महिला आवाज़ चालू है।"
                    : speechMode === "en-IN"
                      ? isMale
                        ? "Hello! I am OrnaOS Voice Assistant. English male voice is now active."
                        : "Hello! I am OrnaOS Voice Assistant. English female voice is now active."
                      : isMale
                        ? "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી પુરુષ અવાજ ચાલુ છે."
                        : "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી સ્ત્રી અવાજ ચાલુ છે.";
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setVoiceName(v.id);
                      try {
                        window.localStorage.setItem("ornaos_gemini_voice", v.id);
                      } catch {
                        // ignore storage errors
                      }
                      void speakAgentReply(previewText, langName, true, v.id);
                    }}
                    className={`h-full rounded-md px-2.5 font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-[#4F46E5] text-white shadow-2xs"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {langPrefix} {isMale ? "Male" : "Female"}
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => {
                const isMale = voiceName === "gu-in-concierge-1";
                const langName = speechMode === "hi-IN" ? "Hindi" : speechMode === "en-IN" ? "English" : "Gujarati";
                const sample =
                  speechMode === "hi-IN"
                    ? isMale
                      ? "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी पुरुष आवाज़ चालू है।"
                      : "नमस्ते! मैं ओर्नाओएस वॉयस असिस्टेंट हूँ। अब हिंदी महिला आवाज़ चालू है।"
                    : speechMode === "en-IN"
                      ? isMale
                        ? "Hello! I am OrnaOS Voice Assistant. English male voice is now active."
                        : "Hello! I am OrnaOS Voice Assistant. English female voice is now active."
                      : isMale
                        ? "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી પુરુષ અવાજ ચાલુ છે."
                        : "નમસ્તે! હું ઓર્નાઓએસ વોઇસ આસિસ્ટન્ટ છું. હવે ગુજરાતી સ્ત્રી અવાજ ચાલુ છે.";
                void speakAgentReply(sample, langName, true, voiceName);
              }}
              title="Preview selected voice"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#4F46E5]" /> Test Voice
            </Button>

            {activeVoiceStatus && (
              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                {activeVoiceStatus}
              </span>
            )}

            {!recording ? (
              <Button type="button" onClick={startRecording} size="sm" disabled={parsing || posting}>
                <Mic className="h-3.5 w-3.5" /> {messages.length > 0 ? "Reply by Voice" : "Start Mic"}
              </Button>
            ) : (
              <Button type="button" onClick={stopRecording} variant="destructive" size="sm">
                <Square className="h-3.5 w-3.5" /> Stop &amp; Send
              </Button>
            )}

            {lastSentPrompt && !parsing && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void sendVoiceTurn(lastSentPrompt, true)}
                title="Re-ask the last question if AI did not reply"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Ask Again
              </Button>
            )}
          </div>

          {/* Quick One-Tap Examples */}
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setTranscript("કયા કારીગર ફ્રી છે અને તેમની પાસે કેટલું કામ છે?")}
            >
              Check Free Karigar?
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setTranscript("Assign 2 ladies rings and 5 gram gold to Salman")}
            >
              Assign 2 Rings + 5g Gold
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() =>
                setTranscript("i have 7 gram gold and given 3 grams to Salman and 4 gram credit to our account")
              }
            >
              Split 7g (3g + 4g Account)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setTranscript("આજનો સોનાનો ભાવ શું છે?")}
            >
              Live Gold Rate
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setTranscript("Create 3D CAD design for 18K ladies floral ring 3 grams")}
            >
              3D CAD Ring Prompt
            </Button>
          </div>

          {recording && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-600 animate-ping" />
              {parsed ? "Listening for your confirmation ('Yes / હા' or 'No / ના')..." : `Listening (${speechMode})... speak clearly, then click Stop & Send.`}
            </div>
          )}

          {/* Multi-turn Conversation Thread */}
          {messages.length > 0 && (
            <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3 py-2 ${
                      m.role === "user"
                        ? "bg-[#4F46E5] text-white"
                        : m.failed
                        ? "bg-red-50 border border-red-200 text-red-800"
                        : "bg-white border border-indigo-200 text-slate-800"
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                    {m.role === "assistant" && (
                      <div className="flex items-center gap-2 mt-1.5 pt-1 border-t border-slate-100 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" /> {voiceName}
                          {m.engine ? ` • ${m.engine}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => void speakAgentReply(m.text, m.language, true)}
                          className="inline-flex items-center gap-0.5 text-[#4F46E5] hover:underline cursor-pointer"
                        >
                          <Volume2 className="h-3 w-3" /> Play
                        </button>
                        {m.retryPrompt && (
                          <button
                            type="button"
                            onClick={() => void sendVoiceTurn(m.retryPrompt!, true)}
                            className="inline-flex items-center gap-0.5 text-amber-700 hover:underline cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" /> Ask Again
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {parsing && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4F46E5]" />
                  Checking live workshop data &amp; preparing reply...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}

          {/* Input Box */}
          <div className="flex gap-2 items-end">
            <Textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendVoiceTurn(transcript);
                }
              }}
              placeholder={
                parsed
                  ? "Type 'Yes / હા' to confirm or ask another follow-up question..."
                  : "Speak or type Gujarati / Hindi / English question or gold split command..."
              }
              rows={2}
              className="flex-1"
            />
            <Button
              type="button"
              onClick={() => void sendVoiceTurn(transcript)}
              disabled={parsing || !transcript.trim()}
              className="h-14 px-4"
            >
              {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {parsing ? "Wait" : "Ask / Extract"}
            </Button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {errorMsg}
              </span>
              {lastSentPrompt && (
                <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => void sendVoiceTurn(lastSentPrompt, true)}>
                  Retry
                </Button>
              )}
            </div>
          )}

          {message && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {/* Confirmation Modal Card (Single, Split Gold, or Account Credit) */}
          {parsed && (
            <div className="rounded-xl border-2 border-[#4F46E5]/40 bg-indigo-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">
                  {isSplitEntry
                    ? "Confirm Split Gold Entry (Karigar + Company Account)"
                    : isCreditOnly
                    ? "Confirm Company Gold Account Credit"
                    : "Confirm Karigar Gold Assignment"}
                </span>
                <Badge variant="gold">
                  {parsed.languageDetected} • {parsed.confidence}%
                </Badge>
              </div>

              {isSplitEntry ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-white p-2.5 border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">Total Gold</span>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {(Number(parsed.weightGrams || 0) + Number(parsed.accountCreditGrams || 0)).toFixed(2)} g
                    </span>
                    <span className="block text-[10px] text-slate-500">{parsed.purityLabel || "22K (916)"}</span>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-2.5 border border-amber-200">
                    <span className="text-amber-700 block text-[10px]">Give to Karigar (Job Card + Ledger)</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={parsed.weightGrams ?? ""}
                      onChange={(e) =>
                        setParsed({ ...parsed, weightGrams: e.target.value ? Number(e.target.value) : 0 })
                      }
                      className="h-7 mt-1 text-xs font-bold bg-white"
                    />
                    <Input
                      value={parsed.karigarName || ""}
                      onChange={(e) => setParsed({ ...parsed, karigarName: e.target.value })}
                      className="h-7 mt-1 text-[11px] bg-white"
                      placeholder="Karigar Name"
                    />
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-2.5 border border-emerald-200">
                    <span className="text-emerald-700 block text-[10px]">Credit to Our Account (RAW_VAULT)</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={parsed.accountCreditGrams ?? ""}
                      onChange={(e) =>
                        setParsed({ ...parsed, accountCreditGrams: e.target.value ? Number(e.target.value) : 0 })
                      }
                      className="h-7 mt-1 text-xs font-bold bg-white"
                    />
                    <span className="block text-[10px] text-emerald-700 mt-1">Immediate ledger credit</span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {!isCreditOnly && (
                    <div className="rounded-lg bg-white p-2 border border-slate-200">
                      <span className="text-slate-400 block text-[10px]">Karigar</span>
                      <Input
                        value={parsed.karigarName || ""}
                        onChange={(e) => setParsed({ ...parsed, karigarName: e.target.value })}
                        className="h-7 mt-0.5 text-xs font-semibold"
                      />
                    </div>
                  )}
                  <div className="rounded-lg bg-white p-2 border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">
                      {isCreditOnly ? "Account Credit (grams)" : "Weight (grams)"}
                    </span>
                    <Input
                      type="number"
                      step="0.01"
                      value={isCreditOnly ? parsed.accountCreditGrams ?? "" : parsed.weightGrams ?? ""}
                      onChange={(e) =>
                        setParsed(
                          isCreditOnly
                            ? { ...parsed, accountCreditGrams: e.target.value ? Number(e.target.value) : null }
                            : { ...parsed, weightGrams: e.target.value ? Number(e.target.value) : null }
                        )
                      }
                      className="h-7 mt-0.5 text-xs font-semibold"
                    />
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-slate-200">
                    <span className="text-slate-400 block text-[10px]">Purity</span>
                    <select
                      value={parsed.purityLabel || "22K (916)"}
                      onChange={(e) => setParsed({ ...parsed, purityLabel: e.target.value })}
                      className="h-7 w-full mt-0.5 rounded border border-slate-200 bg-white px-2 text-xs font-semibold"
                    >
                      <option value="24K (999)">24K (999)</option>
                      <option value="22K (916)">22K (916)</option>
                      <option value="18K (750)">18K (750)</option>
                      <option value="14K (585)">14K (585)</option>
                    </select>
                  </div>
                  {!isCreditOnly && (
                    <div className="rounded-lg bg-white p-2 border border-slate-200">
                      <span className="text-slate-400 block text-[10px]">Qty &amp; Category</span>
                      <div className="flex gap-1 mt-0.5">
                        <Input
                          type="number"
                          min="1"
                          value={parsed.quantity ?? 1}
                          onChange={(e) => setParsed({ ...parsed, quantity: Number(e.target.value) || 1 })}
                          className="h-7 w-16 text-xs font-semibold"
                        />
                        <Input
                          value={parsed.productCategory || ""}
                          onChange={(e) => setParsed({ ...parsed, productCategory: e.target.value })}
                          className="h-7 flex-1 text-xs font-semibold"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-600">
                  Tip: Click <strong>Reply by Voice</strong> and say &quot;Yes / હા&quot; to post immediately, or &quot;No / ના&quot; to cancel.
                </span>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setParsed(null)} disabled={posting}>
                    <XCircle className="h-3.5 w-3.5" /> No / Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={() => void executeConfirm(parsed)} disabled={posting}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {onApplyToForm ? "Apply to Form" : posting ? "Posting..." : "Yes, Confirm & Post"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
