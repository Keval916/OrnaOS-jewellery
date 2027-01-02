"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n/dictionaries";
import { translateText } from "@/lib/i18n/phrases";

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
  "INPUT",
  "SVG",
  "PATH",
  "KBD",
]);

// Skip emails, URLs, SKUs, pure numbers/currency/weights (e.g. "70.179 g", "12.50 ct", "₹1,234.50"), barcodes, 2-letter initials (QA, AM, RS), and short acronyms
const SKIP_DYNAMIC =
  /^[\d\s.,₹$%+\-/:()•|→←×#*]+(?:g|gm|kg|mg|ct|pcs|pc|mm|cm|hr|hrs|days?|d|k)?[\d\s.,₹$%+\-/:()•|→←×#*]*$|@|https?:\/\/|^[A-Z0-9_-]{1,3}$|^(?:OrnaOS|PDF|CSV|JSON|GST|GSTIN|HUID|RFID|POS|OCR|SKU|UPI|CAD|STL|API|AI|BI|EN|Ctrl\+K)$/i;

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.hasAttribute("data-no-translate")) return true;
    if (cur.getAttribute("contenteditable") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

function loadLocalCache(lang: Lang): Record<string, string> {
  if (lang === "en") return {};
  try {
    const raw = window.localStorage.getItem(`ornaos_i18n_v4_${lang}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalCache(lang: Lang, cache: Record<string, string>) {
  if (lang === "en") return;
  try {
    window.localStorage.setItem(`ornaos_i18n_v4_${lang}`, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function hasIndicChars(text: string): boolean {
  return /[\u0A80-\u0AFF\u0900-\u097F]/.test(text);
}

function hasEnglishWords(text: string): boolean {
  const t = text.trim();
  if (t.length < 2 || t.length > 260) return false;
  if (SKIP_DYNAMIC.test(t)) return false;
  // Require at least one 2+ letter English word
  return /[A-Za-z]{2,}/.test(t);
}

/**
 * Full-Software Automatic Gujarati / Hindi Translator:
 * 1. Instant offline lookup from phrases.ts (0 ms)
 * 2. Instant persistent localStorage cache (0 ms)
 * 3. Optional batched live translation via /api/i18n/translate for any unseen UI text
 * 4. WeakMap preserves exact originals so switching back to EN restores cleanly.
 */
export function GlobalLanguageTranslator({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const originalTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMap = useRef<WeakMap<Element, Record<string, string>>>(new WeakMap());
  const langRef = useRef<Lang>(lang);
  const inflightRef = useRef<Set<string>>(new Set());
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    const textMap = originalTextMap.current;
    const attrMap = originalAttrMap.current;
    let applying = false;
    let cancelled = false;
    const cache = loadLocalCache(lang);
    const pendingTexts = new Set<string>();
    let batchTimer: number | null = null;

    const lookup = (orig: string, currentLang: Lang): string => {
      if (currentLang === "en") return orig;
      const leading = orig.match(/^\s*/)?.[0] ?? "";
      const trailing = orig.match(/\s*$/)?.[0] ?? "";
      const trimmed = orig.trim();
      if (!trimmed) return orig;

      // 1. Offline exact / template dictionary (pure Gujarati/Hindi)
      const dict = translateText(orig, currentLang);
      if (dict !== orig) return dict;

      // 2. Cached full translation from previous visit
      const cached = cache[trimmed];
      if (cached) return `${leading}${cached}${trailing}`;

      // 3. Queue unseen English UI text for automatic live batch translation
      if (hasEnglishWords(trimmed) && !inflightRef.current.has(`${currentLang}::${trimmed}`)) {
        pendingTexts.add(trimmed);
      }
      return orig;
    };

    const flushPending = () => {
      if (cancelled || langRef.current === "en" || pendingTexts.size === 0) return;
      const currentLang = langRef.current;
      const batch = Array.from(pendingTexts).slice(0, 60);
      batch.forEach((t) => {
        pendingTexts.delete(t);
        inflightRef.current.add(`${currentLang}::${t}`);
      });

      fetch("/api/i18n/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: currentLang, texts: batch }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { translations?: Record<string, string> } | null) => {
          if (!data?.translations || cancelled || langRef.current !== currentLang) return;
          let added = false;
          for (const [orig, tr] of Object.entries(data.translations)) {
            if (!tr || tr === orig) continue;
            // Never accept a translation that alters numbers (e.g. "70.179 g" -> "0.000 g" or "(35)" -> "(0)")
            const origNums = (orig.match(/\d+(?:[.,]\d+)*/g) ?? []).join("|");
            const trNums = (tr.match(/\d+(?:[.,]\d+)*/g) ?? []).join("|");
            if (origNums !== trNums) continue;
            cache[orig] = tr;
            added = true;
          }
          if (added) {
            saveLocalCache(currentLang, cache);
            runFullPass();
          }
          if (pendingTexts.size > 0) {
            batchTimer = window.setTimeout(flushPending, 250);
          }
        })
        .catch(() => {
          // Offline fallback: stay clean without throwing errors
        });
    };

    const scheduleBatch = () => {
      if (pendingTexts.size === 0 || batchTimer !== null) return;
      batchTimer = window.setTimeout(() => {
        batchTimer = null;
        flushPending();
      }, 220);
    };

    const applyToNode = (root: Node) => {
      const currentLang = langRef.current;

      // Text nodes
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        if (parent && !shouldSkipElement(parent)) {
          let orig = textMap.get(textNode);
          if (orig === undefined) {
            const cur = textNode.nodeValue ?? "";
            // Never record an already-translated Gujarati/Hindi string as the English original
            if (cur.trim() && (currentLang === "en" || !hasIndicChars(cur))) {
              orig = cur;
              textMap.set(textNode, orig);
            }
          }
          if (orig !== undefined && orig) {
            const target = lookup(orig, currentLang);
            if (textNode.nodeValue !== target) textNode.nodeValue = target;
          }
        }
        node = walker.nextNode();
      }

      // Attributes
      const elements: Element[] = [];
      if (root instanceof Element) elements.push(root);
      if ("querySelectorAll" in root) {
        (root as ParentNode)
          .querySelectorAll("[placeholder], [title], [aria-label]")
          .forEach((el) => elements.push(el));
      }
      for (const el of elements) {
        if (el.hasAttribute("data-no-translate")) continue;
        let saved = attrMap.get(el);
        for (const attr of ["placeholder", "title", "aria-label"] as const) {
          if (!el.hasAttribute(attr)) continue;
          const curVal = el.getAttribute(attr) ?? "";
          if (!saved) {
            saved = {};
            attrMap.set(el, saved);
          }
          if (saved[attr] === undefined && (currentLang === "en" || !hasIndicChars(curVal))) {
            saved[attr] = curVal;
          }
          if (saved[attr] !== undefined) {
            const target = lookup(saved[attr], currentLang);
            if (curVal !== target) el.setAttribute(attr, target);
          }
        }
      }
    };

    const runFullPass = () => {
      if (applying || cancelled) return;
      applying = true;
      try {
        applyToNode(document.body);
      } finally {
        applying = false;
      }
      scheduleBatch();
    };

    runFullPass();
    const t1 = window.setTimeout(runFullPass, 150);
    const t2 = window.setTimeout(runFullPass, 600);

    const observer = new MutationObserver((mutations) => {
      if (applying || cancelled || langRef.current === "en") return;
      applying = true;
      try {
        for (const m of mutations) {
          if (m.type === "childList") {
            m.addedNodes.forEach((n) => {
              if (n.nodeType === Node.TEXT_NODE) {
                const parent = n.parentElement;
                if (parent && !shouldSkipElement(parent)) {
                  const orig = n.nodeValue ?? "";
                  if (orig.trim() && !hasIndicChars(orig)) {
                    textMap.set(n as Text, orig);
                    const next = lookup(orig, langRef.current);
                    if (n.nodeValue !== next) n.nodeValue = next;
                  }
                }
              } else if (n.nodeType === Node.ELEMENT_NODE) {
                applyToNode(n);
              }
            });
          } else if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
            const textNode = m.target as Text;
            const parent = textNode.parentElement;
            if (parent && !shouldSkipElement(parent)) {
              const cur = textNode.nodeValue ?? "";
              const saved = textMap.get(textNode);
              if (
                !hasIndicChars(cur) &&
                (saved === undefined || (cur !== lookup(saved, langRef.current) && /[A-Za-z]{2,}/.test(cur)))
              ) {
                textMap.set(textNode, cur);
                const next = lookup(cur, langRef.current);
                if (textNode.nodeValue !== next) textNode.nodeValue = next;
              }
            }
          }
        }
      } finally {
        applying = false;
      }
      scheduleBatch();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (batchTimer !== null) window.clearTimeout(batchTimer);
      observer.disconnect();
    };
  }, [lang, pathname]);

  return null;
}
