"use client";

import { Camera, Loader2, PackagePlus, RefreshCw, X } from "lucide-react";
import { useRef, useState } from "react";
import { merchantApi } from "@/lib/api";
import { downscale } from "@/lib/image";
import { rupees } from "@/lib/languages";
import type { ProductDraft } from "@/lib/types";
import { ProductThumb } from "./ProductThumb";
import { Chips, Field, NumberInput, input } from "./fields";

export type EditableDraft = ProductDraft & { key: string; restock: boolean; error?: string | null };

const SOURCE: Record<ProductDraft["source"], string> = { scan: "Scanned", voice: "Heard", manual: "Typed" };

export function missingFields(d: EditableDraft): string[] {
  const out: string[] = [];
  if (!d.name.trim()) out.push("name");
  if (!d.restock && (d.price === null || d.price <= 0)) out.push("price");
  return out;
}

/** One product the merchant is about to save: everything editable, restock-or-new when it matches the shelf. */
export function DraftCard({
  draft: d,
  categories,
  units,
  onChange,
  onRemove,
  showErrors,
}: {
  draft: EditableDraft;
  categories: string[];
  units: string[];
  onChange: (d: EditableDraft) => void;
  onRemove: () => void;
  showErrors: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof EditableDraft>(k: K, v: EditableDraft[K]) => onChange({ ...d, [k]: v, error: null });
  const missing = showErrors ? missingFields(d) : [];
  const m = d.match;
  const cats = categories.includes(d.category) ? categories : [d.category, ...categories];

  const addPhoto = async (file: File) => {
    setUploading(true);
    try {
      const { image } = await merchantApi.uploadPhoto(await downscale(file, 900));
      set("image", image);
    } catch (e) {
      set("error", (e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <article className="pop-in rounded-[28px] bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => fileRef.current?.click()} className="relative shrink-0" aria-label="Add a photo">
          <ProductThumb sku={m && d.restock ? m.sku : undefined} image={d.image} emoji={d.emoji} size={60} />
          <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-ink text-white ring-2 ring-surface">
            {uploading ? <Loader2 className="size-3 animate-spin" /> : <Camera className="size-3" />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <span className="inline-flex h-5 items-center rounded-full bg-accent-soft px-2 text-[10px] font-bold uppercase tracking-wider text-accent">{SOURCE[d.source]}</span>
          <input
            className="mt-1 w-full bg-transparent text-[17px] font-bold text-ink outline-none placeholder:text-subtle aria-[invalid=true]:placeholder:text-bad"
            value={d.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Product name"
            aria-label="Product name"
            aria-invalid={missing.includes("name")}
          />
          <input
            className="w-full bg-transparent text-[13px] text-muted outline-none placeholder:text-subtle"
            value={d.pack}
            onChange={(e) => set("pack", e.target.value)}
            placeholder="Pack size, e.g. 500 g"
            aria-label="Pack size"
          />
        </div>
        <button type="button" onClick={onRemove} aria-label="Remove" className="press grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
          <X className="size-4" />
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void addPhoto(f);
        }}
      />

      {m && (
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1" role="radiogroup" aria-label="Already on your shelf">
          {[
            { on: true, icon: RefreshCw, label: "Restock", sub: `${m.name}${m.pack ? ` ${m.pack}` : ""} · ${m.stock} left` },
            { on: false, icon: PackagePlus, label: "Add as new", sub: "A different product" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={d.restock === o.on}
              onClick={() => onChange({ ...d, restock: o.on, price: d.price ?? (o.on ? m.price : null), error: null })}
              className={`press rounded-xl px-3 py-2 text-left ${d.restock === o.on ? "bg-surface shadow-sm" : ""}`}
            >
              <span className={`flex items-center gap-1.5 text-[13px] font-semibold ${d.restock === o.on ? "text-ink" : "text-muted"}`}>
                <o.icon className="size-3.5" /> {o.label}
              </span>
              <span className="block truncate text-[11px] text-muted">{o.sub}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label={`Price / ${d.unit}`} error={missing.includes("price") ? "Required" : null} hint={d.restock && m ? `Now ${rupees(m.price)}` : undefined}>
          <NumberInput value={d.price} onChange={(v) => set("price", v)} prefix="₹" placeholder={d.restock && m ? String(m.price) : "0"} invalid={missing.includes("price")} label="Price" />
        </Field>
        <Field label={d.restock ? "Add to stock" : "In stock"}>
          <NumberInput value={d.stock} onChange={(v) => set("stock", v)} suffix={d.unit} placeholder="0" label="Quantity" />
        </Field>
      </div>

      {!d.restock && (
        <>
          <div className="mt-3">
            <p className="mb-1.5 text-[13px] font-semibold text-ink">Sold by</p>
            <Chips wrap={false} value={d.unit} onChange={(v) => set("unit", v)} options={units.map((u) => ({ value: u, label: u }))} />
          </div>
          <div className="mt-3">
            <p className="mb-1.5 text-[13px] font-semibold text-ink">Category</p>
            <Chips wrap={false} value={d.category} onChange={(v) => set("category", v)} options={cats.map((c) => ({ value: c, label: c }))} />
          </div>
          <Field label="Emoji" className="mt-3 w-28">
            <input className={`${input} text-center text-xl`} value={d.emoji} onChange={(e) => set("emoji", e.target.value.slice(0, 4))} aria-label="Emoji" />
          </Field>
        </>
      )}

      {d.error && <p className="mt-3 rounded-2xl bg-bad-soft px-3 py-2 text-[13px] text-bad">{d.error}</p>}
    </article>
  );
}
