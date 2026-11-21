"use client";

import { ChevronRight, Keyboard, ListOrdered, Loader2, Mic, Pause, SendHorizontal, Store, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConversationFeed } from "@/components/ConversationFeed";
import { LangSelect } from "@/components/LangSelect";
import { MerchantOrder } from "@/components/MerchantOrder";
import { SaleJourney } from "@/components/SaleJourney";
import { Sheet } from "@/components/Sheet";
import { TopBar } from "@/components/TopBar";
import { btnPrimary, iconBtn, quiet } from "@/components/ui";
import { api } from "@/lib/api";
import { Recorder } from "@/lib/audio";
import { lang, rupees, textIn } from "@/lib/languages";
import type { Message, SessionState, SessionSummary } from "@/lib/types";
import { useLiveSession } from "@/lib/useLiveSession";

const STAGE: Record<string, { label: string; tone: string }> = {
  shopping: { label: "Choosing", tone: "bg-surface-2 text-muted" },
  merchant: { label: "To pack", tone: "bg-warn-soft text-warn" },
  payment: { label: "Paying", tone: "bg-warn-soft text-warn" },
  paid: { label: "Paid", tone: "bg-good-soft text-good" },
  cancelled: { label: "Cancelled", tone: "bg-surface-2 text-subtle" },
};
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function MerchantPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false); // user picked an order by hand
  const [unlocked, setUnlocked] = useState(false);
  const { session, messages, apply, queue, play } = useLiveSession(selected, "merchant");
  const [acting, setActing] = useState(false);
  const [talking, setTalking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const recRef = useRef<Recorder | null>(null);
  const stopRef = useRef<() => void>(() => {});

  // Order queue; follow the newest active sale unless the shopkeeper picked one
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const list = await api.listSessions();
        if (!alive) return;
        setSessions(list);
        const active = list.find((s) => s.stage !== "cancelled");
        if (!pinned && active) setSelected(active.id);
      } catch {}
      if (alive) timer = setTimeout(tick, 2500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [pinned]);

  const act = async (fn: () => Promise<SessionState>) => {
    setActing(true);
    setError(null);
    try {
      apply(await fn());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setActing(false);
    }
  };

  const say = useCallback(
    async (input: { audio?: Blob; text?: string }) => {
      if (!selected) return;
      setTalking(true);
      setError(null);
      try {
        const res = await api.merchantSay(selected, input);
        apply(res.session);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setTalking(false);
      }
    },
    [apply, selected],
  );

  const stopAndSend = useCallback(async () => {
    const rec = recRef.current;
    if (!rec) return;
    recRef.current = null;
    setRecording(false);
    const blob = await rec.stop().catch(() => null);
    if (blob) await say({ audio: blob });
  }, [say]);

  useEffect(() => {
    stopRef.current = () => void stopAndSend();
  }, [stopAndSend]);
  useEffect(() => () => recRef.current?.cancel(), []);

  const toggleRecord = async () => {
    if (recording) return void stopAndSend();
    queue.stop();
    const rec = new Recorder({ onAutoStop: () => stopRef.current() });
    try {
      await rec.start();
      recRef.current = rec;
      setRecording(true);
    } catch {
      setError("Microphone blocked. Allow mic access, or type instead.");
    }
  };

  const M = lang(session?.merchant_lang);
  const C = lang(session?.customer_lang);
  const active = sessions.filter((s) => s.stage !== "cancelled" && s.stage !== "paid").length;
  const recent = messages.slice(-4);

  return (
    <>
      <TopBar
        actions={
          <>
            {!unlocked && (
              <button
                onClick={() => {
                  queue.unlock();
                  setUnlocked(true);
                }}
                className={quiet}
              >
                <Volume2 className="size-4" aria-hidden /> Turn on voice
              </button>
            )}
            <button onClick={() => setOrdersOpen(true)} className={quiet}>
              <ListOrdered className="size-4" aria-hidden /> Orders
              {active > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">{active}</span>
              )}
            </button>
            {session && (
              <LangSelect
                label="I speak"
                value={session.merchant_lang}
                onChange={(code) => act(() => api.updateSession(session.id, { merchant_lang: code }))}
              />
            )}
          </>
        }
      />

      {error && (
        <button
          onClick={() => setError(null)}
          className="fade-up absolute left-1/2 top-2 z-30 flex w-[min(560px,calc(100%-32px))] -translate-x-1/2 items-start gap-2 rounded-2xl bg-bad-soft px-4 py-3 text-left text-sm text-bad shadow-[inset_0_0_0_1px_rgba(224,70,76,.2)]"
        >
          <span className="flex-1">{error}</span>
          <X className="mt-0.5 size-4 shrink-0" aria-label="Dismiss" />
        </button>
      )}

      {!session ? (
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 pb-12 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-warn-soft text-warn">
            <Store className="size-7" aria-hidden />
          </span>
          <p className="mt-4 text-[22px] font-semibold tracking-[-0.01em] text-ink">No orders yet</p>
          <p className="mt-1 text-sm text-muted">When a customer starts a sale at the counter, it shows up here.</p>
        </main>
      ) : (
        <>
          <main className="flex min-h-0 flex-1 gap-6 px-8 pt-1">
            {/* ------------------------------------------------ left: what to pack */}
            <MerchantOrder
              session={session}
              busy={acting}
              className="mb-1 min-w-0 flex-1"
              onUpdate={(sku, status) => act(() => api.updateLine(session.id, sku, { status }))}
              onCheckout={() => act(() => api.checkout(session.id))}
            />

            {/* ------------------------------------------------ right: the customer */}
            <section
              aria-label="Customer"
              className="mb-1 flex w-[340px] shrink-0 flex-col rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--line),0_24px_48px_-32px_rgba(20,21,26,.25)]"
            >
              <header className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-4">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold leading-6 text-ink">Customer</h2>
                  <p className="text-xs leading-[18px] text-muted">
                    Speaks {C.native}
                    {C.native !== C.name && ` · ${C.name}`}
                  </p>
                </div>
                <button
                  onClick={() => setHistoryOpen(true)}
                  className="press -mr-2 flex h-9 items-center gap-0.5 rounded-full px-3 text-[13px] font-semibold text-muted active:bg-surface-2"
                >
                  History <ChevronRight className="size-4" aria-hidden />
                </button>
              </header>

              <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden px-4 pb-3">
                {recent.length === 0 ? (
                  <p className="pb-6 text-center text-[13px] text-muted">The conversation shows up here, in {M.native}.</p>
                ) : (
                  recent.map((m) => <Bubble key={m.id} m={m} viewerLang={M.code} />)
                )}
              </div>

              <div className="m-2 shrink-0 rounded-2xl bg-[#F6F6F9] p-3">
                <p className="mb-2.5 text-center text-xs leading-[18px] text-muted">
                  You speak <b className="font-semibold text-ink">{M.native}</b> · they hear{" "}
                  <b className="font-semibold text-ink">{C.native}</b>
                </p>
                {typing ? (
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!typed.trim()) return;
                      void say({ text: typed.trim() });
                      setTyped("");
                    }}
                  >
                    <div className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-full bg-surface pl-4 pr-1 shadow-[inset_0_0_0_1px_var(--line-strong)] focus-within:shadow-[inset_0_0_0_2px_var(--accent)]">
                      <input
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                        placeholder={`Type in ${M.name}…`}
                        className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
                        autoFocus
                      />
                      <button
                        type="submit"
                        disabled={talking || !typed.trim()}
                        className="press grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30"
                        aria-label="Send"
                      >
                        {talking ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
                      </button>
                    </div>
                    <button type="button" onClick={() => setTyping(false)} className={`${iconBtn} size-11`} aria-label="Speak instead">
                      <Mic className="size-[18px]" />
                    </button>
                  </form>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={toggleRecord}
                      disabled={talking && !recording}
                      className={`${btnPrimary} h-11 flex-1 text-sm ${recording ? "!bg-accent" : ""}`}
                    >
                      {talking && !recording ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : recording ? (
                        <Pause className="size-4" fill="currentColor" strokeWidth={0} />
                      ) : (
                        <Mic className="size-4" />
                      )}
                      <span lang={M.code}>{recording ? "Tap to send" : talking ? "Sending…" : M.labels.speak}</span>
                    </button>
                    <button onClick={() => setTyping(true)} className={`${iconBtn} size-11`} aria-label="Type instead">
                      <Keyboard className="size-[18px]" />
                    </button>
                  </div>
                )}
              </div>
            </section>
          </main>

          <SaleJourney stage={session.stage === "cancelled" ? "shopping" : session.stage} className="shrink-0 px-8 pb-4 pt-4" />
        </>
      )}

      {/* ------------------------------------------------ order queue */}
      <Sheet open={ordersOpen} onClose={() => setOrdersOpen(false)} side="right" width={400} title="Orders">
        {pinned && (
          <button
            onClick={() => {
              setPinned(false);
              setOrdersOpen(false);
            }}
            className="press mb-3 h-11 w-full rounded-full bg-accent-soft text-sm font-semibold text-[#4B45D6]"
          >
            Follow the newest order
          </button>
        )}
        {sessions.length === 0 && <p className="py-8 text-center text-sm text-muted">No orders yet.</p>}
        <ul className="divide-y divide-line">
          {sessions.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => {
                  setSelected(s.id);
                  setPinned(true);
                  setOrdersOpen(false);
                }}
                className={`press -mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-xl px-2 py-3 text-left ${
                  s.id === selected ? "bg-surface-2" : "active:bg-surface-2"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold leading-5 text-ink">
                    {s.item_count} {s.item_count === 1 ? "item" : "items"} · {lang(s.customer_lang).native}
                  </p>
                  <p className="text-xs leading-[18px] text-muted">
                    {new Date(s.created_at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · #{s.id.slice(0, 5)}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STAGE[s.stage]?.tone}`}>{STAGE[s.stage]?.label}</span>
                <span className="w-14 text-right text-sm font-semibold tabular-nums text-ink">{rupees(s.total)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      {/* ------------------------------------------------ full conversation */}
      <Sheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        side="right"
        width={440}
        title={
          <span>
            Conversation <span className="text-sm font-normal text-muted">· {M.native}</span>
          </span>
        }
      >
        <ConversationFeed messages={messages} viewer="merchant" viewerLang={M.code} onReplay={play} />
      </Sheet>
    </>
  );
}

/** One line of the conversation, in the shopkeeper's language: customer on the left, you on the right. */
function Bubble({ m, viewerLang }: { m: Message; viewerLang: string }) {
  const text = textIn(m, viewerLang) ?? (m.text_en || m.text);
  const mine = m.role === "merchant";
  const who = m.role === "customer" ? "Customer" : mine ? "You" : m.to === "merchant" ? "TarangAI → you" : "TarangAI";
  return (
    <div className={`fade-up flex flex-col ${mine ? "items-end" : "items-start"}`}>
      <span className="mb-0.5 px-1 text-[11px] font-medium text-subtle">{who}</span>
      <p
        lang={viewerLang}
        className={`line-clamp-3 max-w-[92%] rounded-2xl px-3 py-2 text-[13px] leading-5 ${
          mine ? "rounded-br-md bg-ink text-white" : m.role === "customer" ? "rounded-bl-md bg-surface-2 text-ink" : "rounded-bl-md bg-accent-soft text-ink"
        }`}
      >
        {text}
      </p>
    </div>
  );
}
