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

/**
 * Offline-first global UI translator.
 * - Remembers every node's original English text in a WeakMap so switching
 *   EN ↔ ગુજ ↔ હિં restores originals cleanly with zero double-translation.
 * - Translates visible text nodes, placeholders, titles, and aria-labels.
 * - Watches DOM mutations (tabs, modals, API loads, custom dropdowns).
 */
export function GlobalLanguageTranslator({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const originalTextMap = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMap = useRef<WeakMap<Element, Record<string, string>>>(new WeakMap());
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    const textMap = originalTextMap.current;
    const attrMap = originalAttrMap.current;
    let applying = false;

    const applyToNode = (root: Node) => {
      const currentLang = langRef.current;
      // 1. Text nodes
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        if (parent && !shouldSkipElement(parent)) {
          let orig = textMap.get(textNode);
          if (orig === undefined) {
            orig = textNode.nodeValue ?? "";
            if (orig.trim()) {
              textMap.set(textNode, orig);
            }
          }
          if (orig) {
            const target = currentLang === "en" ? orig : translateText(orig, currentLang);
            if (textNode.nodeValue !== target) {
              textNode.nodeValue = target;
            }
          }
        }
        node = walker.nextNode();
      }

      // 2. Attributes (placeholder, title, aria-label)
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
          if (saved[attr] === undefined) {
            saved[attr] = curVal;
          }
          const target = currentLang === "en" ? saved[attr] : translateText(saved[attr], currentLang);
          if (curVal !== target) {
            el.setAttribute(attr, target);
          }
        }
      }
    };

    const runFullPass = () => {
      if (applying) return;
      applying = true;
      try {
        applyToNode(document.body);
      } finally {
        applying = false;
      }
    };

    runFullPass();
    // Re-run shortly after route/hydration settles
    const t1 = window.setTimeout(runFullPass, 120);
    const t2 = window.setTimeout(runFullPass, 450);

    const observer = new MutationObserver((mutations) => {
      if (applying || langRef.current === "en") return;
      applying = true;
      try {
        for (const m of mutations) {
          if (m.type === "childList") {
            m.addedNodes.forEach((n) => {
              if (n.nodeType === Node.TEXT_NODE) {
                const parent = n.parentElement;
                if (parent && !shouldSkipElement(parent)) {
                  const orig = n.nodeValue ?? "";
                  if (orig.trim()) {
                    textMap.set(n as Text, orig);
                    const next = translateText(orig, langRef.current);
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
              // Only re-record original if React updated it to new English text
              if (saved === undefined || (cur !== translateText(saved, langRef.current) && /[A-Za-z]/.test(cur))) {
                textMap.set(textNode, cur);
                const next = translateText(cur, langRef.current);
                if (textNode.nodeValue !== next) textNode.nodeValue = next;
              }
            }
          }
        }
      } finally {
        applying = false;
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
    };
  }, [lang, pathname]);

  return null;
}
