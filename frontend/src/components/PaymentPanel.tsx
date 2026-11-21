"use client";

import { ExternalLink, Loader2, Smartphone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { lang, rupees } from "@/lib/languages";
import type { SessionState } from "@/lib/types";

/**
 * Scan-to-pay for the counter's left zone: one card, QR on the left, the payment on the right.
 * The itemised bill stays in the order card next to it; the "paid" moment is the orb turning green.
 */
export function PaymentPanel({
  session,
  onSimulate,
  simulating,
}: {
  session: SessionState;
  onSimulate?: () => void;
  simulating?: boolean;
}) {
  const p = session.payment;
  const C = lang(session.customer_lang);
  if (!p) return null;
  const canSimulate = p.mock || p.sandbox;

  return (
    <div className="fade-up flex w-full max-w-[500px] flex-col items-center">
      <div className="flex w-full items-stretch gap-6 rounded-[24px] bg-surface p-4 shadow-[0_0_0_1px_var(--line),0_24px_48px_-30px_rgba(91,124,240,.45)]">
        <div className="grid shrink-0 place-items-center rounded-2xl bg-white p-2 shadow-[inset_0_0_0_1px_var(--line)]">
          {p.qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.qr} alt="UPI payment QR code" className="size-[188px]" />
          ) : (
            <QRCodeSVG value={p.url} size={188} level="M" fgColor="#0b1d3a" aria-label="UPI payment QR code" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col py-1 text-left">
          <p lang={C.code} className="text-[13px] leading-5 text-muted">
            {C.labels.pay}
          </p>
          <p className="mt-0.5 text-[36px] font-semibold leading-[44px] tracking-[-0.02em] text-ink">{rupees(p.amount)}</p>
          <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold leading-5 text-warn">
            <span className="pdot" data-tone="warn" aria-hidden />
            Waiting for payment
          </p>
          <p className="mt-1 text-xs leading-[18px] text-muted">Any UPI app · GPay, PhonePe, Paytm</p>

          <div className="mt-auto flex flex-col gap-1.5 pt-4">
            {canSimulate && onSimulate && (
              <button
                onClick={onSimulate}
                disabled={simulating}
                className="press inline-flex h-10 items-center justify-center gap-2 rounded-full bg-surface-2 px-4 text-[13px] font-semibold text-ink active:bg-surface-3 disabled:opacity-50"
              >
                {simulating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Smartphone className="size-4" aria-hidden />}
                Simulate payment
              </button>
            )}
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="press inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold text-muted active:bg-surface-2"
            >
              <ExternalLink className="size-4" aria-hidden /> Open payment link
            </a>
          </div>
        </div>
      </div>

      {p.error && <p className="mt-3 text-xs text-bad">{p.error}</p>}
    </div>
  );
}
