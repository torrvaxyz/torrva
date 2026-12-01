"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MARKETS } from "@/config/markets.generated";
import { TokenLogo } from "@/components/site/TokenLogo";

/*
 * Stock token picker with each token's logo (a native <select> cannot show images). A button + listbox following the ARIA
 * listbox pattern: arrows / Home / End move, Enter or Space picks, Escape closes, typing a letter jumps to the next ticker that
 * starts with it, a click outside closes. The chosen value is also posted as t= for forms.
 */
export function TokenPicker({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, MARKETS.findIndex((m) => m.id === value)));
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = MARKETS.find((m) => m.id === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function show() {
    setActive(Math.max(0, MARKETS.findIndex((m) => m.id === value)));
    setOpen(true);
    window.setTimeout(() => list.current?.focus(), 0);
  }
  function pick(i: number) {
    const m = MARKETS[i];
    if (m) onChange(m.id);
    setOpen(false);
    btn.current?.focus();
  }
  function onKey(e: React.KeyboardEvent) {
    const last = MARKETS.length - 1;
    if (e.key === "ArrowDown") setActive((a) => Math.min(last, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      if (e.key === "Escape") btn.current?.focus();
      return;
    } else if (/^[a-z]$/i.test(e.key)) {
      const k = e.key.toUpperCase();
      const order = [...MARKETS.keys()].map((n) => (active + 1 + n) % MARKETS.length);
      const hit = order.find((n) => MARKETS[n].id.startsWith(k));
      if (hit !== undefined) setActive(hit);
    } else return;
    e.preventDefault();
  }

  return (
    <div className="tpick" ref={wrap}>
      <input type="hidden" name="t" value={value} />
      <button
        ref={btn}
        id={id}
        type="button"
        className="input tpick-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
          }
        }}
        data-testid="market-select"
        data-value={value}
      >
        <TokenLogo symbol={current?.id} size={24} />
        <span className="font-medium">{current?.id ?? value}</span>
        <span className="lbl-t">{current?.label}</span>
      </button>
      {open ? (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          className="tpick-list"
          aria-labelledby={id}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onKey}
          data-testid="market-list"
        >
          {MARKETS.map((m, i) => (
            <li
              key={m.id}
              id={`${listId}-${i}`}
              data-i={i}
              role="option"
              aria-selected={m.id === value}
              data-active={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
              data-testid="market-option"
              data-value={m.id}
            >
              <TokenLogo symbol={m.id} size={26} />
              <span className="font-medium">{m.id}</span>
              <span className="lbl-t">{m.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
