"use client";

import { AlertTriangle, BadgeCheck, ChevronRight, CreditCard, Loader2, Mic, Monitor, PenLine, Store } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShopScreen } from "@/components/shop/ShopScreen";
import { secondaryBtn } from "@/components/shop/fields";
import { merchantApi } from "@/lib/api";
import { LANG_BY_CODE } from "@/lib/languages";
import { setMerchantState, useRequireOnboarded } from "@/lib/useMerchant";

export default function ShopProfilePage() {
  const { merchant } = useRequireOnboarded();
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const p = merchant?.profile;

  if (!merchant || !p) {
    return (
      <ShopScreen title="Shop">
        <div className="grid place-items-center py-20">
          <Loader2 className="size-6 animate-spin text-muted" />
        </div>
      </ShopScreen>
    );
  }

  const t = p.terminal;
  const cf = p.cashfree ?? {};
  const live = cf.status === "registered" || cf.status === "linked";
  const lang = LANG_BY_CODE[p.merchant_lang];

  const retry = async () => {
    setRetrying(true);
    try {
      setMerchantState(await merchantApi.registerTerminal());
    } finally {
      setRetrying(false);
    }
  };

  const reset = async () => {
    if (!confirmReset) return setConfirmReset(true);
    setMerchantState(await merchantApi.reset());
    router.replace("/shop/onboarding");
  };

  return (
    <ShopScreen
      title="Shop"
      right={
        <Link href="/shop/onboarding" className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--line-strong)]">
          <PenLine className="size-3.5" /> Edit
        </Link>
      }
    >
      {/* identity */}
      <section className="flex items-center gap-3.5 rounded-[28px] bg-surface p-4 shadow-card">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-lav via-peri to-cyan text-ink">
          <Store className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold leading-tight text-ink">{t.terminal_name}</p>
          <p className="truncate text-[13px] text-muted">
            {p.shop_city} · {t.terminal_type === "STOREFRONT" ? "Storefront" : "Agent"}
          </p>
        </div>
      </section>

      {/* Cashfree terminal */}
      <section className="mt-3 rounded-[28px] bg-surface p-4 shadow-card">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-muted" />
          <h2 className="flex-1 text-[13px] font-semibold text-ink">Cashfree terminal</h2>
          <span
            className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-bold ${
              live ? "bg-good-soft text-good" : cf.status === "failed" ? "bg-bad-soft text-bad" : "bg-surface-2 text-muted"
            }`}
          >
            {live ? <BadgeCheck className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
            {live ? cf.terminal_status || "Active" : cf.status === "failed" ? "Not registered" : "Demo mode"}
          </span>
        </div>
        {live ? (
          <>
            <p className="mt-3 font-mono text-[26px] font-semibold leading-none text-ink">{cf.cf_terminal_id}</p>
            <p className="mt-1.5 text-[13px] text-muted">
              {t.terminal_id} · {merchant.cashfree.env}. Payment QRs at your counter are raised on this terminal.
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-[13px] text-muted">
              {cf.status === "failed"
                ? "Payments use a standard Cashfree UPI QR until the terminal is registered."
                : "Cashfree keys aren't set on the server, so payments are simulated."}
            </p>
            {cf.error && <p className="mt-2 rounded-2xl bg-bad-soft px-3 py-2 text-[13px] text-bad">{cf.error}</p>}
            {merchant.cashfree.enabled && (
              <button onClick={retry} disabled={retrying} className={`${secondaryBtn} mt-3 w-full`}>
                {retrying && <Loader2 className="size-4 animate-spin" />} Register terminal
              </button>
            )}
          </>
        )}
      </section>

      {/* details */}
      <section className="mt-3 overflow-hidden rounded-[28px] bg-surface shadow-card">
        <dl className="divide-y divide-line">
          {[
            ["Operator", t.terminal_meta.terminal_operator],
            ["Mobile", `+91 ${t.terminal_phone_no}`],
            ["Email", t.terminal_email],
            ["Address", t.terminal_address],
            ["Language", lang ? `${lang.native} · ${lang.name}` : p.merchant_lang],
            ["Note", t.terminal_note || "None"],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-3 px-4 py-3">
              <dt className="w-20 shrink-0 text-[13px] text-muted">{k}</dt>
              <dd className="min-w-0 flex-1 break-words text-[14px] font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* the rest of TarangAI */}
      <section className="mt-3 overflow-hidden rounded-[28px] bg-surface shadow-card">
        {[
          { href: "/", icon: Mic, label: "Open the counter", sub: "The customer screen" },
          { href: "/app/merchant", icon: Monitor, label: "Shopkeeper screen", sub: "Pack orders and collect payment" },
        ].map(({ href, icon: Icon, label, sub }) => (
          <Link key={href} href={href} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 active:bg-surface-2">
            <Icon className="size-5 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{label}</span>
              <span className="block text-xs text-muted">{sub}</span>
            </span>
            <ChevronRight className="size-4 text-subtle" />
          </Link>
        ))}
      </section>

      <div className="mt-3 flex items-center justify-between gap-3 px-2 text-xs text-muted">
        <span>
          Voice {merchant.integrations.sarvam ? "on" : "off"} · AI {merchant.integrations.deepseek ? "on" : "off"}
        </span>
        <button onClick={reset} className={`font-semibold ${confirmReset ? "text-bad" : "text-muted"}`}>
          {confirmReset ? "Tap again to start over" : "Start over"}
        </button>
      </div>
    </ShopScreen>
  );
}
