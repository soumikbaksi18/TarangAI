"use client";

import { Check, Loader2, Smartphone } from "lucide-react";
import { use, useState } from "react";
import { Flames } from "@/components/DeviceFrame";
import { Logo } from "@/components/TopBar";
import { btnPrimary } from "@/components/ui";
import { api } from "@/lib/api";
import { lang, rupees } from "@/lib/languages";
import { useLiveSession } from "@/lib/useLiveSession";

/** What the customer sees on their phone after scanning the QR (and the Cashfree return page). */
export function PayView({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params);
  const { session, apply } = useLiveSession(sessionId, "customer");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  const C = lang(session.customer_lang);
  const p = session.payment;
  const paid = session.stage === "paid";

  return (
    <div className="app-bg relative min-h-dvh">
      <Flames />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-4">
        <div className="flex justify-center py-3">
          <Logo />
        </div>

        <section className="rounded-[24px] border border-white/90 bg-white/80 p-5 shadow-card">
          <p className="text-sm text-muted">{paid ? C.labels.paid : C.labels.total}</p>
          <p className="text-[40px] font-medium leading-tight tracking-tight text-ink">{rupees(p?.amount ?? session.total)}</p>
          <ul className="mt-3 divide-y divide-line">
            {session.items
              .filter((i) => i.status !== "out_of_stock")
              .map((i) => (
                <li key={i.sku} className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-xl">{i.emoji}</span>
                    <span className="truncate text-ink">
                      {i.name_customer} <span className="text-muted">· {i.qty_customer}</span>
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-ink">{rupees(i.line_total)}</span>
                </li>
              ))}
          </ul>
        </section>

        {paid ? (
          <div className="rounded-[24px] bg-good-soft p-6 text-center ring-1 ring-good/20">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-good text-white shadow-[0_14px_40px_-10px_rgba(18,161,80,.7)]">
              <Check className="size-8" strokeWidth={2.5} />
            </span>
            <p className="mt-3 text-xl font-medium text-ink">{C.labels.paid}</p>
            <p className="text-sm text-muted">You can close this page.</p>
          </div>
        ) : !p ? (
          <p className="text-center text-sm text-muted">The shopkeeper hasn&apos;t requested payment yet.</p>
        ) : p.mock || p.sandbox ? (
          <button
            disabled={paying}
            onClick={async () => {
              setPaying(true);
              try {
                apply(await api.simulatePayment(session.id));
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setPaying(false);
              }
            }}
            className={`${btnPrimary} h-14 text-lg`}
          >
            {paying ? <Loader2 className="size-5 animate-spin" /> : <Smartphone className="size-5" />}
            Pay {rupees(p.amount)} with UPI ({p.mock ? "demo" : "sandbox"})
          </button>
        ) : (
          <a href={p.url} className={`${btnPrimary} h-14 text-lg`}>
            <Smartphone className="size-5" /> Pay {rupees(p.amount)} with UPI
          </a>
        )}
        {error && <p className="text-center text-sm text-bad">{error}</p>}
      </div>
    </div>
  );
}
