"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "INPUT", "SVG", "PATH"]);

function convertInrTextToAed(text: string): string {
  if (!text) return text;
  let out = text;
  if (out.includes("₹")) {
    out = out.replace(/₹\s*/g, "AED ");
  }
  if (/\bINR\b/.test(out)) {
    out = out.replace(/\bINR\b/g, "AED");
  }
  if (/\bGSTIN\b/.test(out)) {
    out = out.replace(/\bGSTIN\b/g, "TRN");
  }
  if (/\bGST\b/.test(out)) {
    out = out.replace(/\bGST\b/g, "VAT");
  }
  return out;
}

/**
 * Global currency/tax presenter for Dubai / UAE (AED / VAT / TRN) companies.
 * Does ZERO work for Indian (INR / GST) companies.
 */
export function GlobalCurrencyFormatter({ currency }: { currency: "INR" | "AED" }) {
  const pathname = usePathname();

  useEffect(() => {
    if (currency !== "AED") return;
    let applying = false;

    const rewriteNode = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n = walker.nextNode();
      while (n) {
        const parent = n.parentElement;
        if (parent && !SKIP_TAGS.has(parent.tagName)) {
          const val = n.nodeValue ?? "";
          if (val.includes("₹") || /\b(?:INR|GSTIN|GST)\b/.test(val)) {
            const next = convertInrTextToAed(val);
            if (next !== val) n.nodeValue = next;
          }
        }
        n = walker.nextNode();
      }
      if (root instanceof Element || root instanceof Document) {
        root.querySelectorAll("[placeholder], [title], [aria-label]").forEach((el) => {
          for (const attr of ["placeholder", "title", "aria-label"] as const) {
            const cur = el.getAttribute(attr);
            if (cur && (cur.includes("₹") || /\b(?:INR|GSTIN|GST)\b/.test(cur))) {
              const next = convertInrTextToAed(cur);
              if (next !== cur) el.setAttribute(attr, next);
            }
          }
        });
      }
    };

    const run = () => {
      if (applying) return;
      applying = true;
      try {
        rewriteNode(document.body);
      } finally {
        applying = false;
      }
    };

    run();
    const t1 = window.setTimeout(run, 150);
    const t2 = window.setTimeout(run, 700);

    const observer = new MutationObserver((mutations) => {
      if (applying) return;
      applying = true;
      try {
        for (const m of mutations) {
          if (m.type === "childList") {
            m.addedNodes.forEach((node) => {
              if (node.nodeType === Node.TEXT_NODE) {
                const parent = node.parentElement;
                if (parent && !SKIP_TAGS.has(parent.tagName)) {
                  const val = node.nodeValue ?? "";
                  if (val.includes("₹") || /\b(?:INR|GSTIN|GST)\b/.test(val)) {
                    const next = convertInrTextToAed(val);
                    if (next !== val) node.nodeValue = next;
                  }
                }
              } else if (node.nodeType === Node.ELEMENT_NODE) {
                rewriteNode(node);
              }
            });
          } else if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
            const parent = m.target.parentElement;
            if (parent && !SKIP_TAGS.has(parent.tagName)) {
              const val = m.target.nodeValue ?? "";
              if (val.includes("₹") || /\b(?:INR|GSTIN|GST)\b/.test(val)) {
                const next = convertInrTextToAed(val);
                if (next !== val) m.target.nodeValue = next;
              }
            }
          }
        }
      } finally {
        applying = false;
      }
    });

    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer.disconnect();
    };
  }, [currency, pathname]);

  return null;
}
