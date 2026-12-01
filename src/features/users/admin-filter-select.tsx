"use client";

import { Check, ChevronDown } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type FilterOption = readonly [value: string, label: string];

interface AdminFilterSelectProps {
  readonly value: string;
  readonly options: readonly FilterOption[];
  readonly label: string;
  readonly onChange: (value: string) => void;
}

interface MenuPlacement {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly maxHeight: number;
}

const spacing = 8;

/**
 * Styled, accessible admin filter menu.
 * A portal avoids clipping inside the Users table's overflow-hidden container.
 * Leave the app's native <Select> untouched for forms and student workflows.
 */
export function AdminFilterSelect({ value, options, label, onChange }: AdminFilterSelectProps) {
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const choiceId = `${baseId}-choice`;
  const listId = `${baseId}-options`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  const selected = options.find(option => option[0] === value);
  const selectedIndex = Math.max(0, options.findIndex(option => option[0] === value));

  function positionMenu() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(window.innerWidth - 16, Math.max(220, rect.width));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const neededHeight = Math.min(320, options.length * 48 + 12);
    const below = window.innerHeight - rect.bottom - spacing * 2;
    const above = rect.top - spacing * 2;
    const showAbove = below < neededHeight && above > below;
    const availableHeight = Math.max(96, showAbove ? above : below);
    const maxHeight = Math.min(320, availableHeight);
    const top = showAbove ? Math.max(8, rect.top - maxHeight - spacing) : Math.min(window.innerHeight - 8, rect.bottom + spacing);
    setPlacement({ top, left, width, maxHeight });
  }

  useEffect(() => {
    if (!open) return;
    const update = () => positionMenu();
    const handleOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    update();
    const frame = requestAnimationFrame(() => {
      listRef.current?.focus();
      listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    });
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
    // Reposition when the menu opens; options/label are stable during one open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function expand(direction: "first" | "last" | "selected") {
    setActiveIndex(direction === "first" ? 0 : direction === "last" ? Math.max(options.length - 1, 0) : selectedIndex);
    setOpen(true);
  }

  function choose(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeys(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) setOpen(false); else expand("selected");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) expand("last");
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  function handleListKeys(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(index => (index + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(index => (index + options.length - 1) % options.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) choose(option[0]);
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (event.key.length === 1 && /[a-z0-9]/i.test(event.key)) {
      const match = options.findIndex(option => option[1].toLowerCase().startsWith(event.key.toLowerCase()));
      if (match >= 0) setActiveIndex(match);
    }
  }

  return <>
    <div className="grid min-w-0 gap-1.5">
      <span id={labelId} className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
      <button ref={triggerRef} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-labelledby={`${labelId} ${choiceId}`} onKeyDown={handleTriggerKeys}
        onClick={() => open ? setOpen(false) : expand("selected")}
        className={`relative flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-sm font-medium text-slate-900 transition-colors hover:border-teal-600 hover:bg-[#f8eeea] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:bg-[#172f3b] dark:text-slate-50 dark:hover:border-[#b7d9e2] dark:hover:bg-[#213e49] dark:focus-visible:outline-[#b7d9e2] ${open ? "border-teal-700 ring-2 ring-teal-700/20 dark:border-[#b7d9e2] dark:ring-[#b7d9e2]/25" : "border-slate-300 dark:border-slate-600"}`}>
        <span id={choiceId} className="min-w-0 truncate">{selected?.[1] ?? "Select"}</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-500 transition-transform dark:text-slate-300 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
    </div>
    {open && placement && createPortal(
      <ul id={listId} ref={listRef} role="listbox" tabIndex={-1} aria-labelledby={labelId}
        aria-activedescendant={`${baseId}-opt-${activeIndex}`} onKeyDown={handleListKeys}
        className="fixed z-[9999] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1.5 text-sm text-slate-900 shadow-[0_14px_40px_rgba(16,35,46,0.18)] outline-none dark:border-[#476473] dark:bg-[#172f3b] dark:text-slate-50 dark:shadow-[0_16px_45px_rgba(0,0,0,0.45)]"
        style={{ top: placement.top, left: placement.left, width: placement.width, maxHeight: placement.maxHeight }}>
        {options.map(([optionValue, optionLabel], index) => {
          const selectedOption = value === optionValue;
          return <li key={optionValue} id={`${baseId}-opt-${index}`} role="option" aria-selected={selectedOption}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(optionValue)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 font-medium outline-none transition-colors ${selectedOption
              ? "bg-[#f8eeea] text-[#203e50] dark:bg-[#294957] dark:text-[#e6edf0]"
              : activeIndex === index ? "bg-slate-100 text-slate-950 dark:bg-[#213e49] dark:text-slate-50"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#213e49]"}`}>
            <span className="min-w-0 truncate">{optionLabel}</span>
            {selectedOption && <Check size={17} className="shrink-0 text-teal-700 dark:text-[#b7d9e2]" aria-hidden="true" />}
          </li>;
        })}
      </ul>,
      document.body
    )}
  </>;
}
