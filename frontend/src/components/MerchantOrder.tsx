"use client";

import { ArrowRight, Check, Loader2 } from "lucide-react";
import Image from "next/image";
import { btnPrimary } from "@/components/ui";
import { imageUrl } from "@/lib/api";
import { lang, rupees } from "@/lib/languages";
import { PRODUCT_PHOTOS, productPhoto } from "@/lib/productPhotos";
import type { Line, LineStatus, SessionState } from "@/lib/types";

/**
 * The order in the shopkeeper's language, with a photo of each item so it's easy to pick off the shelf.
 * One big tick per line marks it packed; "Out" is the rarer, smaller action.
 */
export function MerchantOrder({
  session,
  onUpdate,
  onCheckout,
  busy,
  className = "",
}: {
  session: SessionState;
  onUpdate: (sku: string, status: LineStatus) => void;
  onCheckout: () => void;
  busy?: boolean;
  className?: string;
}) {
  const M = lang(session.merchant_lang);
  const stage = session.stage;
  const editable = stage === "merchant";
  const items = session.items;
  const packed = items.filter((i) => i.status === "packed").length;
  const done = items.filter((i) => i.status !== "pending").length;
  const billable = items.filter((i) => i.status !== "out_of_stock");

  return (
    <section
      aria-label="Order to pack"
      className={`flex min-h-0 flex-col rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--line),0_24px_48px_-32px_rgba(11,29,58,.25)] ${className}`}
    >
      <header className="shrink-0 px-5 pb-2 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold leading-6 text-ink">
            {stage === "shopping" ? "Customer is choosing" : "Pack this order"}
          </h2>
          {items.length > 0 && (
            <span className="text-[13px] tabular-nums text-muted">
              {packed} of {items.length} packed
            </span>
          )}
        </div>
        {items.length > 0 && (
          <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-good transition-[width] duration-300"
              style={{ width: `${(done / items.length) * 100}%` }}
            />
          </div>
        )}
      </header>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-ink">Nothing to pack yet</p>
            <p className="mt-1 text-[13px] text-muted">Items appear here as the customer asks for them</p>
          </div>
        ) : (
          <ul className="px-2">
            {items.map((it, i) => (
              <Row key={it.sku} it={it} first={i === 0} editable={editable} onUpdate={onUpdate} />
            ))}
          </ul>
        )}
      </div>

      <footer className="m-2 flex shrink-0 items-center justify-between gap-3 rounded-2xl bg-[#F6F6F9] px-4 py-3.5">
        <div>
          <p lang={M.code} className="text-xs leading-[18px] text-muted">
            {M.labels.total}
          </p>
          <p className="text-2xl font-semibold leading-8 tracking-[-0.01em] text-ink">{rupees(session.total)}</p>
        </div>
        {stage === "merchant" && (
          <button
            onClick={onCheckout}
            disabled={busy || billable.length === 0}
            className={`${btnPrimary} h-11 pl-4 pr-3.5 text-sm disabled:!opacity-30`}
          >
            Ask customer to pay
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" aria-hidden />}
          </button>
        )}
        {stage === "shopping" && <Note tone="off">Still choosing</Note>}
        {stage === "payment" && <Note tone="warn">Waiting for payment</Note>}
        {stage === "paid" && (
          <span className="inline-flex h-10 items-center gap-2 rounded-full bg-good-soft px-4 text-sm font-semibold text-good">
            <Check className="size-4" strokeWidth={2.6} aria-hidden /> Paid
          </span>
        )}
      </footer>
    </section>
  );
}

function Row({
  it,
  first,
  editable,
  onUpdate,
}: {
  it: Line;
  first: boolean;
  editable: boolean;
  onUpdate: (sku: string, status: LineStatus) => void;
}) {
  const out = it.status === "out_of_stock";
  const packed = it.status === "packed";
  const src = productPhoto(it.sku) ?? imageUrl(it.image);
  const fit = PRODUCT_PHOTOS[it.sku]?.fit ?? "cover";

  return (
    <li className={`rounded-2xl px-3 transition-colors ${packed ? "my-1 bg-good-soft/60" : ""}`}>
      <div className={`flex items-center gap-3 py-3 ${first || packed ? "" : "border-t border-line"}`}>
        <span className={`relative size-12 shrink-0 overflow-hidden rounded-xl ${fit === "contain" ? "bg-[#F6F6F9]" : "bg-surface-2"}`}>
          {src ? (
            <Image
              src={src}
              alt=""
              fill
              unoptimized
              sizes="48px"
              className={`${fit === "contain" ? "object-contain p-1 mix-blend-multiply" : "object-cover"} ${out ? "opacity-40 grayscale" : ""}`}
            />
          ) : (
            <span className="grid h-full place-items-center text-2xl">{it.emoji}</span>
          )}
        </span>

        <div className={`min-w-0 flex-1 ${out ? "opacity-50" : ""}`}>
          <p className="truncate text-base font-semibold leading-6 text-ink">
            <span className={out ? "line-through" : ""}>{it.name_merchant}</span>
            <span className="ml-2 font-semibold text-accent">{it.qty_merchant}</span>
          </p>
          <p className="truncate text-xs leading-[18px] text-muted">
            {out ? "Out of stock · removed from bill" : `${it.name} · ${it.qty_en} · ${rupees(it.line_total)}`}
          </p>
        </div>

        {editable ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={() => onUpdate(it.sku, out ? "pending" : "out_of_stock")}
              aria-pressed={out}
              aria-label={`Mark ${it.name} out of stock`}
              className={`press h-9 rounded-full px-3 text-xs font-semibold ${
                out ? "bg-bad-soft text-bad" : "text-muted active:bg-surface-2"
              }`}
            >
              {out ? "Undo" : "Out"}
            </button>
            {!out && (
              <button
                onClick={() => onUpdate(it.sku, packed ? "pending" : "packed")}
                aria-pressed={packed}
                aria-label={`Mark ${it.name} packed`}
                className={`press grid size-11 place-items-center rounded-full transition-colors ${
                  packed ? "bg-good text-white" : "bg-surface text-subtle shadow-[inset_0_0_0_1.5px_var(--line-strong)]"
                }`}
              >
                <Check className="size-5" strokeWidth={2.6} />
              </button>
            )}
          </div>
        ) : (
          packed && <Check className="size-5 shrink-0 text-good" strokeWidth={2.6} aria-label="Packed" />
        )}
      </div>
    </li>
  );
}

function Note({ tone, children }: { tone: "off" | "warn"; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-semibold ${tone === "warn" ? "text-warn" : "text-muted"}`}>
      <span className="pdot" data-tone={tone} aria-hidden />
      {children}
    </span>
  );
}
