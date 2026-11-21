"use client";

import { useId } from "react";

/** Form pieces for the phone app: big labels, 48px inputs, chips instead of tiny selects. */

export const input =
  "h-12 w-full min-w-0 rounded-2xl bg-surface-2 px-4 text-[15px] text-ink outline-none placeholder:text-subtle focus:bg-surface focus:shadow-[inset_0_0_0_2px_var(--accent)] aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--bad)]";

export const primaryBtn =
  "press inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(20,21,26,.6)] disabled:opacity-40";

export const secondaryBtn =
  "press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-surface px-5 text-[15px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] active:bg-surface-2 disabled:opacity-40";

/**
 * A labelled field. Wraps a single input in a <label>; pass `group` when the field holds
 * several buttons (chips, a grid), so the label names the group instead of the first button.
 */
export function Field({
  label,
  hint,
  error,
  children,
  className = "",
  group = false,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
  group?: boolean;
}) {
  const id = useId();
  const body = (
    <>
      <span id={id} className="mb-1.5 block text-[13px] font-semibold text-ink">
        {label}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-bad">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-muted">{hint}</span>
      ) : null}
    </>
  );
  return group ? (
    <div role="group" aria-labelledby={id} className={className}>
      {body}
    </div>
  ) : (
    <label className={`block ${className}`}>{body}</label>
  );
}

export function Chips<T extends string>({
  value,
  onChange,
  options,
  wrap = true,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  wrap?: boolean;
}) {
  return (
    <div className={`flex gap-2 ${wrap ? "flex-wrap" : "no-scrollbar -mx-4 overflow-x-auto px-4"}`} role="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            type="button"
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`press h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${
              on ? "bg-ink text-white" : "bg-surface text-muted shadow-[inset_0_0_0_1px_var(--line-strong)]"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Rupee or quantity input that keeps the text while typing ("0.", "") and reports a number or null. */
export function NumberInput({
  value,
  onChange,
  prefix,
  suffix,
  placeholder,
  invalid,
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  invalid?: boolean;
  label?: string;
}) {
  return (
    <div
      aria-invalid={invalid || undefined}
      className="flex h-12 items-center gap-1 rounded-2xl bg-surface-2 px-4 focus-within:bg-surface focus-within:shadow-[inset_0_0_0_2px_var(--accent)] aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--bad)]"
    >
      {prefix && <span className="text-[15px] font-semibold text-muted">{prefix}</span>}
      <input
        inputMode="decimal"
        aria-label={label}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^0-9.]/g, "");
          onChange(raw === "" ? null : Number.isNaN(Number(raw)) ? value : Number(raw));
        }}
        className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-subtle"
      />
      {suffix && <span className="shrink-0 text-[13px] text-muted">{suffix}</span>}
    </div>
  );
}
