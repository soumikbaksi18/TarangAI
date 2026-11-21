"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { merchantApi } from "@/lib/api";
import { Recorder } from "@/lib/audio";
import { LANG_BY_CODE } from "@/lib/languages";
import type { ProductDraft } from "@/lib/types";

/** What to say, in the shopkeeper's own language. */
const EXAMPLES: Record<string, string> = {
  "en-IN": "5 kilo tomato, 40 rupees a kilo. 10 packets Parle-G at 10 each.",
  "hi-IN": "पाँच किलो टमाटर, चालीस रुपये किलो। दस पैकेट पारले-जी, दस रुपये का एक।",
  "kn-IN": "ಐದು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಕಿಲೋಗೆ ನಲವತ್ತು ರೂಪಾಯಿ. ಹತ್ತು ಪ್ಯಾಕೆಟ್ ಪಾರ್ಲೆ-ಜಿ, ಒಂದಕ್ಕೆ ಹತ್ತು.",
  "ta-IN": "ஐந்து கிலோ தக்காளி, கிலோ நாற்பது ரூபாய். பத்து பாக்கெட் பார்லே-ஜி, ஒன்று பத்து ரூபாய்.",
  "te-IN": "ఐదు కిలోల టమాటా, కిలో నలభై రూపాయలు. పది ప్యాకెట్లు పార్లే-జి, ఒక్కటి పది.",
  "bn-IN": "পাঁচ কেজি টমেটো, চল্লিশ টাকা কেজি। দশ প্যাকেট পার্লে-জি, দশ টাকা করে।",
  "mr-IN": "पाच किलो टोमॅटो, चाळीस रुपये किलो. दहा पाकीट पारले-जी, दहा रुपयांना एक.",
};

type State = "idle" | "listening" | "thinking";

/**
 * Tap, say the products with price and quantity in any language, and stop talking.
 * Sarvam transcribes and translates; Sarvam-105B turns the sentence into drafts.
 */
export function VoiceCapture({ lang, onDrafts }: { lang?: string; onDrafts: (d: ProductDraft[]) => void }) {
  const [state, setState] = useState<State>("idle");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState<{ transcript: string; english: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recorder | null>(null);
  const stopping = useRef(false);

  useEffect(() => () => rec.current?.cancel(), []);

  const stop = async () => {
    if (!rec.current || stopping.current) return;
    stopping.current = true;
    const r = rec.current;
    rec.current = null;
    const audio = await r.stop();
    stopping.current = false;
    if (!audio) {
      setState("idle");
      setError("Didn't catch that. Tap and speak a little longer.");
      return;
    }
    setState("thinking");
    try {
      const res = await merchantApi.understandVoice({ audio });
      setHeard({ transcript: res.transcript, english: res.text_en });
      if (res.drafts.length) onDrafts(res.drafts);
      else setError(res.transcript ? "Heard you, but couldn't find a product in that. Try naming it with a price." : "Didn't catch that. Try again.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState("idle");
    }
  };

  const start = async () => {
    setError(null);
    setHeard(null);
    const r = new Recorder({ onLevel: setLevel, onAutoStop: () => void stop(), silenceMs: 1800, maxMs: 30000 });
    try {
      await r.start();
      rec.current = r;
      setState("listening");
    } catch {
      setError("Microphone blocked. Allow microphone access, or type instead.");
    }
  };

  const example = EXAMPLES[lang ?? ""] ?? EXAMPLES["en-IN"];
  const langName = LANG_BY_CODE[lang ?? ""]?.native;

  return (
    <div className="flex flex-col items-center pt-4 text-center">
      <div className="relative grid size-52 place-items-center">
        {/* level rings */}
        <span
          className="absolute inset-0 rounded-full bg-gradient-to-br from-lav via-peri to-cyan opacity-40 transition-transform duration-100"
          style={{ transform: `scale(${state === "listening" ? 0.78 + level * 0.32 : 0.72})` }}
          aria-hidden
        />
        <span
          className="absolute inset-6 rounded-full bg-gradient-to-br from-lav via-peri to-cyan opacity-60 transition-transform duration-100"
          style={{ transform: `scale(${state === "listening" ? 0.85 + level * 0.2 : 0.8})` }}
          aria-hidden
        />
        <button
          onClick={state === "listening" ? () => void stop() : () => void start()}
          disabled={state === "thinking"}
          aria-label={state === "listening" ? "Stop" : "Tap and speak"}
          className={`press relative grid size-28 place-items-center rounded-full text-white shadow-[0_18px_40px_-14px_rgba(20,21,26,.7)] ${state === "listening" ? "bg-bad" : "bg-ink"}`}
        >
          {state === "thinking" ? <Loader2 className="size-9 animate-spin" /> : state === "listening" ? <Square className="size-8" fill="currentColor" /> : <Mic className="size-10" />}
        </button>
      </div>

      <p className="mt-2 text-[17px] font-bold text-ink">
        {state === "listening" ? "Listening…" : state === "thinking" ? "Understanding…" : "Tap and say what you're adding"}
      </p>
      <p className="mt-1 text-[13px] text-muted">
        {state === "listening" ? "Stop talking when you're done, or tap to stop." : `Name, quantity and price, in ${langName ?? "any language"} or any other.`}
      </p>

      {!heard && state === "idle" && (
        <div className="mt-5 w-full rounded-3xl bg-surface p-4 text-left shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">For example</p>
          <p className="mt-1 text-[15px] leading-snug text-ink">&ldquo;{example}&rdquo;</p>
        </div>
      )}

      {heard && (
        <div className="mt-5 w-full rounded-3xl bg-surface p-4 text-left shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">You said</p>
          <p className="mt-1 text-[15px] leading-snug text-ink">{heard.transcript || "…"}</p>
          {heard.english && heard.english !== heard.transcript && <p className="mt-1 text-[13px] text-muted">{heard.english}</p>}
        </div>
      )}
      {error && <p className="mt-3 w-full rounded-2xl bg-bad-soft px-4 py-3 text-left text-sm text-bad">{error}</p>}
    </div>
  );
}
