"use client";

import { Loader2, Minus, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BottomSheet } from "@/components/shop/BottomSheet";
import { ProductThumb } from "@/components/shop/ProductThumb";
import { ShopScreen } from "@/components/shop/ShopScreen";
import { Chips, Field, NumberInput, input, primaryBtn } from "@/components/shop/fields";
import { merchantApi } from "@/lib/api";
import { rupees } from "@/lib/languages";
import type { InventoryItem } from "@/lib/types";
import { useRequireOnboarded } from "@/lib/useMerchant";

const LOW = 5;
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
const isLow = (i: InventoryItem) => i.in_stock && i.stock <= LOW;
type Filter = "all" | "low" | "out" | `cat:${string}`;

export default function InventoryPage() {
  const { merchant } = useRequireOnboarded();
  const lang = merchant?.profile?.merchant_lang;
  const [items, setItems] = useState<InventoryItem[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [units, setUnits] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<InventoryItem | null>(null);

  const load = useCallback(() => {
    if (!lang) return;
    merchantApi
      .inventory(lang)
      .then((d) => {
        setItems(d.items);
        setCategories(d.categories);
        setUnits(d.units);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [lang]);
  useEffect(load, [load]);

  const replace = (item: InventoryItem) => setItems((xs) => xs?.map((x) => (x.sku === item.sku ? item : x)) ?? null);

  const step = async (item: InventoryItem, delta: number) => {
    replace({ ...item, stock: Math.max(0, item.stock + delta), in_stock: item.stock + delta > 0 });
    try {
      replace((await merchantApi.changeStock(item.sku, delta)).item);
    } catch {
      replace(item);
    }
  };

  const all = useMemo(() => items ?? [], [items]);
  const counts = { low: all.filter(isLow).length, out: all.filter((i) => !i.in_stock).length };
  const usedCategories = categories.filter((c) => all.some((i) => i.category === c));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((i) => {
      if (q) return [i.name, i.local_name, i.sku, ...Object.values(i.names), ...i.aliases].some((n) => n.toLowerCase().includes(q));
      if (filter === "low") return isLow(i);
      if (filter === "out") return !i.in_stock;
      if (filter.startsWith("cat:")) return i.category === filter.slice(4);
      return true;
    });
  }, [all, query, filter]);
  const worth = all.reduce((sum, i) => sum + i.price * i.stock, 0);

  return (
    <ShopScreen title="Inventory" subtitle={merchant?.profile?.terminal.terminal_name}>
      {/* summary */}
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Products" value={all.length} on={filter === "all" && !query} onClick={() => setFilter("all")} />
        <Stat label="Running low" value={counts.low} tone="warn" on={filter === "low"} onClick={() => setFilter("low")} />
        <Stat label="Out of stock" value={counts.out} tone="bad" on={filter === "out"} onClick={() => setFilter("out")} />
      </div>
      {all.length > 0 && <p className="mt-2 px-1 text-xs text-muted">Stock worth {rupees(Math.round(worth))} at selling price</p>}

      {/* search */}
      <label className="mt-4 flex h-12 items-center gap-2 rounded-2xl bg-surface px-4 shadow-[inset_0_0_0_1px_var(--line)] focus-within:shadow-[inset_0_0_0_2px_var(--accent)]">
        <Search className="size-4 shrink-0 text-subtle" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search in any language"
          aria-label="Search products"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-subtle"
        />
        {query && (
          <button onClick={() => setQuery("")} aria-label="Clear search" className="press grid size-8 place-items-center rounded-full text-muted">
            <X className="size-4" />
          </button>
        )}
      </label>

      {/* categories */}
      {!query && usedCategories.length > 0 && (
        <div className="mt-3">
          <Chips<Filter>
            wrap={false}
            value={filter}
            onChange={setFilter}
            options={[{ value: "all", label: "All" }, ...usedCategories.map((c) => ({ value: `cat:${c}` as Filter, label: c }))]}
          />
        </div>
      )}

      {/* list */}
      <div className="mt-4">
        {error && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
        {!items && !error && (
          <div className="grid place-items-center py-16">
            <Loader2 className="size-6 animate-spin text-muted" />
          </div>
        )}
        {items && all.length === 0 && (
          <div className="rounded-3xl bg-surface px-6 py-10 text-center shadow-card">
            <p className="text-[15px] font-semibold text-ink">Your shelf is empty</p>
            <p className="mt-1 text-sm text-muted">Scan a pack or say what you sell.</p>
            <Link href="/shop/add" className={`${primaryBtn} mt-5`}>
              <Plus className="size-4" /> Add products
            </Link>
          </div>
        )}
        {items && all.length > 0 && shown.length === 0 && <p className="py-10 text-center text-sm text-muted">Nothing here.</p>}
        <ul className="space-y-2">
          {shown.map((i) => (
            <Row key={i.sku} item={i} onOpen={() => setEditing(i)} onStep={(d) => step(i, d)} />
          ))}
        </ul>
      </div>

      {editing && (
        <EditSheet
          key={editing.sku}
          item={editing}
        categories={categories}
        units={units}
        onClose={() => setEditing(null)}
        onSaved={(item) => {
          replace(item);
          setEditing(null);
        }}
        onDeleted={(sku) => {
          setItems((xs) => xs?.filter((x) => x.sku !== sku) ?? null);
          setEditing(null);
        }}
        />
      )}
    </ShopScreen>
  );
}

function Stat({ label, value, tone, on, onClick }: { label: string; value: number; tone?: "warn" | "bad"; on: boolean; onClick: () => void }) {
  const color = tone === "warn" && value ? "text-warn" : tone === "bad" && value ? "text-bad" : "text-ink";
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`press rounded-2xl px-3 py-2.5 text-left ${on ? "bg-surface shadow-[inset_0_0_0_2px_var(--ink)]" : "bg-surface shadow-card"}`}
    >
      <span className={`block text-xl font-bold tabular-nums ${color}`}>{value}</span>
      <span className="block truncate text-[11px] font-medium text-muted">{label}</span>
    </button>
  );
}

function Row({ item: i, onOpen, onStep }: { item: InventoryItem; onOpen: () => void; onStep: (delta: number) => void }) {
  const out = !i.in_stock;
  const low = isLow(i);
  return (
    <li className="flex items-center gap-3 rounded-3xl bg-surface p-2.5 pr-2 shadow-card">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <ProductThumb sku={i.sku} image={i.image} emoji={i.emoji} dim={out} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold leading-tight text-ink">{i.local_name}</span>
          <span className="block truncate text-xs text-muted">
            {i.local_name !== i.name ? i.name : i.category}
            {i.pack ? ` · ${i.pack}` : ""}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[13px]">
            <span className="font-semibold text-ink">{rupees(i.price)}</span>
            <span className="text-muted">/ {i.unit_local}</span>
            {(out || low) && (
              <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${out ? "bg-bad text-white" : "bg-warn-soft text-warn"}`}>
                {out ? "OUT" : "LOW"}
              </span>
            )}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center rounded-full bg-surface-2 p-0.5">
        <button onClick={() => onStep(-1)} disabled={out} aria-label={`One less ${i.name}`} className="press grid size-9 place-items-center rounded-full text-ink active:bg-surface-3 disabled:opacity-30">
          <Minus className="size-4" />
        </button>
        <span className={`min-w-9 text-center text-[15px] font-bold tabular-nums ${out ? "text-bad" : low ? "text-warn" : "text-ink"}`}>{fmt(i.stock)}</span>
        <button onClick={() => onStep(1)} aria-label={`One more ${i.name}`} className="press grid size-9 place-items-center rounded-full bg-surface text-ink shadow-sm">
          <Plus className="size-4" />
        </button>
      </div>
    </li>
  );
}

function EditSheet({
  item,
  categories,
  units,
  onClose,
  onSaved,
  onDeleted,
}: {
  item: InventoryItem;
  categories: string[];
  units: string[];
  onClose: () => void;
  onSaved: (item: InventoryItem) => void;
  onDeleted: (sku: string) => void;
}) {
  const [draft, setDraft] = useState<InventoryItem>(item);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof InventoryItem>(k: K, v: InventoryItem[K]) => setDraft({ ...draft, [k]: v });

  const save = async () => {
    if (!draft.name.trim()) return setError("Name is required.");
    setBusy("save");
    setError(null);
    try {
      const { item: saved } = await merchantApi.updateProduct(item.sku, {
        name: draft.name,
        price: draft.price,
        stock: draft.stock,
        unit: draft.unit,
        category: draft.category,
        pack: draft.pack,
      });
      onSaved(saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    setBusy("delete");
    try {
      await merchantApi.deleteProduct(item.sku);
      onDeleted(item.sku);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-3">
          <ProductThumb sku={item.sku} image={item.image} emoji={item.emoji} size={40} />
          <span className="min-w-0">
            <span className="block truncate text-[17px] leading-tight">{item.local_name}</span>
            <span className="block font-mono text-[11px] font-normal text-muted">{item.sku}</span>
          </span>
        </span>
      }
      footer={
        <div className="flex gap-2">
          <button
            onClick={remove}
            disabled={!!busy}
            className={`press grid h-13 shrink-0 place-items-center rounded-full px-4 text-sm font-semibold ${confirmDelete ? "bg-bad text-white" : "bg-bad-soft text-bad"}`}
            aria-label="Delete product"
          >
            {busy === "delete" ? <Loader2 className="size-4 animate-spin" /> : confirmDelete ? "Delete?" : <Trash2 className="size-5" />}
          </button>
          <button onClick={save} disabled={!!busy} className={primaryBtn}>
            {busy === "save" && <Loader2 className="size-4 animate-spin" />} Save
          </button>
        </div>
      }
    >
      <div className="space-y-4 pt-2">
        <Field label="Name (English)" hint="Names in other languages update automatically when you rename.">
          <input className={input} value={draft.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Price per ${draft.unit}`}>
            <NumberInput value={draft.price} onChange={(v) => set("price", v ?? 0)} prefix="₹" label="Price" />
          </Field>
          <Field label="In stock">
            <NumberInput value={draft.stock} onChange={(v) => set("stock", v ?? 0)} suffix={draft.unit} label="Stock" />
          </Field>
        </div>
        <Field label="Pack size">
          <input className={input} value={draft.pack} onChange={(e) => set("pack", e.target.value)} placeholder="e.g. 500 g, 1 L" />
        </Field>
        <Field group label="Sold by">
          <Chips value={draft.unit} onChange={(v) => set("unit", v)} options={units.map((u) => ({ value: u, label: u }))} />
        </Field>
        <Field group label="Category">
          <Chips value={draft.category} onChange={(v) => set("category", v)} options={categories.map((c) => ({ value: c, label: c }))} />
        </Field>
        {Object.keys(item.names).length > 0 && (
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink">Customers can ask for it as</p>
            <p className="text-[13px] leading-relaxed text-muted">{[...Object.values(item.names), ...item.aliases.slice(0, 8)].join(" · ")}</p>
          </div>
        )}
        {error && <p className="rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      </div>
    </BottomSheet>
  );
}
