import { Check, Mic, QrCode, ShoppingBag } from "lucide-react";
import type { Stage } from "@/lib/types";

const STEPS = [
  { stage: "shopping", icon: Mic, title: "Order" },
  { stage: "merchant", icon: ShoppingBag, title: "Pack" },
  { stage: "payment", icon: QrCode, title: "Pay" },
  { stage: "paid", icon: Check, title: "Done" },
] as const;

/** The four steps of a sale along the bottom of the counter, so everyone knows where they are. */
export function SaleJourney({ stage, className = "" }: { stage: Stage; className?: string }) {
  const at = STEPS.findIndex((s) => s.stage === stage);
  return (
    <ol aria-label="Sale progress" className={`grid grid-cols-4 gap-4 ${className}`}>
      {STEPS.map((s, i) => {
        const state = i < at || stage === "paid" ? "done" : i === at ? "now" : "next";
        return (
          <li key={s.stage} className="j flex min-w-0 flex-col gap-2" data-state={state} aria-current={state === "now" ? "step" : undefined}>
            <div className="j-track" />
            <div
              className={`flex items-center gap-1.5 text-[13px] font-semibold leading-5 ${
                state === "now" ? "text-ink" : state === "done" ? "text-accent" : "text-subtle"
              }`}
            >
              <s.icon className="size-3.5" strokeWidth={2.2} aria-hidden />
              {s.title}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
