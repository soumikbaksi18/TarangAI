"use client";

import {
  Apple,
  ArrowRight,
  Ban,
  Candy,
  Carrot,
  Check,
  Cookie,
  CupSoda,
  Flame,
  Loader2,
  Milk,
  Minus,
  Plus,
  ShoppingBag,
  SprayCan,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { btnPrimary } from "@/components/ui";
import { lang, rupees } from "@/lib/languages";
import type { Line, LineStatus, SessionState } from "@/lib/types";

/** Each shelf gets a line icon on a tinted tile, so a basket reads at a glance. */
const SHELF: Record<string, { icon: LucideIcon; tile: string }> = {
  Vegetables: { icon: Carrot, tile: "bg-[#FDECEA] text-[#C23A2B]" },
  Fruits: { icon: Apple, tile: "bg-[#EAF7EE] text-[#1E7A45]" },
  Staples: { icon: Wheat, tile: "bg-[#FFF3E3] text-[#A65E0B]" },
  Dairy: { icon: Milk, tile: "bg-[#EAF2FF] text-[#2F64C8]" },
  Snacks: { icon: Cookie, tile: "bg-[#FFF3E3] text-[#A65E0B]" },
  Beverages: { icon: CupSoda, tile: "bg-[#E9F6FB] text-[#1D7896]" },
  Chocolates: { icon: Candy, tile: "bg-[#eef2fe] text-[#4a63d8]" },
  Household: { icon: SprayCan, tile: "bg-[#F2F3F7] text-[#5E6270]" },
  Spices: { icon: Flame, tile: "bg-[#FDECEA] text-[#C23A2B]" },
};
const shelf = (category: string) => SHELF[category] ?? { icon: ShoppingBag, tile: "bg-[#F2F3F7] text-[#5E6270]" };

const LOOSE = new Set(["kg", "litre"]);
const step = (it: Line) => (LOOSE.has(it.unit) ? 0.5 : 1);
const qtyLabel = (it: Line) => {
  const n = Number.isInteger(it.quantity) ? String(it.quantity) : it.quantity.toFixed(2).replace(/0+$/, "");
  return LOOSE.has(it.unit) ? `${n} ${it.unit === "litre" ? "L" : "kg"}` : n;
};
const priceNote = (it: Line) =>
  `${it.pack ? `${it.pack} ${it.unit}, ` : ""}${rupees(it.price)} ${LOOSE.has(it.unit) ? `per ${it.unit}` : "each"}`;

export function OrderCard({
  session,
  shopkeeperHere,
  busy,
  onQty,
  onSend,
  onPack,
  onCheckout,
  className = "",
}: {
  session: SessionState;
  /** the shopkeeper uses this same screen, so the card turns into their packing list */
  shopkeeperHere: boolean;
  busy?: boolean;
  onQty: (sku: string, quantity: number) => void;
  onSend: () => void;
  onPack: (sku: string, status: LineStatus) => void;
  onCheckout: () => void;
  className?: string;
}) {
  const stage = session.stage;
  // The shopkeeper has their own device, but can still pack on this screen if they're standing here
  const [packHere, setPackHere] = useState(false);
  const packing = stage === "merchant" && (shopkeeperHere || packHere);
  const editable = stage === "shopping";
  const M = lang(session.merchant_lang);
  const items = session.items;
  const billable = items.filter((i) => i.status !== "out_of_stock");
  const packed = items.filter((i) => i.status === "packed").length;

  // Tag the line that was just said ("Just added"), until the next change
  const sig = items.map((i) => `${i.sku}:${i.quantity}`).join("|");
  const [seen, setSeen] = useState({ sig, qty: new Map(items.map((i) => [i.sku, i.quantity])), fresh: null as string | null });
  if (seen.sig !== sig) {
    const grew = items.filter((i) => i.quantity > (seen.qty.get(i.sku) ?? 0)).at(-1);
    setSeen({ sig, qty: new Map(items.map((i) => [i.sku, i.quantity])), fresh: grew ? grew.sku : seen.fresh });
  }

  const count = billable.length === 1 ? "1 item" : `${billable.length} items`;

  return (
    <section
      aria-label={packing ? "Packing list" : "Your order"}
      className={`flex min-h-0 flex-col rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--line),0_24px_48px_-32px_rgba(11,29,58,.25)] ${className}`}
    >
      <header className="flex shrink-0 items-baseline justify-between gap-3 px-5 pb-1 pt-4">
        <h2 className="text-base font-semibold leading-6 text-ink">
          {packing ? "Pack this order" : "Your order"}
          {packing && <span className="ml-2 text-[13px] font-medium text-muted">{M.native}</span>}
        </h2>
        <span className="shrink-0 text-[13px] text-muted">
          {packing && items.length ? `${packed} of ${items.length} packed` : count}
        </span>
      </header>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {items.length === 0 && session.unavailable.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <span className="mb-1.5 grid size-10 place-items-center rounded-xl bg-[#eef2fe] text-accent">
              <ShoppingBag className="size-5" aria-hidden />
            </span>
            <span className="text-sm font-semibold leading-5 text-ink">Nothing yet</span>
            <span className="text-[13px] leading-5 text-muted">Items show up here as they’re said</span>
          </div>
        ) : (
          <>
            <ul className="px-2">
              {items.map((it, i) => {
                const out = it.status === "out_of_stock";
                const isPacked = it.status === "packed";
                const isNew = it.sku === seen.fresh && editable;
                const { icon: Icon, tile } = shelf(it.category);
                return (
                  <li key={it.sku} className={`rounded-2xl px-3 ${isNew ? "item-new" : ""}`}>
                    <div className={`flex items-center gap-3 py-3 ${i ? "border-t border-line" : ""} ${out ? "opacity-50" : ""}`}>
                      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tile}`} aria-hidden>
                        <Icon className="size-5" strokeWidth={1.8} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-semibold leading-5 text-ink ${out ? "line-through" : ""}`}>
                          {packing ? it.name_merchant : it.name_customer}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs leading-[18px] text-muted">
                          {isNew && (
                            <span className="fade-up inline-flex h-[18px] shrink-0 items-center rounded-full bg-accent-soft px-1.5 text-[10px] font-semibold text-[#4a63d8]">
                              Just added
                            </span>
                          )}
                          <span className="truncate">{out ? "Out of stock" : packing ? `${it.qty_merchant} · ${it.name}` : priceNote(it)}</span>
                        </p>
                      </div>

                      {packing ? (
                        <div className="flex shrink-0 gap-2">
                          <button
                            onClick={() => onPack(it.sku, isPacked ? "pending" : "packed")}
                            aria-label={`Mark ${it.name} packed`}
                            aria-pressed={isPacked}
                            className={`press grid size-10 place-items-center rounded-full ${
                              isPacked ? "bg-good text-white" : "bg-surface text-good shadow-[inset_0_0_0_1px_var(--line-strong)]"
                            }`}
                          >
                            <Check className="size-[18px]" strokeWidth={2.4} />
                          </button>
                          <button
                            onClick={() => onPack(it.sku, out ? "pending" : "out_of_stock")}
                            aria-label={`Mark ${it.name} out of stock`}
                            aria-pressed={out}
                            className={`press grid size-10 place-items-center rounded-full ${
                              out ? "bg-bad text-white" : "bg-surface text-bad shadow-[inset_0_0_0_1px_var(--line-strong)]"
                            }`}
                          >
                            <X className="size-[18px]" strokeWidth={2.4} />
                          </button>
                        </div>
                      ) : (
                        <>
                          {editable && !out ? (
                            <div className="flex h-9 shrink-0 items-center rounded-full shadow-[inset_0_0_0_1px_var(--line)]">
                              <button
                                onClick={() => onQty(it.sku, it.quantity - step(it))}
                                disabled={it.quantity <= step(it)}
                                aria-label={`Remove one ${it.name}`}
                                className="press grid size-9 place-items-center rounded-full active:bg-surface-2 disabled:opacity-30"
                              >
                                <Minus className="size-3.5" strokeWidth={2.2} />
                              </button>
                              <span className="min-w-7 text-center text-[13px] font-semibold text-ink">{qtyLabel(it)}</span>
                              <button
                                onClick={() => onQty(it.sku, it.quantity + step(it))}
                                aria-label={`Add one ${it.name}`}
                                className="press grid size-9 place-items-center rounded-full active:bg-surface-2"
                              >
                                <Plus className="size-3.5" strokeWidth={2.2} />
                              </button>
                            </div>
                          ) : (
                            !out && <span className="shrink-0 text-[13px] tabular-nums text-muted">× {qtyLabel(it)}</span>
                          )}
                          <span className="w-14 shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                            {out ? "—" : rupees(it.line_total)}
                          </span>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {session.unavailable.length > 0 && (
              <p className="mx-5 mb-3 mt-1 flex items-start gap-2 rounded-xl bg-[#F6F6F9] px-3 py-2.5 text-xs leading-[18px] text-muted">
                <Ban className="mt-px size-3.5 shrink-0 text-subtle" aria-hidden />
                <span>
                  <span className="font-semibold text-ink">Not available: </span>
                  {session.unavailable
                    .map((u) => `${u.name_customer} (${u.reason === "out_of_stock" ? "out of stock" : "not sold here"})`)
                    .join(", ")}
                </span>
              </p>
            )}
          </>
        )}
      </div>

      <footer className="m-2 shrink-0 rounded-2xl bg-[#F6F6F9] px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs leading-[18px] text-muted">Total</p>
            <p className="text-2xl font-semibold leading-8 tracking-[-0.01em] text-ink">{rupees(session.total)}</p>
          </div>
          {stage === "shopping" && (
            <button onClick={onSend} disabled={busy || billable.length === 0} className={`${btnPrimary} h-11 pl-4 pr-3.5 text-sm disabled:!opacity-30`}>
              Send to shopkeeper
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" aria-hidden />}
            </button>
          )}
          {packing && (
            <button onClick={onCheckout} disabled={busy || billable.length === 0} className={`${btnPrimary} h-11 pl-4 pr-3.5 text-sm disabled:!opacity-30`}>
              Ask to pay
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" aria-hidden />}
            </button>
          )}
          {stage === "merchant" && !packing && (
            <div className="flex min-w-0 flex-col items-end gap-1 text-right">
              <span className="text-xs leading-[18px] text-muted">Packing on the shopkeeper’s phone</span>
              <button onClick={() => setPackHere(true)} className={`${btnPrimary} h-10 px-4 text-sm`}>
                Pack here instead
              </button>
            </div>
          )}
        </div>
      </footer>
    </section>
  );
}
