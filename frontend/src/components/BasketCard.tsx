"use client";

import { Ban, Loader2, Send, ShoppingBasket } from "lucide-react";
import Image from "next/image";
import { btnPrimary } from "@/components/ui";
import { imageUrl } from "@/lib/api";
import { lang, rupees } from "@/lib/languages";
import { PRODUCT_PHOTOS, productPhoto } from "@/lib/productPhotos";
import type { SessionState } from "@/lib/types";

const STAGE_NOTE: Record<string, { text: string; tone: string }> = {
  merchant: { text: "Shopkeeper is packing", tone: "bg-warn-soft text-warn" },
  payment: { text: "Awaiting payment", tone: "bg-warn-soft text-warn" },
  paid: { text: "Paid ✓", tone: "bg-good-soft text-good" },
  cancelled: { text: "Cancelled", tone: "bg-surface-2 text-muted" },
};

/** The customer's basket, in the customer's language. Fills its column; only the list scrolls. */
export function BasketCard({
  session,
  onSend,
  sending,
  className = "",
}: {
  session: SessionState | null;
  onSend?: () => void;
  sending?: boolean;
  className?: string;
}) {
  const L = lang(session?.customer_lang);
  const items = session?.items ?? [];
  const unavailable = session?.unavailable ?? [];
  const canSend = session?.stage === "shopping" && (session?.item_count ?? 0) > 0;
  const note = session ? STAGE_NOTE[session.stage] : undefined;

  return (
    <section
      className={`relative flex min-h-0 flex-col overflow-hidden rounded-[22px] border border-white/90 bg-white/60 shadow-card ${className}`}
    >
      <header className="wash flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-ink shadow-[0_1px_2px_rgba(16,24,40,.06)]">
            <ShoppingBasket className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-medium leading-tight text-ink">{L.labels.basket}</p>
            {L.code !== "en-IN" && <p className="text-xs text-muted">Your basket</p>}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-surface px-3 py-1 text-sm text-foreground shadow-[0_1px_2px_rgba(16,24,40,.05)]">
          {session?.item_count ?? 0} {L.labels.items}
        </span>
      </header>

      <ul className="scroll-thin min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-1">
        {items.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line-strong bg-white/50 px-4 py-6 text-center">
            <p className="text-[15px] text-muted">Items you ask for appear here, in your language.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {["2 kilo tamatar", "இரண்டு கிலோ தக்காளி", "ಒಂದು ಹಾಲು"].map((ex) => (
                <span key={ex} className="rounded-full bg-surface px-3 py-1 text-sm text-foreground shadow-[0_1px_2px_rgba(16,24,40,.05)]">
                  “{ex}”
                </span>
              ))}
            </div>
          </li>
        )}
        {items.map((it) => {
          const out = it.status === "out_of_stock";
          const src = productPhoto(it.sku) ?? imageUrl(it.image);
          const fit = PRODUCT_PHOTOS[it.sku]?.fit ?? "cover";
          return (
            <li
              key={it.sku}
              className={`fade-up flex items-center gap-3 rounded-2xl bg-surface p-2 shadow-[0_1px_2px_rgba(16,24,40,.05),0_4px_12px_-6px_rgba(36,48,110,.12)] ${out ? "opacity-55" : ""}`}
            >
              <span
                className={`relative size-11 shrink-0 overflow-hidden rounded-xl ${fit === "contain" ? "bg-[#F6F6F9]" : "bg-surface-2"}`}
              >
                {src ? (
                  <Image
                    src={src}
                    alt=""
                    fill
                    unoptimized
                    sizes="44px"
                    className={`${fit === "contain" ? "object-contain p-0.5 mix-blend-multiply" : "object-cover"} ${out ? "opacity-40 grayscale" : ""}`}
                  />
                ) : (
                  <span className="grid h-full place-items-center text-2xl">{it.emoji}</span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-base font-medium leading-tight text-ink ${out ? "line-through" : ""}`}>{it.name_customer}</p>
                <p className="truncate text-[13px] text-muted">
                  {it.name}
                  {it.pack ? ` · ${it.pack}` : ""} · {rupees(it.price)}/{it.unit}
                </p>
              </div>
              <div className="shrink-0 pr-1 text-right">
                <p className="text-base font-semibold leading-tight text-ink">{out ? "—" : rupees(it.line_total)}</p>
                <p className="text-[13px] text-muted">{out ? "Out of stock" : it.qty_customer}</p>
              </div>
            </li>
          );
        })}

        {unavailable.length > 0 && (
          <li className="rounded-2xl bg-bad-soft/70 p-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-bad">
              <Ban className="size-4" aria-hidden /> Not available
            </p>
            <div className="flex flex-wrap gap-1.5">
              {unavailable.map((u) => (
                <span key={`${u.sku ?? u.query}`} className="rounded-full bg-surface px-2.5 py-1 text-[13px] text-foreground">
                  {u.emoji} {u.name_customer}
                  <span className="text-muted"> · {u.reason === "out_of_stock" ? "out of stock" : "not sold here"}</span>
                </span>
              ))}
            </div>
          </li>
        )}
      </ul>

      <footer className="mx-3 mb-3 mt-2 shrink-0 space-y-2.5 border-t border-line pt-3">
        <div className="flex items-end justify-between gap-3 px-1">
          <p className="text-sm text-muted">{L.labels.total}</p>
          <p className="text-[32px] font-medium leading-none tracking-tight text-ink">{rupees(session?.total ?? 0)}</p>
        </div>
        {canSend && onSend && (
          <button onClick={onSend} disabled={sending} className={`${btnPrimary} h-14 w-full text-base`}>
            {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
            Done · send to shopkeeper
          </button>
        )}
        {note && <p className={`rounded-full py-2 text-center text-sm font-medium ${note.tone}`}>{note.text}</p>}
      </footer>
    </section>
  );
}
