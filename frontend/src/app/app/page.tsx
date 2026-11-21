"use client";

import {
  ArrowRight,
  ChevronRight,
  Keyboard,
  Languages,
  Loader2,
  MessagesSquare,
  Mic,
  Pause,
  QrCode,
  Route,
  SendHorizontal,
  ShoppingBasket,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationFeed } from "@/components/ConversationFeed";
import { LangBridge } from "@/components/LangBridge";
import { Orb, type OrbState } from "@/components/Orb";
import { OrderCard } from "@/components/OrderCard";
import { PaymentPanel } from "@/components/PaymentPanel";
import { SaleJourney } from "@/components/SaleJourney";
import { Sheet } from "@/components/Sheet";
import type { Step } from "@/components/StepTracker";
import { TopBar } from "@/components/TopBar";
import { StatusPill, btnPrimary, iconBtn, pill, quiet } from "@/components/ui";
import { api, audioUrl, streamTurn } from "@/lib/api";
import { Recorder } from "@/lib/audio";
import { LiveVoice } from "@/lib/liveVoice";
import type { TurnEvent } from "@/lib/types";
import { LANGS, lang, rupees, textIn } from "@/lib/languages";
import { useLiveSession } from "@/lib/useLiveSession";
import { usePersistent } from "@/lib/usePersistent";

/** One-tap phrases: quick for demos, kind to shy customers. */
const SUGGESTIONS = ["2 kg tomato", "1 packet milk", "2 Maggi"];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Hands-free: pause after a reply before the mic reopens, and how long it waits for someone to speak. */
const RELISTEN_DELAY_MS = 600;
const NO_SPEECH_MS = 12000;

/** Sound ripples around the orb, shown while it listens. */
const RIPPLES = [270, 400, 540, 690, 850];

/** What the status pill says while a turn is being worked on. */
const STEP_LABEL: Record<Step, string> = {
  hearing: "Hearing you",
  understanding: "Understanding",
  thinking: "Updating your order",
  speaking: "Replying",
};

/** Types out a greeting in each language, a grapheme at a time, then erases it. */
function useTypewriter(paused: boolean) {
  const phrases = useMemo(() => {
    const seg =
      typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
    const split = (p: string) => (seg ? Array.from(seg.segment(p), (x) => x.segment) : Array.from(p));
    return LANGS.map((l) => split(l.greeting));
  }, []);
  const [s, setS] = useState({ li: 0, n: 0, del: false });

  useEffect(() => {
    if (paused) return;
    const len = phrases[s.li].length;
    const [next, ms]: [typeof s, number] = !s.del
      ? s.n < len
        ? [{ ...s, n: s.n + 1 }, 120]
        : [{ ...s, del: true }, 2200]
      : s.n > 0
        ? [{ ...s, n: s.n - 1 }, 50]
        : [{ li: (s.li + 1) % phrases.length, n: 0, del: false }, 320];
    const t = setTimeout(() => setS(next), ms);
    return () => clearTimeout(t);
  }, [s, paused, phrases]);

  return phrases[s.li].slice(0, s.n).join("");
}

export default function CounterPage() {
  const [customerChoice, setCustomerChoice] = usePersistent("tp.customerLang", "auto");
  const [merchantLang, setMerchantLang] = usePersistent("tp.merchantLang", "kn-IN");
  const [separateScreen] = usePersistent("tp.separateMerchant", false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const { session, messages, apply, mergeMessage, queue, speaking, play } = useLiveSession(
    sessionId,
    separateScreen ? "customer" : "both",
  );

  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [acting, setActing] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [history, setHistory] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  /** Hands-free: once the customer talks, the mic reopens by itself after every reply until they pause or pay. */
  const [handsFree, setHandsFreeState] = useState(false);
  const handsFreeRef = useRef(false);
  const setHandsFree = useCallback((on: boolean) => {
    handsFreeRef.current = on;
    setHandsFreeState(on);
  }, []);
  // the open mic: live streaming (Sarvam realtime STT) or, as a fallback, record-then-upload
  const recRef = useRef<Recorder | LiveVoice | null>(null);
  const sidRef = useRef<string | null>(null);
  const liveBroken = useRef(false); // live voice failed to connect once: use uploads for the rest of the visit
  const [partial, setPartial] = useState("");
  const stopRef = useRef<() => void>(() => {});
  const idleRef = useRef<() => void>(() => {});
  useEffect(() => {
    sidRef.current = sessionId;
  }, [sessionId]);

  const greeting = useTypewriter(!!sessionId || starting);

  /** Applies one turn event, whether it came from POST /turn or the live voice socket. */
  const handleTurnEvent = useCallback(
    (sid: string, ev: TurnEvent) => {
      switch (ev.type) {
        case "step":
          setStep(ev.step);
          break;
        case "customer_message":
          mergeMessage(ev.message);
          apply(ev.session);
          break;
        case "tool":
          apply(ev.session);
          break;
        case "agent_message":
          mergeMessage(ev.message);
          break;
        case "audio":
          queue.enqueue(`${ev.message_id}:${ev.lang}`, audioUrl(sid, ev.message_id, ev.lang));
          break;
        case "error":
          setError(ev.message);
          setHandsFree(false); // don't loop on a broken turn
          break;
        case "done":
          apply(ev.session);
          // where the time went on the server, per step (ms)
          if (ev.timings) console.info("[TarangAI] turn timings (ms)", ev.timings);
          break;
      }
    },
    [apply, mergeMessage, queue, setHandsFree],
  );

  const beginRecording = useCallback(
    async (auto = false) => {
      if (recRef.current) return;
      if (!auto) queue.stop(); // barge in: stop talking when the customer starts
      setError(null);
      setPartial("");
      const sid = sidRef.current;
      if (sid && LiveVoice.supported() && !liveBroken.current) {
        // Live: audio streams to Sarvam while they talk; its voice detection ends the turn, captions show live
        const live: LiveVoice = new LiveVoice(sid, {
          noSpeechMs: NO_SPEECH_MS,
          onLevel: setLevel,
          onPartial: setPartial,
          onNoSpeech: () => idleRef.current(),
          onHeard: () => {
            if (recRef.current === live) recRef.current = null;
            setRecording(false);
            setBusy(true);
            setStep("understanding");
          },
          onEvent: (ev) => handleTurnEvent(sid, ev),
          onEnd: ({ heard, failed }) => {
            if (recRef.current === live) recRef.current = null;
            if (failed) {
              liveBroken.current = true; // couldn't connect: record-and-upload from now on
              setHandsFree(false);
              setError("Live voice couldn't connect. Tap the mic to try again.");
            }
            setRecording(false);
            setLevel(0);
            setPartial("");
            if (heard) {
              setBusy(false);
              setStep(null);
            }
          },
        });
        try {
          await live.start();
        } catch {
          setHandsFree(false);
          setError("Microphone blocked. Allow mic access, or type instead.");
          return;
        }
        if ((auto && !handsFreeRef.current) || recRef.current) return void live.cancel();
        recRef.current = live;
        setRecording(true);
        return;
      }
      const rec = new Recorder({
        onLevel: setLevel,
        onAutoStop: () => stopRef.current(),
        onNoSpeech: () => idleRef.current(),
        noSpeechMs: NO_SPEECH_MS,
      });
      try {
        await rec.start();
      } catch {
        setHandsFree(false);
        setError("Microphone blocked. Allow mic access, or type instead.");
        return;
      }
      // Hands-free was switched off (pause, typing, cancel) while the mic was opening
      if ((auto && !handsFreeRef.current) || recRef.current) return void rec.cancel();
      recRef.current = rec;
      setRecording(true);
    },
    [handleTurnEvent, queue, setHandsFree],
  );

  /** Close the mic without sending anything. */
  const dropMic = useCallback(() => {
    recRef.current?.cancel();
    recRef.current = null;
    setRecording(false);
    setLevel(0);
  }, []);

  const startSale = useCallback(
    async (listen = false) => {
      queue.unlock();
      setStarting(true);
      setError(null);
      try {
        const s = await api.createSession({
          customer_lang: customerChoice === "auto" ? null : customerChoice,
          merchant_lang: merchantLang,
        });
        apply(s, { silentBacklog: false });
        setSessionId(s.id);
        sidRef.current = s.id;
        if (listen) {
          setHandsFree(true);
          void beginRecording();
        }
      } catch (e) {
        setError(`Could not reach the TarangAI backend. Is it running on :8000? (${errMsg(e)})`);
      } finally {
        setStarting(false);
      }
    },
    [apply, beginRecording, customerChoice, merchantLang, queue, setHandsFree],
  );

  const sendTurn = useCallback(
    async (input: { audio?: Blob; text?: string }) => {
      if (!sessionId) return;
      setBusy(true);
      setError(null);
      setStep(input.audio ? "hearing" : "understanding");
      try {
        await streamTurn(sessionId, input, (ev) => handleTurnEvent(sessionId, ev));
      } catch (e) {
        setError(errMsg(e));
        setHandsFree(false);
      } finally {
        setBusy(false);
        setStep(null);
      }
    },
    [handleTurnEvent, sessionId, setHandsFree],
  );

  const stopAndSend = useCallback(async () => {
    const rec = recRef.current;
    if (!rec) return;
    if (rec instanceof LiveVoice) {
      if (!rec.heardSpeech) {
        recRef.current = null;
        rec.cancel();
        setRecording(false);
        setLevel(0);
        return;
      }
      rec.stop();
      setRecording(false);
      setLevel(0);
      setBusy(true);
      setStep("hearing");
      return;
    }
    recRef.current = null;
    setRecording(false);
    setLevel(0);
    setBusy(true); // hold off hands-free while the clip is encoded
    const blob = await rec.stop().catch(() => null);
    if (!blob) {
      setBusy(false);
      setHandsFree(false);
      setError("I didn't hear anything. Tap and speak again.");
      return;
    }
    await sendTurn({ audio: blob });
  }, [sendTurn, setHandsFree]);

  useEffect(() => {
    stopRef.current = () => void stopAndSend();
    // Nobody spoke for a while: go quiet until someone taps the mic again
    idleRef.current = () => {
      dropMic();
      setHandsFree(false);
    };
  }, [stopAndSend, dropMic, setHandsFree]);

  useEffect(() => () => recRef.current?.cancel(), []);

  const toggleRecord = async () => {
    if (recording) {
      setHandsFree(false); // "Pause mic": send what was said, then stay off
      return void stopAndSend();
    }
    if (!sessionId) return void startSale(true);
    if (busy) return;
    setHandsFree(true);
    await beginRecording();
  };

  // Hands-free loop: reopen the mic once the agent has finished replying
  const stage = session?.stage;
  const canAutoListen =
    handsFree &&
    !!sessionId &&
    (stage === "shopping" || stage === "merchant") &&
    !recording &&
    !busy &&
    !speaking &&
    !starting &&
    !typing &&
    !acting;
  useEffect(() => {
    if (!canAutoListen) return;
    const t = setTimeout(() => void beginRecording(true), RELISTEN_DELAY_MS);
    return () => clearTimeout(t);
  }, [canAutoListen, beginRecording]);

  // Something started playing (e.g. a shopkeeper message) before the customer spoke:
  // close the mic so it doesn't record the speaker, and reopen it when playback ends.
  useEffect(() => {
    if (handsFree && speaking && recording && recRef.current && !recRef.current.heardSpeech) dropMic();
  }, [handsFree, speaking, recording, dropMic]);

  // Payment or a finished sale ends the hands-free loop
  useEffect(() => {
    if (stage === "payment" || stage === "paid") {
      if (handsFreeRef.current) setHandsFree(false);
      if (recRef.current && !recRef.current.heardSpeech) dropMic();
    }
  }, [stage, dropMic, setHandsFree]);

  const submitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || busy) return;
    setTyped("");
    await sendTurn({ text });
  };

  const act = async (fn: () => Promise<Parameters<typeof apply>[0]>) => {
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

  const changeCustomerLang = (code: string) => {
    setCustomerChoice(code);
    if (sessionId) void act(() => api.updateSession(sessionId, { customer_lang: code }));
  };
  const changeMerchantLang = (code: string) => {
    setMerchantLang(code);
    if (sessionId) void act(() => api.updateSession(sessionId, { merchant_lang: code }));
  };

  /** Drop the mic and anything playing, and forget the current sale. */
  const resetCounter = () => {
    queue.stop();
    setHandsFree(false);
    dropMic();
    setTyping(false);
    setTyped("");
  };
  const cancelSale = () => {
    if (session && session.stage !== "paid") void api.cancel(session.id).catch(() => {});
    resetCounter();
    setSessionId(null);
  };
  const nextCustomer = async () => {
    resetCounter();
    await startSale();
    setHandsFree(true); // the mic opens by itself once the greeting has been spoken
  };
  const startTyping = () => {
    setHandsFree(false);
    dropMic();
    setTyping(true);
  };

  const C = lang(session?.customer_lang);
  const orbState: OrbState =
    stage === "paid" ? "paid" : recording ? "listening" : speaking ? "speaking" : busy || starting ? "thinking" : "idle";
  const lastCustomer = [...messages].reverse().find((m) => m.role === "customer");
  const lastReply = [...messages]
    .reverse()
    .find((m) => (m.role === "agent" || m.role === "merchant") && m.to !== "merchant");
  const quick = (text: string) => {
    if (!busy && !recording) void sendTurn({ text });
  };
  const chips = [...SUGGESTIONS, ...((session?.item_count ?? 0) > 0 ? ["That's all"] : [])];
  const customerValue = session?.lang_locked ? (session.customer_lang ?? "auto") : customerChoice;

  // The status pill: one short line on what the counter is doing
  const heardIn = session?.lang_locked && C.code !== "en-IN" ? `, ${C.name}` : "";
  const status: { tone: "live" | "off" | "warn" | "good"; label: string } =
    stage === "paid"
      ? { tone: "good", label: "Payment received" }
      : stage === "payment"
        ? { tone: "warn", label: "Waiting for payment" }
        : recording
          ? { tone: "live", label: `Listening${heardIn}` }
          : busy
            ? { tone: "live", label: step ? STEP_LABEL[step] : "Working" }
            : speaking
              ? { tone: "live", label: `Speaking${heardIn}` }
              : handsFree
                ? { tone: "live", label: `Listening${heardIn}` }
              : stage === "merchant"
                ? { tone: "warn", label: "Shopkeeper is packing" }
                : { tone: "off", label: "Mic off" };

  const errorToast = error && (
    <button
      onClick={() => setError(null)}
      className="fade-up absolute left-1/2 top-2 z-30 flex w-[min(560px,calc(100%-32px))] -translate-x-1/2 items-start gap-2 rounded-2xl bg-bad-soft px-4 py-3 text-left text-[15px] text-bad shadow-[inset_0_0_0_1px_rgba(224,70,76,.2)]"
    >
      <span className="flex-1">{error}</span>
      <X className="mt-0.5 size-4 shrink-0" aria-label="Dismiss" />
    </button>
  );

  /* ================================================================ home: before a sale */
  if (!session) {
    const listeningNow = starting || recording;
    return (
      <>
        <TopBar />
        <main className="relative flex min-h-0 flex-1 flex-col items-center px-8 pb-5 text-center">
          {errorToast}

          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center pb-2">
            <div className="flex h-[144px] flex-col items-center justify-end">
              {listeningNow ? (
                <>
                  <h1 className="text-[44px] font-medium leading-[50px] tracking-[-0.025em] text-ink">
                    Listening
                    <span className="dots" aria-hidden>
                      <i>.</i>
                      <i>.</i>
                      <i>.</i>
                    </span>
                  </h1>
                  <p className="fade-up mt-1.5 text-[17px] text-muted">Try “do kilo aata aur ek Parle-G”</p>
                </>
              ) : (
                <>
                  <span
                    className="inline-flex h-8 min-w-[104px] items-center justify-center rounded-full bg-white/90 px-3.5 text-[15px] font-semibold text-[#4a63d8] shadow-[inset_0_0_0_1px_var(--line),0_6px_16px_-10px_rgba(91,124,240,.45)]"
                    aria-hidden
                  >
                    {greeting}
                    <span className="caret" />
                  </span>
                  <h1 className="mt-3 text-[44px] font-medium leading-[50px] tracking-[-0.025em] text-ink">Speak any language.</h1>
                  <p className="prism-text text-[44px] font-medium leading-[50px] tracking-[-0.025em]">Buy from any shop.</p>
                </>
              )}
            </div>

            {/* the orb, and its sound ripples while it listens */}
            <div className="relative mt-6 grid place-items-center">
              <div className="ripples" data-live={listeningNow} aria-hidden>
                {RIPPLES.map((d, i) => (
                  <i key={d} style={{ width: d, height: d, animationDelay: `${i * 0.45}s` }} />
                ))}
              </div>

              <button
                onClick={toggleRecord}
                disabled={starting}
                aria-label="Start a sale"
                className="press relative rounded-full transition-transform hover:scale-[1.02]"
              >
                <Orb state={listeningNow ? "listening" : "idle"} level={level} size={168} />
              </button>
            </div>

            <div className="relative mt-6">
              <span className="cta-glow" aria-hidden />
              <button
                onClick={toggleRecord}
                disabled={starting}
                className={`${btnPrimary} relative h-14 min-w-[256px] gap-3 pl-2.5 pr-6 text-[17px]`}
              >
                <span className="grid size-9 place-items-center rounded-full bg-white/15" aria-hidden>
                  {starting ? <Loader2 className="size-5 animate-spin" /> : <Mic className="size-5" />}
                </span>
                <span className="flex-1 text-left">Start a sale</span>
                <span className="sig-dot" aria-hidden />
              </button>
            </div>
          </div>

          {/* the dock: what it speaks, who it translates between, how it works */}
          <div className="grid w-full shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4">
            <p className="flex items-center gap-2 justify-self-start text-[13px] font-medium text-muted">
              <Languages className="size-4 text-accent" aria-hidden />
              {LANGS.length} languages, just speak
            </p>
            <LangBridge customer={customerChoice} shop={merchantLang} onCustomer={changeCustomerLang} onShop={changeMerchantLang} />
            <button
              onClick={() => setHowOpen(true)}
              className="press flex items-center gap-3 justify-self-end rounded-[18px] bg-white/90 py-2 pl-2 pr-3 text-left shadow-[inset_0_0_0_1px_var(--line),0_8px_24px_-14px_rgba(11,29,58,.18)]"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent" aria-hidden>
                <Route className="size-[18px]" />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold leading-5 text-ink">How a sale works</span>
                <span className="text-xs leading-[18px] text-muted">4 steps, voice to UPI</span>
              </span>
              <ChevronRight className="size-[18px] text-subtle" aria-hidden />
            </button>
          </div>
        </main>

        <Sheet open={howOpen} onClose={() => setHowOpen(false)} side="right" width={440} title="How a sale works">
          <HowItWorks
            onStart={() => {
              setHowOpen(false);
              void startSale(true);
            }}
            onClose={() => setHowOpen(false)}
          />
        </Sheet>
      </>
    );
  }

  /* ================================================================ during a sale */
  const replyText = lastReply ? (textIn(lastReply, C.code) ?? lastReply.text_en) : null;
  const captions = (
    <div className="mt-4 flex min-h-[96px] w-full max-w-[420px] flex-col items-center" aria-live="polite">
      {recording && partial ? (
        <p key="live" className="line-clamp-1 text-[15px] leading-6 text-accent">
          “{partial}…”
        </p>
      ) : (
        lastCustomer && (
          <p key={`c${lastCustomer.id}`} lang={lastCustomer.lang} className="fade-up line-clamp-1 text-[15px] leading-6 text-muted">
            “{lastCustomer.text}”
          </p>
        )
      )}
      {replyText ? (
        <p
          key={`a${lastReply?.id}`}
          lang={C.code}
          className={`fade-up line-clamp-3 text-[19px] font-semibold leading-[27px] tracking-[-0.01em] text-ink ${lastCustomer ? "mt-1" : ""}`}
        >
          {replyText}
        </p>
      ) : (
        <p className="fade-up text-[19px] font-semibold leading-[27px] tracking-[-0.01em] text-ink">What would you like to buy?</p>
      )}
      {!lastCustomer && <p className="mt-1 text-[15px] leading-6 text-muted">Speak in any language</p>}
    </div>
  );

  return (
    <>
      <TopBar
        actions={
          <>
            <button onClick={() => setHistory(true)} className={iconBtn} aria-label="Conversation and languages">
              <MessagesSquare className="size-5" />
            </button>
            {stage !== "paid" && (
              <button onClick={cancelSale} className={quiet}>
                <X className="size-4" strokeWidth={2.2} aria-hidden /> Cancel sale
              </button>
            )}
          </>
        }
      />

      <main className="relative flex min-h-0 flex-1 gap-8 px-8 pt-1">
        {errorToast}

        {/* ------------------------------------------------ left: the customer's zone */}
        <section className="flex min-w-0 flex-1 flex-col items-center text-center">
          {stage === "payment" ? (
            <div className="my-auto flex w-full flex-col items-center">
              <PaymentPanel session={session} simulating={acting} onSimulate={() => act(() => api.simulatePayment(session.id))} />
            </div>
          ) : stage === "paid" ? (
            <div className="my-auto flex w-full flex-col items-center">
              <Orb state="paid" level={0} size={112} />
              <StatusPill tone="good" className="mt-4">
                {status.label}
              </StatusPill>
              <p className="mt-4 text-[32px] font-semibold leading-10 tracking-[-0.02em] text-good">
                {rupees(session.payment?.amount ?? session.total)}
              </p>
              {C.code !== "en-IN" && (
                <p lang={C.code} className="text-[15px] leading-6 text-muted">
                  {C.labels.paid}
                </p>
              )}
              <button onClick={nextCustomer} className={`${btnPrimary} mt-6 h-11 pl-5 pr-4 text-sm`}>
                Next customer <ArrowRight className="size-4" aria-hidden />
                <span className="sig-dot ml-1" aria-hidden />
              </button>
            </div>
          ) : (
            <>
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
                <button
                  onClick={toggleRecord}
                  disabled={busy && !recording}
                  aria-label={recording ? "Pause mic and send" : C.labels.speak}
                  className="press shrink-0 rounded-full"
                >
                  <Orb state={orbState} level={level} size={typing ? 88 : 112} />
                </button>
                <StatusPill tone={status.tone} className="mt-4">
                  {status.label}
                </StatusPill>
                {captions}
              </div>

              <div className="flex w-full max-w-[440px] shrink-0 flex-col items-center gap-2.5 pb-1">
                {typing ? (
                  <>
                    {stage === "shopping" && (
                      <div className="no-scrollbar -mx-1 flex max-w-full gap-2 overflow-x-auto px-1">
                        {chips.map((c) => (
                          <button
                            key={c}
                            onClick={() => quick(c)}
                            disabled={busy}
                            className="press flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-sm font-medium text-ink shadow-[inset_0_0_0_1px_var(--line)] active:bg-surface-2 disabled:opacity-40"
                          >
                            <Sparkles className="size-3.5 text-accent" aria-hidden />
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                    <form onSubmit={submitText} className="fade-up flex w-full items-center gap-2">
                      <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface pl-4 pr-1 shadow-[inset_0_0_0_1px_var(--line-strong)] focus-within:shadow-[inset_0_0_0_2px_var(--accent)]">
                        <input
                          value={typed}
                          onChange={(e) => setTyped(e.target.value)}
                          placeholder="2 kilo tamatar, ek Maggi…"
                          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={busy || !typed.trim()}
                          className="press grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30"
                          aria-label="Send"
                        >
                          {busy ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal className="size-4" />}
                        </button>
                      </div>
                      <button type="button" onClick={() => setTyping(false)} className={`${iconBtn} size-11`} aria-label="Speak instead">
                        <Mic className="size-[18px]" aria-hidden />
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={toggleRecord} disabled={busy && !recording} className={pill}>
                      {recording ? (
                        <Pause className="size-4" fill="currentColor" strokeWidth={0} aria-hidden />
                      ) : busy ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Mic className="size-4" aria-hidden />
                      )}
                      <span>{recording ? "Pause mic" : busy ? "Working…" : "Tap to speak"}</span>
                    </button>
                    <button onClick={startTyping} className={pill}>
                      <Keyboard className="size-4" aria-hidden /> Type instead
                    </button>
                  </div>
                )}
                {!typing && (
                  <p className="text-[13px] leading-5 text-subtle" aria-live="polite">
                    {handsFree
                      ? "Hands-free: keep talking, the mic opens again after each reply"
                      : "Tap once, then just keep talking. The mic stays on for the whole order"}
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        {/* ------------------------------------------------ right: the order */}
        <OrderCard
          session={session}
          shopkeeperHere={!separateScreen}
          busy={acting}
          className="mb-1 w-[380px] shrink-0"
          onQty={(sku, quantity) => act(() => api.updateLine(session.id, sku, { quantity }))}
          onSend={() => act(() => api.sendToMerchant(session.id))}
          onPack={(sku, status) => act(() => api.updateLine(session.id, sku, { status }))}
          onCheckout={() => act(() => api.checkout(session.id))}
        />
      </main>

      <SaleJourney stage={stage ?? "shopping"} className="shrink-0 px-8 pb-4 pt-4" />

      <Sheet
        open={history}
        onClose={() => setHistory(false)}
        side="right"
        width={440}
        title={
          <span>
            Conversation <span className="text-sm font-normal text-muted">· {C.native}</span>
          </span>
        }
      >
        <div className="mb-4">
          <LangBridge
            up={false}
            customer={customerValue}
            shop={session.merchant_lang ?? merchantLang}
            onCustomer={changeCustomerLang}
            onShop={changeMerchantLang}
          />
        </div>
        <ConversationFeed messages={messages} viewer="customer" viewerLang={C.code} onReplay={play} />
      </Sheet>
    </>
  );
}

const HOW = [
  { icon: Mic, title: "Customer speaks", body: "In any Indian language, or typed", by: "Sarvam", tile: "bg-[#eef2fe] text-[#4a63d8]", anim: "icon-pulse" },
  { icon: Sparkles, title: "Basket fills itself", body: "Out-of-stock items get flagged", by: "TarangAI", tile: "bg-[#e6f6fb] text-[#2f8fc4]", anim: "icon-twinkle" },
  { icon: ShoppingBasket, title: "Shopkeeper packs", body: "Order is read out in their language", by: "Sarvam", tile: "bg-warn-soft text-warn", anim: "icon-bob" },
  { icon: QrCode, title: "Customer pays by UPI", body: "QR for the exact total", by: "Cashfree", tile: "bg-good-soft text-good", anim: "" },
];

/** The four steps, as a drawer from the home screen. */
function HowItWorks({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  return (
    <div className="flex flex-col">
      <p className="text-sm text-muted">The customer talks, the shop gets paid.</p>
      <ol className="mt-5 overflow-hidden rounded-2xl shadow-[inset_0_0_0_1px_var(--line)]">
        {HOW.map((s, i) => (
          <li
            key={s.title}
            className={`fade-up flex items-start gap-3.5 p-4 ${i > 0 ? "border-t border-line" : ""}`}
            style={{ animationDelay: `${120 + i * 80}ms` }}
          >
            <span className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl ${s.tile}`}>
              <s.icon className={`size-5 ${s.anim}`} />
              {i === 3 && <span className="scan-line" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-[22px] text-ink">{s.title}</p>
              <p className="mt-0.5 text-[13px] leading-5 text-muted">{s.body}</p>
            </div>
            <span className="shrink-0 text-xs leading-[22px] text-subtle">{s.by}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={onClose} className="press h-11 rounded-full px-4 text-sm font-semibold text-ink active:bg-surface-2">
          Close
        </button>
        <button onClick={onStart} className={`${btnPrimary} h-11 px-5 text-sm`}>
          <Mic className="size-[18px]" aria-hidden /> Start a sale
        </button>
      </div>
    </div>
  );
}
