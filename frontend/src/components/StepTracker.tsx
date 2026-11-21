import { Check, Loader2 } from "lucide-react";

export type Step = "hearing" | "understanding" | "thinking" | "speaking";

const STEPS: { key: Step; label: string }[] = [
  { key: "hearing", label: "Listen" },
  { key: "understanding", label: "Translate" },
  { key: "thinking", label: "Think" },
  { key: "speaking", label: "Speak" },
];

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
}

/** Each step of the agent shows as it finishes, so nobody waits in silence. */
export function StepTracker({ step, tools }: { step: Step | null; tools: ToolTrace[] }) {
  const idx = step ? STEPS.findIndex((s) => s.key === step) : -1;
  // On the 7" screen only the latest agent action fits; older ones are in the History drawer.
  const last = tools[tools.length - 1];
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <ol className="flex items-center gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-[0_1px_2px_rgba(16,24,40,.05)]">
        {STEPS.map((s, i) => {
          const done = idx > i || (idx === -1 && tools.length > 0);
          const active = idx === i;
          return (
            <li
              key={s.key}
              className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] transition ${
                active ? "bg-ink text-white" : done ? "text-good" : "text-subtle"
              }`}
            >
              {active ? <Loader2 className="size-3.5 animate-spin" /> : done ? <Check className="size-3.5" /> : null}
              {s.label}
            </li>
          );
        })}
      </ol>
      {last && (
        <code
          key={tools.length}
          className={`fade-up max-w-full truncate rounded-md px-2 py-0.5 font-mono text-xs ${last.ok ? "bg-accent-soft text-accent" : "bg-bad-soft text-bad"}`}
        >
          {tools.length > 1 && <span className="opacity-60">+{tools.length - 1} · </span>}
          {last.name}({Object.values(last.args).map(String).join(", ")})
        </code>
      )}
    </div>
  );
}
