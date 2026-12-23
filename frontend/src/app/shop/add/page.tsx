"use client";

import { Check, Keyboard, Loader2, Mic, PenLine, Plus, ScanLine, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CounterCapture } from "@/components/shop/CounterCapture";
import { DraftCard, type EditableDraft, missingFields } from "@/components/shop/DraftCard";
import { ProductThumb } from "@/components/shop/ProductThumb";
import { ScanCapture } from "@/components/shop/ScanCapture";
import { ShopScreen } from "@/components/shop/ShopScreen";
import { VoiceCapture } from "@/components/shop/VoiceCapture";
import { Chips, input, primaryBtn, secondaryBtn } from "@/components/shop/fields";
import { merchantApi } from "@/lib/api";
import { rupees } from "@/lib/languages";
import type { InventoryItem, ProductDraft } from "@/lib/types";
import { useRequireOnboarded } from "@/lib/useMerchant";

type Mode = "scan" | "voice" | "type";
type Saved = { action: "created" | "restocked"; item: InventoryItem };

const MODES: { value: Mode; label: string; icon: typeof ScanLine }[] = [
  { value: "scan", label: "Scan", icon: ScanLine },
  { value: "voice", label: "Speak", icon: Mic },
  { value: "type", label: "Type", icon: Keyboard },
];

const FALLBACK_UNITS = ["kg", "packet", "piece", "bottle", "dozen", "bunch", "litre"];
let seq = 0;
const editable = (d: ProductDraft): EditableDraft => ({ ...d, key: `d${++seq}`, restock: !!d.match, price: d.price ?? (d.match ? d.match.price : null) });
const blank = (): EditableDraft =>
  editable({ name: "", pack: "", category: "Other", unit: "piece", price: null, stock: null, emoji: "📦", aliases: [], source: "manual", match: null });

export default function AddProductPage() {
  const { merchant } = useRequireOnboarded();
  const lang = merchant?.profile?.merchant_lang;
  const [mode, setMode] = useState<Mode>("scan");
  const hasCounterCamera = !!merchant?.integrations.camera;
  const [scanWith, setScanWith] = useState<"counter" | "device">("counter");
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [units, setUnits] = useState<string[]>(FALLBACK_UNITS);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [capturing, setCapturing] = useState(false); // back on the scanner with drafts kept

  useEffect(() => {
    if (!lang) return;
    merchantApi
      .inventory(lang)
      .then((d) => {
        setCategories(d.categories);
        setUnits(d.units);
      })
      .catch(() => {});
  }, [lang]);

  const addDrafts = useCallback((ds: ProductDraft[]) => {
    setDrafts((cur) => [...cur, ...ds.map(editable)]);
    setCapturing(false);
  }, []);
  const update = (key: string, d: EditableDraft) => setDrafts((cur) => cur.map((x) => (x.key === key ? d : x)));
  const remove = (key: string) => setDrafts((cur) => cur.filter((x) => x.key !== key));

  const saveAll = async () => {
    if (drafts.some((d) => missingFields(d).length)) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    const done: Saved[] = [];
    const left: EditableDraft[] = [];
    for (const d of drafts) {
      try {
        const res = await merchantApi.addProduct({
          name: d.name.trim(),
          category: d.category,
          unit: d.restock && d.match ? d.match.unit : d.unit,
          price: d.price ?? d.match?.price ?? 0,
          stock: d.stock ?? 0,
          pack: d.pack,
          emoji: d.emoji,
          aliases: d.aliases,
          image: d.image ?? "",
          barcode: d.barcode ?? "",
          restock_sku: d.restock && d.match ? d.match.sku : null,
        });
        done.push(res);
      } catch (e) {
        left.push({ ...d, error: (e as Error).message });
      }
    }
    setSaving(false);
    setDrafts(left);
    if (done.length) setSaved((prev) => [...(prev ?? []), ...done]);
  };

  const startOver = () => {
    setSaved(null);
    setDrafts([]);
    setShowErrors(false);
    setCapturing(false);
  };

  if (saved && drafts.length === 0) return <SavedScreen saved={saved} onMore={startOver} />;

  const reviewing = drafts.length > 0 && !capturing;
  return (
    <ShopScreen
      title={reviewing ? (drafts.length === 1 ? "Check this product" : `Check ${drafts.length} products`) : "Add products"}
      subtitle={reviewing ? "Fix anything we got wrong, then save." : "Scan a pack, say it, or type it."}
      right={
        capturing ? (
          <button onClick={() => setCapturing(false)} className="h-9 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-white">
            {drafts.length} to save
          </button>
        ) : undefined
      }
      footer={
        reviewing ? (
          <div className="flex gap-2">
            <button onClick={() => setDrafts([])} disabled={saving} className={`${secondaryBtn} h-13 shrink-0`}>
              Discard
            </button>
            <button onClick={saveAll} disabled={saving} className={primaryBtn}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {saving ? "Saving…" : drafts.length === 1 ? "Save to inventory" : `Save ${drafts.length} products`}
            </button>
          </div>
        ) : undefined
      }
    >
      {reviewing ? (
        <div className="space-y-3">
          {drafts.map((d) => (
            <DraftCard
              key={d.key}
              draft={d}
              categories={categories}
              units={units}
              onChange={(x) => update(d.key, x)}
              onRemove={() => remove(d.key)}
              showErrors={showErrors}
            />
          ))}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button onClick={() => setDrafts((c) => [...c, blank()])} className={secondaryBtn}>
              <PenLine className="size-4" /> Blank form
            </button>
            <button onClick={() => setCapturing(true)} className={secondaryBtn}>
              <ScanLine className="size-4" /> Scan more
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--line)]" role="tablist">
            {MODES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                role="tab"
                aria-selected={mode === value}
                onClick={() => setMode(value)}
                className={`press flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold ${mode === value ? "bg-ink text-white" : "text-muted"}`}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
          <div className="mt-4">
            {mode === "scan" && hasCounterCamera && (
              <div className="mb-3">
                <Chips
                  value={scanWith}
                  onChange={setScanWith}
                  options={[
                    { value: "counter", label: "Counter camera" },
                    { value: "device", label: "This device" },
                  ]}
                />
              </div>
            )}
            {/* wait for the profile, so the device camera isn't opened just before switching to the counter's */}
            {mode === "scan" &&
              merchant &&
              (hasCounterCamera && scanWith === "counter" ? (
                <CounterCapture onDrafts={addDrafts} />
              ) : (
                <ScanCapture onDrafts={addDrafts} onUseVoice={() => setMode("voice")} />
              ))}
            {mode === "voice" && <VoiceCapture lang={lang} onDrafts={addDrafts} />}
            {mode === "type" && <TypeCapture onDrafts={addDrafts} onBlank={() => addDrafts([blank()])} />}
          </div>
        </>
      )}
    </ShopScreen>
  );
}

function TypeCapture({ onDrafts, onBlank }: { onDrafts: (d: ProductDraft[]) => void; onBlank: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const understand = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await merchantApi.understandVoice({ text });
      if (res.drafts.length) onDrafts(res.drafts);
      else setError("Couldn't find a product in that. Try a name with a price, or fill the form.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">Write it the way you&apos;d say it</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={"5 kg onion ₹35/kg\n12 Amul butter 100g ₹56\nರಾಗಿ ಹಿಟ್ಟು 10 ಕಿಲೋ ಕಿಲೋಗೆ 60"}
          className={`${input} h-auto py-3 leading-relaxed`}
        />
      </label>
      <p className="mt-1.5 text-xs text-muted">Any language, several products at once. We&apos;ll fill in the details.</p>
      <button onClick={understand} disabled={busy || !text.trim()} className={`${primaryBtn} mt-4`}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        {busy ? "Reading…" : "Fill in the details"}
      </button>
      <button onClick={onBlank} className={`${secondaryBtn} mt-2 w-full`}>
        <PenLine className="size-4" /> Fill a blank form instead
      </button>
      {error && <p className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
    </div>
  );
}

function SavedScreen({ saved, onMore }: { saved: Saved[]; onMore: () => void }) {
  return (
    <ShopScreen title="Saved" subtitle="Customers can order these at the counter now, in any language.">
      <div className="mb-5 mt-2 grid size-16 place-items-center rounded-full bg-good-soft text-good">
        <Check className="size-8" strokeWidth={2.6} />
      </div>
      <ul className="space-y-2">
        {saved.map(({ action, item: i }) => (
          <li key={`${action}-${i.sku}`} className="flex items-center gap-3 rounded-3xl bg-surface p-2.5 shadow-card">
            <ProductThumb sku={i.sku} image={i.image} emoji={i.emoji} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-ink">{i.local_name}</p>
              <p className="truncate text-xs text-muted">
                {i.name}
                {i.pack ? ` · ${i.pack}` : ""} · {rupees(i.price)}/{i.unit_local}
              </p>
            </div>
            <div className="shrink-0 pr-2 text-right">
              <p className="text-[15px] font-bold tabular-nums text-ink">{i.stock}</p>
              <p className={`text-[10px] font-bold uppercase ${action === "created" ? "text-good" : "text-accent"}`}>{action === "created" ? "New" : "Restocked"}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-6 space-y-2">
        <button onClick={onMore} className={primaryBtn}>
          <Plus className="size-4" /> Add more
        </button>
        <Link href="/shop/inventory" className={`${secondaryBtn} w-full`}>
          View inventory
        </Link>
      </div>
    </ShopScreen>
  );
}
