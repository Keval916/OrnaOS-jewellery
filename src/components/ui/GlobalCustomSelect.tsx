"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
  disabled: boolean;
  selected: boolean;
}

interface OpenMenuState {
  el: HTMLSelectElement;
  options: SelectOption[];
  rect: DOMRect;
  openUp: boolean;
  maxHeight: number;
}

function setNativeSelectValue(el: HTMLSelectElement, nextValue: string) {
  if (el.value === nextValue) return;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")?.set;
  if (setter) {
    setter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export function GlobalCustomSelect() {
  const [menu, setMenu] = useState<OpenMenuState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<OpenMenuState | null>(null);

  useEffect(() => {
    menuRef.current = menu;
  }, [menu]);

  useEffect(() => {
    function openForSelect(el: HTMLSelectElement) {
      if (el.disabled || el.multiple || el.size > 1) return;
      if (el.dataset.nativeSelect === "true") return;

      const options: SelectOption[] = Array.from(el.options).map((o) => ({
        value: o.value,
        label: o.textContent || o.label || o.value,
        disabled: o.disabled,
        selected: o.value === el.value,
      }));
      if (options.length === 0) return;

      const rect = el.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const desiredHeight = Math.min(280, options.length * 38 + 12);
      const openUp = spaceBelow < Math.min(180, desiredHeight) && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));

      const selectedIdx = Math.max(0, options.findIndex((o) => o.selected));
      setActiveIndex(selectedIdx);
      setMenu({ el, options, rect, openUp, maxHeight });
    }

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Clicks inside our popover are handled by the popover itself
      if (popoverRef.current?.contains(target)) return;

      const selectEl = target.closest("select");
      if (selectEl instanceof HTMLSelectElement) {
        if (selectEl.disabled || selectEl.multiple || selectEl.size > 1 || selectEl.dataset.nativeSelect === "true") {
          return;
        }
        e.preventDefault();
        selectEl.focus();
        if (menuRef.current?.el === selectEl) {
          setMenu(null);
        } else {
          openForSelect(selectEl);
        }
        return;
      }

      setMenu(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target instanceof HTMLSelectElement && !menuRef.current) {
        if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
          if (target.disabled || target.multiple || target.size > 1 || target.dataset.nativeSelect === "true") {
            return;
          }
          e.preventDefault();
          openForSelect(target);
        }
      }
    };

    const onScrollOrResize = (e: Event) => {
      if (e.type === "scroll" && popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      setMenu(null);
    };

    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onMenuKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        menu.el.focus();
        setMenu(null);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(menu.options.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const opt = menu.options[activeIndex];
        if (opt && !opt.disabled) {
          setNativeSelectValue(menu.el, opt.value);
          setMenu(null);
          menu.el.focus();
        }
      }
    };
    window.addEventListener("keydown", onMenuKey);
    return () => window.removeEventListener("keydown", onMenuKey);
  }, [menu, activeIndex]);

  if (!menu) return null;

  const width = Math.max(menu.rect.width, 160);
  const left = Math.min(Math.max(8, menu.rect.left), window.innerWidth - width - 8);
  const top = menu.openUp ? undefined : menu.rect.bottom + 6;
  const bottom = menu.openUp ? window.innerHeight - menu.rect.top + 6 : undefined;

  return (
    <div
      ref={popoverRef}
      role="listbox"
      style={{
        position: "fixed",
        left,
        top,
        bottom,
        width,
        maxHeight: menu.maxHeight,
        zIndex: 9999,
        pointerEvents: "auto",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="overflow-y-auto rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-[0_12px_36px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.06)] animate-soft-in"
    >
      {menu.options.map((opt, idx) => {
        const isHighlighted = idx === activeIndex;
        return (
          <button
            key={`${opt.value}-${idx}`}
            type="button"
            role="option"
            aria-selected={opt.selected}
            disabled={opt.disabled}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseDown={(e) => {
              // Handle selection on mousedown so Radix Dialog outside-click / blur never swallows the click
              if (opt.disabled) return;
              e.preventDefault();
              e.stopPropagation();
              setNativeSelectValue(menu.el, opt.value);
              setMenu(null);
              menu.el.focus();
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
              opt.selected
                ? "bg-indigo-50 text-[#4338CA] font-semibold"
                : isHighlighted
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-700"
            }`}
          >
            <span className="truncate">{opt.label}</span>
            {opt.selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />}
          </button>
        );
      })}
    </div>
  );
}
