"use client";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LANGS, LANG_BY_CODE } from "@/lib/languages";

type Side = "customer" | "shop";

/**
 * The translation bridge: one pill, "Customer [lang] → Shopkeeper [lang]".
 * Each half opens a popover of languages in their own script.
 */
export function LangBridge({
  customer,
  shop,
  onCustomer,
  onShop,
  up = true,
}: {
  customer: string;
  shop: string;
  onCustomer: (code: string) => void;
  onShop: (code: string) => void;
  /** open the popover above the pill (it usually sits near the bottom of the screen) */
  up?: boolean;
}) {
  const [open, setOpen] = useState<Side | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const native = (code: string) => (code === "auto" ? "Auto" : (LANG_BY_CODE[code]?.native ?? "Auto"));
  const half = (side: Side, label: string, code: string) => (
    <button
      type="button"
      onClick={() => setOpen(open === side ? null : side)}
      aria-haspopup="listbox"
      aria-expanded={open === side}
      className={`press flex h-10 items-center gap-2 rounded-full pl-3.5 pr-2.5 text-sm transition-colors ${
        open === side ? "bg-surface-2" : "active:bg-surface-2"
      }`}
    >
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink">{native(code)}</span>
      <ChevronDown className={`size-4 text-subtle transition-transform ${open === side ? "rotate-180" : ""}`} aria-hidden />
    </button>
  );

  const items =
    open === "customer"
      ? [{ code: "auto", native: "Auto", name: "Detect for me" }, ...LANGS]
      : LANGS;
  const value = open === "customer" ? customer : shop;
  const pick = (code: string) => {
    if (open === "customer") onCustomer(code);
    else onShop(code);
    setOpen(null);
  };

  return (
    <div ref={ref} className="relative z-10">
      <div className="flex items-center gap-0.5 rounded-full bg-white/85 p-1 shadow-[inset_0_0_0_1px_var(--line)]">
        {half("customer", "Customer", customer)}
        <ArrowRight className="size-4 shrink-0 text-subtle" aria-hidden />
        {half("shop", "Shopkeeper", shop)}
      </div>

      {open && (
        <div
          role="listbox"
          aria-label={open === "customer" ? "Customer language" : "Shopkeeper language"}
          className={`pop-in absolute w-[380px] rounded-2xl bg-surface p-1.5 text-left shadow-pop ${up ? "bottom-[56px]" : "top-[56px]"} ${
            open === "customer" ? "left-0" : "right-0"
          }`}
        >
          <p className="px-2.5 pb-1.5 pt-2 text-xs text-muted">{open === "customer" ? "Customer speaks" : "Shopkeeper hears"}</p>
          <div className="grid grid-cols-2 gap-0.5">
            {items.map((l) => {
              const selected = l.code === value;
              return (
                <button
                  key={l.code}
                  role="option"
                  aria-selected={selected}
                  onClick={() => pick(l.code)}
                  className={`press flex h-11 items-center justify-between gap-2 rounded-xl px-2.5 text-left ${
                    selected ? "bg-accent-soft" : "active:bg-surface-2"
                  }`}
                >
                  <span className="min-w-0 truncate">
                    <span className="font-semibold text-ink">{l.native}</span>
                    {l.native !== l.name && <span className="ml-2 text-[13px] text-muted">{l.name}</span>}
                  </span>
                  {selected && <Check className="size-4 shrink-0 text-accent" strokeWidth={2.4} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
