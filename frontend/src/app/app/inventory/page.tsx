"use client";

import {
  AlertTriangle,
  Apple,
  Candy,
  Carrot,
  CircleSlash,
  Cookie,
  CupSoda,
  Flame,
  LayoutGrid,
  Milk,
  Search,
  SprayCan,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { LangSelect } from "@/components/LangSelect";
import { Sheet } from "@/components/Sheet";
import { TopBar } from "@/components/TopBar";
import { api, imageUrl } from "@/lib/api";
import { rupees } from "@/lib/languages";
import { PRODUCT_PHOTOS, productPhoto } from "@/lib/productPhotos";
import type { InventoryItem } from "@/lib/types";
import { usePersistent } from "@/lib/usePersistent";

const SHELF_ICON: Record<string, LucideIcon> = {
  Vegetables: Carrot,
  Fruits: Apple,
  Staples: Wheat,
  Dairy: Milk,
  Snacks: Cookie,
  Beverages: CupSoda,
  Chocolates: Candy,
  Household: SprayCan,
  Spices: Flame,
};

const LOW = 5;
type Filter = { kind: "all" } | { kind: "shelf"; name: string } | { kind: "low" } | { kind: "out" };
const isLow = (i: InventoryItem) => i.in_stock && i.stock <= LOW;
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function InventoryPage() {
  const [langCode, setLangCode] = usePersistent("tp.inventoryLang", "hi-IN");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [credits, setCredits] = useState(false);

  useEffect(() => {
    api
      .inventory(langCode)
      .then((d) => {
        setItems(d.items);
        setCategories(d.categories);
        setError(null);
      })
      .catch(() => setError("Backend not reachable on :8000"));
  }, [langCode]);

  const lowCount = items.filter(isLow).length;
  const outCount = items.filter((i) => !i.in_stock).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (q) return [i.name, i.local_name, ...Object.values(i.names), ...i.aliases].some((n) => n.toLowerCase().includes(q));
      if (filter.kind === "shelf") return i.category === filter.name;
      if (filter.kind === "low") return isLow(i);
      if (filter.kind === "out") return !i.in_stock;
      return true;
    });
  }, [items, filter, query]);

  const heading = query.trim()
    ? `Results for “${query.trim()}”`
    : filter.kind === "shelf"
      ? filter.name
      : filter.kind === "low"
        ? "Running low"
        : filter.kind === "out"
          ? "Out of stock"
          : "All items";
  const pick = (f: Filter) => {
    setQuery("");
    setFilter(f);
  };
  const active = (f: Filter) =>
    !query.trim() && f.kind === filter.kind && (f.kind !== "shelf" || (filter.kind === "shelf" && filter.name === f.name));

  return (
    <>
      {/* A plain surface: the light columns behind other screens fight with a grid of photos */}
      <div className="pointer-events-none absolute inset-0 -z-[1] bg-[#F5F5F8]" aria-hidden />
      <TopBar
        center={
          <label className="flex h-11 w-full max-w-[360px] items-center gap-2 rounded-full bg-surface pl-4 pr-1 shadow-[inset_0_0_0_1px_var(--line)] focus-within:shadow-[inset_0_0_0_2px_var(--accent)]">
            <Search className="size-4 shrink-0 text-subtle" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tamatar, thakkali, ಈರುಳ್ಳಿ…"
              aria-label="Search items"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
            />
            {query && (
              <button onClick={() => setQuery("")} className="press grid size-9 place-items-center rounded-full text-muted active:bg-surface-2" aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </label>
        }
        actions={<LangSelect label="Show in" value={langCode} onChange={setLangCode} />}
      />

      <div className="flex min-h-0 flex-1 gap-6 px-8 pb-5">
        {/* ------------------------------------------------ shelves */}
        <nav aria-label="Shelves" className="scroll-thin flex w-[188px] shrink-0 flex-col overflow-y-auto">
          <RailItem icon={LayoutGrid} label="All items" count={items.length} on={active({ kind: "all" })} onClick={() => pick({ kind: "all" })} />
          {categories.map((c) => (
            <RailItem
              key={c}
              icon={SHELF_ICON[c] ?? LayoutGrid}
              label={c}
              count={items.filter((i) => i.category === c).length}
              on={active({ kind: "shelf", name: c })}
              onClick={() => pick({ kind: "shelf", name: c })}
            />
          ))}
          <p className="mb-1 mt-3 px-3 text-xs font-semibold text-subtle">Needs attention</p>
          <RailItem icon={AlertTriangle} label="Running low" count={lowCount} tone="warn" on={active({ kind: "low" })} onClick={() => pick({ kind: "low" })} />
          <RailItem icon={CircleSlash} label="Out of stock" count={outCount} tone="bad" on={active({ kind: "out" })} onClick={() => pick({ kind: "out" })} />
          <button onClick={() => setCredits(true)} className="mt-auto px-3 pt-3 text-left text-xs text-subtle underline-offset-2 active:underline">
            Photo credits
          </button>
        </nav>

        {/* ------------------------------------------------ items */}
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-baseline justify-between">
            <h1 className="text-lg font-semibold text-ink">{heading}</h1>
            <span className="text-[13px] text-muted">{shown.length === 1 ? "1 item" : `${shown.length} items`}</span>
          </div>

          <div className="scroll-thin -mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
            {error && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
            {!error && items.length > 0 && shown.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-[15px] font-semibold text-ink">Nothing here</p>
                <p className="mt-1 text-[13px] text-muted">{query ? "Try the name in another language." : "All good on this shelf."}</p>
              </div>
            )}
            <ul className="grid grid-cols-4 gap-3 pb-1">
              {shown.map((i) => (
                <ItemCard key={i.sku} item={i} />
              ))}
            </ul>
          </div>
        </main>
      </div>

      <Sheet open={credits} onClose={() => setCredits(false)} side="right" width={440} title="Photo credits">
        <p className="text-[13px] text-muted">
          Packaged goods are from Open Food Facts, fresh produce and staples from Wikimedia Commons, each under the licence shown.
        </p>
        <ul className="mt-4 divide-y divide-line">
          {items.map((i) => {
            const c = PRODUCT_PHOTOS[i.sku];
            if (!c) return null;
            return (
              <li key={i.sku} className="py-2.5 text-[13px] leading-5">
                <a href={c.source} target="_blank" rel="noreferrer" className="font-semibold text-ink underline-offset-2 hover:underline">
                  {i.name}
                </a>
                <span className="block truncate text-muted">
                  {c.author} · {c.license}
                </span>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}

function RailItem({
  icon: Icon,
  label,
  count,
  on,
  onClick,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  count: number;
  on: boolean;
  onClick: () => void;
  tone?: "warn" | "bad";
}) {
  const toneText = tone === "warn" ? "text-warn" : tone === "bad" ? "text-bad" : "text-subtle";
  return (
    <button
      onClick={onClick}
      aria-current={on ? "true" : undefined}
      className={`press flex h-9 shrink-0 items-center gap-2.5 rounded-xl px-3 text-left text-sm ${
        on ? "bg-surface font-semibold text-ink shadow-[0_0_0_1px_var(--line),0_4px_12px_-8px_rgba(11,29,58,.25)]" : "font-medium text-muted active:bg-white/60"
      }`}
    >
      <Icon className={`size-4 shrink-0 ${on ? "text-accent" : toneText}`} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={`text-xs tabular-nums ${tone && count > 0 ? `font-semibold ${toneText}` : "text-subtle"}`}>{count}</span>
    </button>
  );
}

function ItemCard({ item: i }: { item: InventoryItem }) {
  const src = productPhoto(i.sku) ?? imageUrl(i.image);
  const fit = PRODUCT_PHOTOS[i.sku]?.fit ?? "cover";
  const out = !i.in_stock;
  const low = isLow(i);
  return (
    <li className="flex flex-col rounded-2xl bg-surface p-2 shadow-[0_0_0_1px_var(--line),0_8px_20px_-16px_rgba(11,29,58,.3)]">
      <div className={`relative aspect-[4/3] overflow-hidden rounded-xl ${fit === "contain" ? "bg-[#F6F6F9]" : "bg-surface-2"}`}>
        {src ? (
          <Image
            src={src}
            alt=""
            fill
            unoptimized
            sizes="180px"
            className={`${fit === "contain" ? "object-contain p-1.5 mix-blend-multiply" : "object-cover"} ${out ? "opacity-45 grayscale" : ""}`}
          />
        ) : (
          <span className="grid h-full place-items-center text-4xl">{i.emoji}</span>
        )}
        {(out || low) && (
          <span
            className={`absolute left-2 top-2 inline-flex h-6 items-center rounded-full px-2 text-[11px] font-semibold ${
              out ? "bg-bad text-white" : "bg-[#FFF3E3] text-warn shadow-[0_0_0_1px_rgba(166,94,11,.15)]"
            }`}
          >
            {out ? "Out of stock" : `Only ${fmt(i.stock)} left`}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col px-1 pb-0.5 pt-2">
        <p className="truncate text-sm font-semibold leading-5 text-ink">{i.local_name}</p>
        <p className="truncate text-xs leading-[18px] text-muted">
          {i.name}
          {i.pack ? ` · ${i.pack}` : ""}
        </p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-semibold text-ink">
            {rupees(i.price)}
            <span className="font-normal text-muted"> / {i.unit_local}</span>
          </p>
          {!out && !low && <span className="shrink-0 text-xs tabular-nums text-subtle">{fmt(i.stock)} left</span>}
        </div>
      </div>
    </li>
  );
}
