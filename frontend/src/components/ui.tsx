/**
 * Design-system primitives. Keep every screen on these so the look stays consistent:
 * ink-black primary actions, white secondary buttons, glass panels, ink segmented tabs.
 */

/** Main action: ink pill (Nexa's active tab / Prism's "Start free"). Add height + padding. */
export const btnPrimary =
  "press inline-flex items-center justify-center gap-2 rounded-full bg-ink font-semibold text-white shadow-[0_10px_24px_-12px_rgba(11,29,58,.5)] disabled:opacity-50";

/** Secondary action: white pill with a hairline border. */
export const btnSecondary =
  "press inline-flex items-center justify-center gap-2 rounded-full bg-surface font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] active:bg-surface-2 disabled:opacity-50";

/** Round icon button, 44px (a comfortable finger target). */
export const iconBtn =
  "press relative grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)] active:bg-surface-2";

/** White pill with a firmer hairline: the in-sale voice controls ("Tap to speak", "Type instead"). */
export const pill =
  "press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] active:bg-surface-2 disabled:opacity-40";

/** Low-key header action ("Cancel sale"). */
export const quiet =
  "press inline-flex h-11 items-center gap-2 rounded-full bg-white/90 px-4 text-sm font-semibold text-muted shadow-[inset_0_0_0_1px_var(--line)] active:bg-surface-2";

/** What the counter is doing right now: a dot and a few words. */
export function StatusPill({
  tone = "live",
  children,
  className = "",
}: {
  tone?: "live" | "off" | "warn" | "good";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-live="polite"
      className={`inline-flex h-7 items-center gap-2 rounded-full bg-surface px-3 text-xs font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line)] ${className}`}
    >
      <span className="pdot" data-tone={tone} aria-hidden />
      {children}
    </div>
  );
}

/** Frosted white panel. */
export const panel = "glass rounded-[22px]";

/** Small caps label above a section. */
export const eyebrow = "text-[11px] font-medium uppercase tracking-[0.08em] text-muted";

/** Segmented control: white track, ink selected pill. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
}) {
  return (
    <div
      className={`grid gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-[0_1px_2px_rgba(16,24,40,.05)] ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      role="tablist"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`press flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm ${
              on ? "bg-ink text-white shadow-sm" : "text-muted active:bg-surface-2"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Prism's flowing wave lines, in spectrum colours. Used as the voice line under the orb.
 * `live` speeds them up while someone is talking.
 */
export function Waves({ live = false, className = "" }: { live?: boolean; className?: string }) {
  const lines = 7;
  // one path two screens wide, so sliding it left by half loops seamlessly
  const path = (i: number) => {
    const amp = 10 + i * 1.6;
    const y = 30 + i * 4;
    let d = `M0 ${y}`;
    for (let x = 0; x < 1600; x += 200) d += ` Q${x + 50} ${y - amp} ${x + 100} ${y} T${x + 200} ${y}`;
    return d;
  };
  return (
    <svg
      viewBox="0 0 800 70"
      preserveAspectRatio="none"
      className={`waves pointer-events-none ${className}`}
      data-live={live}
      aria-hidden
    >
      <defs>
        <linearGradient id="wave-spectrum" x1="0" x2="1">
          <stop offset="0" stopColor="#b9a6f0" />
          <stop offset="0.5" stopColor="#7fa6ff" />
          <stop offset="1" stopColor="#8fd8ee" />
        </linearGradient>
      </defs>
      {Array.from({ length: lines }, (_, i) => (
        <path
          key={i}
          d={path(i)}
          fill="none"
          stroke="url(#wave-spectrum)"
          strokeWidth="1.2"
          opacity={0.35 + i * 0.07}
          style={{ animationDelay: `${-i * 0.6}s` }}
        />
      ))}
    </svg>
  );
}
