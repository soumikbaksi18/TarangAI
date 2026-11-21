"use client";

import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Languages,
  Loader2,
  Mic,
  ScanLine,
  Store,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Logo } from "@/components/TopBar";
import { ShopScreen } from "@/components/shop/ShopScreen";
import { Chips, Field, input, primaryBtn, secondaryBtn } from "@/components/shop/fields";
import { merchantApi } from "@/lib/api";
import { LANGS } from "@/lib/languages";
import type { MerchantProfile, MerchantState, TerminalDetails } from "@/lib/types";
import { setMerchantState, useMerchant } from "@/lib/useMerchant";

type Form = TerminalDetails & { shop_city: string; merchant_lang: string };
type Errors = Partial<Record<string, string>>;

const EMPTY: Form = {
  terminal_id: "",
  terminal_name: "",
  terminal_email: "",
  terminal_meta: { terminal_operator: "" },
  terminal_type: "STOREFRONT",
  terminal_phone_no: "",
  terminal_note: "",
  terminal_address: "",
  shop_city: "",
  merchant_lang: "kn-IN",
};

const STEPS = [
  { key: "store", title: "Your store", icon: Store },
  { key: "contact", title: "Owner & contact", icon: UserRound },
  { key: "language", title: "Language & terminal", icon: Languages },
  { key: "review", title: "Review", icon: BadgeCheck },
] as const;

const digits = (s: string) => s.replace(/\D/g, "");
const phone10 = (s: string) => {
  let d = digits(s);
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);

function validate(step: number, f: Form): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (f.terminal_name.trim().length < 2) e.terminal_name = "Enter the store name.";
    if (f.terminal_address.trim().length < 3) e.terminal_address = "Enter the store address.";
  }
  if (step === 1) {
    if (f.terminal_meta.terminal_operator.trim().length < 2) e.terminal_operator = "Enter the operator's name.";
    if (!/^[6-9]\d{9}$/.test(phone10(f.terminal_phone_no))) e.terminal_phone_no = "Enter a 10-digit mobile number.";
    if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(f.terminal_email.trim())) e.terminal_email = "Enter a valid email.";
  }
  if (step === 2) {
    if (!/^[A-Za-z0-9_-]{3,50}$/.test(f.terminal_id.trim())) e.terminal_id = "3 to 50 letters, numbers, - or _.";
  }
  return e;
}

export default function OnboardingPage() {
  const { merchant, error } = useMerchant();
  if (!merchant) {
    return (
      <div className="grid flex-1 place-items-center p-8 text-center text-sm text-muted">
        {error ? `Can't reach the shop server: ${error}` : <Loader2 className="size-6 animate-spin" aria-label="Loading" />}
      </div>
    );
  }
  // Mount the flow once we know whether this is a new shop or an edit, so it starts from the saved details.
  return <Onboarding saved={merchant.onboarded ? merchant.profile : null} />;
}

function Onboarding({ saved }: { saved: MerchantProfile | null }) {
  const [editing] = useState(!!saved); // fixed at mount: saving a new shop must not turn this into an edit
  const [step, setStep] = useState(editing ? 0 : -1); // -1 welcome, 0..3 steps, 4 result
  const [fields, setForm] = useState<Form>(() =>
    saved
      ? { ...EMPTY, ...saved.terminal, terminal_meta: { ...saved.terminal.terminal_meta }, shop_city: saved.shop_city, merchant_lang: saved.merchant_lang }
      : EMPTY,
  );
  // Until the merchant types their own, the terminal ID is suggested from the store name and phone.
  const [idTouched, setIdTouched] = useState(editing);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<MerchantState | null>(null);

  const suggestedId = useMemo(() => {
    const base = slug(fields.terminal_name);
    const tail = phone10(fields.terminal_phone_no).slice(-4);
    return base ? `${base}${tail ? `-${tail}` : ""}` : "";
  }, [fields.terminal_name, fields.terminal_phone_no]);
  const form: Form = idTouched ? fields : { ...fields, terminal_id: suggestedId };

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const next = () => {
    const e = validate(step, form);
    setErrors(e);
    if (Object.keys(e).length === 0) setStep(step + 1);
  };

  const submit = async () => {
    setSaving(true);
    setServerError(null);
    try {
      const res = await merchantApi.onboard({
        ...form,
        terminal_phone_no: phone10(form.terminal_phone_no),
        terminal_email: form.terminal_email.trim(),
      });
      setMerchantState(res);
      setResult(res);
      setStep(4);
    } catch (e) {
      setServerError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (step === -1) return <Welcome onStart={() => setStep(0)} />;
  if (step === 4 && result) return <Result state={result} onUpdate={setResult} editing={editing} />;

  const current = STEPS[step];
  return (
    <ShopScreen
      nav={false}
      title={editing ? "Edit shop details" : current.title}
      subtitle={`Step ${step + 1} of ${STEPS.length}${editing ? ` · ${current.title}` : ""}`}
      right={
        editing ? (
          <Link href="/shop/profile" className="text-sm font-semibold text-muted">
            Cancel
          </Link>
        ) : undefined
      }
      footer={
        <div className="flex gap-2">
          {step > 0 && (
            <button onClick={() => setStep(step - 1)} className={`${secondaryBtn} h-13 flex-1`}>
              Back
            </button>
          )}
          {step < 3 ? (
            <button onClick={next} className={`${primaryBtn} flex-[2]`}>
              Continue <ArrowRight className="size-4" />
            </button>
          ) : (
            <button onClick={submit} disabled={saving} className={`${primaryBtn} flex-[2]`}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
              {saving ? "Registering…" : editing ? "Save changes" : "Create my terminal"}
            </button>
          )}
        </div>
      }
    >
      <Progress step={step} />

      {step === 0 && (
        <div className="space-y-4">
          <Field label="Store name" error={errors.terminal_name}>
            <input className={input} value={form.terminal_name} onChange={(e) => set("terminal_name", e.target.value)} placeholder="Sharma Kirana Store" autoComplete="organization" aria-invalid={!!errors.terminal_name} />
          </Field>
          <Field label="Store address" error={errors.terminal_address}>
            <textarea
              className={`${input} h-auto min-h-20 py-3 leading-snug`}
              value={form.terminal_address}
              onChange={(e) => set("terminal_address", e.target.value)}
              placeholder="12, 4th Cross, Indiranagar, Bengaluru 560038"
              autoComplete="street-address"
              aria-invalid={!!errors.terminal_address}
            />
          </Field>
          <Field label="City" hint="Leave empty to use the last part of the address.">
            <input className={input} value={form.shop_city} onChange={(e) => set("shop_city", e.target.value)} placeholder="Bengaluru" autoComplete="address-level2" />
          </Field>
          <Field group label="Terminal type">
            <Chips
              value={form.terminal_type}
              onChange={(v) => set("terminal_type", v)}
              options={[
                { value: "STOREFRONT", label: "Storefront" },
                { value: "AGENT", label: "Agent" },
              ]}
            />
            <span className="mt-1.5 block text-xs text-muted">
              {form.terminal_type === "STOREFRONT" ? "A counter where customers come to you." : "A person who collects payments on the move."}
            </span>
          </Field>
          <Field label="Note (optional)" hint="For your own records, e.g. the business vertical.">
            <input className={input} value={form.terminal_note} onChange={(e) => set("terminal_note", e.target.value)} placeholder="POS Vertical" />
          </Field>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <Field label="Operator name" hint="The person who runs this counter." error={errors.terminal_operator}>
            <input
              className={input}
              value={form.terminal_meta.terminal_operator}
              onChange={(e) => {
                setForm((f) => ({ ...f, terminal_meta: { terminal_operator: e.target.value } }));
                setErrors((x) => ({ ...x, terminal_operator: undefined }));
              }}
              placeholder="Harsh Agarwal"
              autoComplete="name"
              aria-invalid={!!errors.terminal_operator}
            />
          </Field>
          <Field label="Mobile number" error={errors.terminal_phone_no}>
            <div className="flex gap-2">
              <span className="grid h-12 place-items-center rounded-2xl bg-surface-2 px-3.5 text-[15px] font-semibold text-muted">+91</span>
              <input
                className={input}
                value={form.terminal_phone_no}
                onChange={(e) => set("terminal_phone_no", e.target.value.replace(/[^\d+\s-]/g, ""))}
                placeholder="98765 43210"
                inputMode="tel"
                autoComplete="tel-national"
                aria-invalid={!!errors.terminal_phone_no}
              />
            </div>
          </Field>
          <Field label="Email" error={errors.terminal_email}>
            <input
              className={input}
              value={form.terminal_email}
              onChange={(e) => set("terminal_email", e.target.value)}
              placeholder="store@gmail.com"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              aria-invalid={!!errors.terminal_email}
            />
          </Field>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <Field group label="Language you speak at the counter" hint="Orders are read out to you in this language, and your inventory shows names in it.">
            <div className="mt-1 grid grid-cols-3 gap-2">
              {LANGS.map((l) => {
                const on = l.code === form.merchant_lang;
                return (
                  <button
                    type="button"
                    key={l.code}
                    onClick={() => set("merchant_lang", l.code)}
                    aria-pressed={on}
                    className={`press flex h-16 flex-col items-center justify-center rounded-2xl ${
                      on ? "bg-ink text-white" : "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line-strong)]"
                    }`}
                  >
                    <span className="text-[15px] font-semibold leading-tight">{l.native}</span>
                    <span className={`text-[11px] ${on ? "text-white/70" : "text-muted"}`}>{l.name}</span>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field
            label="Terminal ID"
            error={errors.terminal_id}
            hint={
              editing && saved?.terminal.terminal_id !== form.terminal_id
                ? "Changing the ID registers a new Cashfree terminal."
                : "Your own name for this counter on Cashfree. We suggested one."
            }
          >
            <input
              className={`${input} font-mono`}
              value={form.terminal_id}
              onChange={(e) => {
                setIdTouched(true);
                set("terminal_id", e.target.value.replace(/\s/g, ""));
              }}
              autoCapitalize="none"
              aria-invalid={!!errors.terminal_id}
            />
          </Field>
        </div>
      )}

      {step === 3 && <Review form={form} onEdit={setStep} />}

      {serverError && (
        <p className="mt-4 flex gap-2 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {serverError}
        </p>
      )}
    </ShopScreen>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className="mb-5 flex gap-1.5" aria-hidden>
      {STEPS.map((s, i) => (
        <span key={s.key} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-ink" : "bg-line-strong"}`} />
      ))}
    </div>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="flex flex-1 flex-col px-6 pb-8 pt-12 sm:pt-16">
      <Logo />
      <h1 className="mt-10 text-[32px] font-bold leading-[1.1] tracking-[-0.03em] text-ink">
        Set up your shop
        <br />
        in two minutes.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        Customers order in their language at your counter. You stock the shelf from your phone, and payments come straight to your Cashfree account.
      </p>
      <ul className="mt-8 space-y-4">
        {[
          { icon: CreditCard, title: "A Cashfree payment terminal", body: "Your counter's UPI QR, registered in your name." },
          { icon: ScanLine, title: "Scan products to add them", body: "Point at a pack. We read the label and barcode." },
          { icon: Mic, title: "Or just say it", body: "“ಐದು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಕಿಲೋಗೆ ನಲವತ್ತು”, in any language." },
        ].map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-lav via-peri to-cyan text-ink">
              <Icon className="size-5" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-ink">{title}</span>
              <span className="block text-[13px] text-muted">{body}</span>
            </span>
          </li>
        ))}
      </ul>
      <button onClick={onStart} className={`${primaryBtn} mt-auto`}>
        Get started <ArrowRight className="size-4" />
      </button>
    </div>
  );
}

function Review({ form, onEdit }: { form: Form; onEdit: (step: number) => void }) {
  const lang = useMemo(() => LANGS.find((l) => l.code === form.merchant_lang), [form.merchant_lang]);
  const rows: { step: number; label: string; value: string }[] = [
    { step: 0, label: "Store", value: form.terminal_name },
    { step: 0, label: "Address", value: form.terminal_address },
    { step: 0, label: "City", value: form.shop_city || "From address" },
    { step: 0, label: "Type", value: form.terminal_type === "STOREFRONT" ? "Storefront" : "Agent" },
    { step: 0, label: "Note", value: form.terminal_note || "None" },
    { step: 1, label: "Operator", value: form.terminal_meta.terminal_operator },
    { step: 1, label: "Mobile", value: `+91 ${phone10(form.terminal_phone_no)}` },
    { step: 1, label: "Email", value: form.terminal_email },
    { step: 2, label: "Language", value: lang ? `${lang.native} · ${lang.name}` : form.merchant_lang },
    { step: 2, label: "Terminal ID", value: form.terminal_id },
  ];
  return (
    <>
      <p className="mb-3 text-[13px] text-muted">We&apos;ll register these details with Cashfree as your shop&apos;s payment terminal.</p>
      <dl className="divide-y divide-line overflow-hidden rounded-3xl bg-surface shadow-card">
        {rows.map((r) => (
          <button key={r.label} type="button" onClick={() => onEdit(r.step)} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-surface-2">
            <dt className="w-24 shrink-0 text-[13px] text-muted">{r.label}</dt>
            <dd className="min-w-0 flex-1 break-words text-[14px] font-medium text-ink">{r.value}</dd>
          </button>
        ))}
      </dl>
    </>
  );
}

function Result({ state, onUpdate, editing }: { state: MerchantState; onUpdate: (s: MerchantState) => void; editing: boolean }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const cf = state.profile?.cashfree ?? {};
  const ok = cf.status === "registered" || cf.status === "linked";

  const retry = async () => {
    setRetrying(true);
    try {
      const res = await merchantApi.registerTerminal();
      setMerchantState(res);
      onUpdate(res);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col px-6 pb-8 pt-14">
      <span className={`grid size-16 place-items-center rounded-full ${ok ? "bg-good-soft text-good" : cf.status === "failed" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`}>
        {ok ? <Check className="size-8" strokeWidth={2.6} /> : <AlertTriangle className="size-7" />}
      </span>
      <h1 className="mt-6 text-[28px] font-bold leading-tight tracking-[-0.02em] text-ink">
        {ok ? (editing ? "Details saved" : "Your shop is live") : editing ? "Details saved" : "Shop saved"}
      </h1>

      {ok && (
        <>
          <p className="mt-2 text-[15px] text-muted">
            {cf.status === "linked" ? "We found your existing Cashfree terminal and linked it." : "Your Cashfree terminal is registered."} Payment QRs at your counter are raised on it.
          </p>
          <div className="mt-6 rounded-3xl bg-surface p-4 shadow-card">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Cashfree terminal</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-ink">{cf.cf_terminal_id}</p>
            <p className="mt-1 text-[13px] text-muted">
              {state.profile?.terminal.terminal_id}
              {cf.terminal_status ? ` · ${cf.terminal_status}` : ""} · {state.cashfree.env}
            </p>
          </div>
        </>
      )}

      {cf.status === "failed" && (
        <>
          <p className="mt-2 text-[15px] text-muted">Your details are saved, but Cashfree didn&apos;t register the terminal yet. Until it does, payments use a standard Cashfree UPI QR.</p>
          <p className="mt-4 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{cf.error}</p>
          <button onClick={retry} disabled={retrying} className={`${secondaryBtn} mt-3`}>
            {retrying && <Loader2 className="size-4 animate-spin" />} Try registering again
          </button>
        </>
      )}

      {cf.status === "demo" && (
        <p className="mt-2 text-[15px] text-muted">Cashfree keys aren&apos;t set on the server, so payments run in demo mode. Add them and register the terminal from your Shop tab.</p>
      )}

      <div className="mt-auto space-y-2">
        <button onClick={() => router.push(editing ? "/shop/profile" : "/shop/add")} className={primaryBtn}>
          {editing ? "Back to my shop" : "Add your first products"} <ArrowRight className="size-4" />
        </button>
        {!editing && (
          <Link href="/shop/inventory" className={`${secondaryBtn} w-full`}>
            Go to inventory
          </Link>
        )}
      </div>
    </div>
  );
}
