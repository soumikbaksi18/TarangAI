"use client";

import { Check, ChevronDown, Languages, Sparkles } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { LANGS, LANG_BY_CODE } from "@/lib/languages";

/**
 * Touch language picker: a chip that opens a grid of big tiles in each language's own script.
 * (A native <select> pops a tiny list on a 7" touch screen.)
 */
export function LangSelect({
  value,
  onChange,
  allowAuto = false,
  label,
  className = "",
}: {
  value: string;
  onChange: (code: string) => void;
  allowAuto?: boolean;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = LANG_BY_CODE[value];
  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`press flex h-11 min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm shadow-[0_1px_2px_rgba(16,24,40,.05)] active:bg-surface-2 ${className}`}
        aria-label={label ? `${label} language` : "Language"}
      >
        <Languages className="size-4 shrink-0 text-accent" aria-hidden />
        {label && <span className="shrink-0 text-muted">{label}</span>}
        <span className="truncate font-semibold text-ink">{current ? current.native : "Auto"}</span>
        <ChevronDown className="size-4 shrink-0 text-subtle" aria-hidden />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} width={720} title={label ? `${label} language` : "Language"}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {allowAuto && (
            <Tile active={value === "auto"} onClick={() => pick("auto")} spectrum>
              <Sparkles className="size-5 text-accent" aria-hidden />
              <span className="text-base font-semibold">Auto-detect</span>
              <span className="text-xs text-muted">Any language</span>
            </Tile>
          )}
          {LANGS.map((l) => (
            <Tile key={l.code} active={value === l.code} onClick={() => pick(l.code)}>
              <span className="text-xl font-medium leading-tight text-ink">{l.native}</span>
              <span className="text-xs text-muted">{l.native === l.name ? " " : l.name}</span>
            </Tile>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function Tile({
  active,
  onClick,
  spectrum = false,
  children,
}: {
  active: boolean;
  onClick: () => void;
  spectrum?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`press relative flex min-h-[78px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 ${
        active
          ? "bg-accent-soft ring-2 ring-accent"
          : spectrum
            ? "spectrum-ring"
            : "bg-surface-2 active:bg-surface-3"
      }`}
    >
      {active && (
        <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-accent text-white">
          <Check className="size-3.5" aria-hidden />
        </span>
      )}
      {children}
    </button>
  );
}
