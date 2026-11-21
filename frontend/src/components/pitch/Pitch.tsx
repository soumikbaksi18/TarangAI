"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import "./pitch.css";

/* ------------------------------------------------------------------ the deck */

const SLIDES = [
  { id: "cover", label: "Cover" },
  { id: "problem", label: "The problem" },
  { id: "solution", label: "The solution" },
  { id: "product", label: "What it is" },
  { id: "how", label: "How it works" },
  { id: "hard", label: "The hard part" },
  { id: "money", label: "Where the money moves" },
  { id: "close", label: "Try it" },
] as const;

const GREETINGS = [
  ["नमस्ते", "hi"],
  ["வணக்கம்", "ta"],
  ["ನಮಸ್ಕಾರ", "kn"],
  ["నమస్కారం", "te"],
  ["নমস্কার", "bn"],
  ["नमस्कार", "mr"],
  ["નમસ્તે", "gu"],
  ["നമസ്കാരം", "ml"],
  ["ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "pa"],
  ["ନମସ୍କାର", "or"],
  ["Hello", "en"],
] as const;

const PROBLEMS = [
  {
    tag: "Language",
    title: "The customer and the shopkeeper don't share a language",
    body: "In a city like Bengaluru, the next customer might speak Tamil, Telugu, Hindi or Bengali. The shopkeeper speaks one or two of them. Orders get pointed at, repeated, guessed.",
  },
  {
    tag: "Maths",
    title: "Totals are added up in the head, at rush hour",
    body: "Two kilos at forty, a packet at thirty, the queue growing. Small mistakes cost the shop or the customer, and nobody can check them afterwards.",
  },
  {
    tag: "Stock",
    title: "Out of stock quietly becomes a lost sale",
    body: "When an item has run out, nobody has time to suggest something else. The customer walks out with half their list.",
  },
];

const BEFORE_AFTER = [
  ["Customer speaks Tamil, shop speaks Kannada", "Each hears the other in their own language"],
  ["Totals worked out in the head", "Every line and the total come from the shop's own prices"],
  ["Out of stock means a lost item", "Flagged instantly, with an alternative offered"],
  ["“Did the payment go through?”", "A QR for the exact total; both sides hear “payment received”"],
];

const STEPS = [
  {
    verb: "Listen",
    body: "The customer speaks in any Indian language, or types, even romanised. Speech-to-text transcribes it and detects the language.",
    by: "Sarvam speech-to-text",
  },
  {
    verb: "Think",
    body: "An agent with tools finds each item in the shop's inventory by any of its names and fills the basket live. Missing items are flagged, with an alternative.",
    by: "LLM agent + inventory tools",
  },
  {
    verb: "Speak",
    body: "The agent answers in the customer's language, out loud, so nobody has to read a screen.",
    by: "Sarvam translate + voice",
  },
  {
    verb: "Hand off",
    body: "“That's all” sends the order to the shopkeeper in their language, read aloud. They tick each item packed or out of stock.",
    by: "Shopkeeper screen",
  },
  {
    verb: "Collect",
    body: "The shopkeeper requests payment. A UPI QR appears for the exact total, and both sides hear when it's paid.",
    by: "Cashfree UPI",
  },
];

const HARD = [
  {
    title: "Mixed, romanised speech",
    eg: "“rendu kilo thakkali”",
    body: "Tamil words in English letters, with English numbers mixed in. The language is detected from the audio, and the words are translated before anything is matched.",
  },
  {
    title: "One item, many names",
    eg: "thakkali · tamatar · ಟೊಮ್ಯಾಟೊ · tomato",
    body: "Fuzzy search runs across every name of every item in every language. New products get their names in six languages, plus romanised spellings, when they're added.",
  },
  {
    title: "Quantities and units",
    eg: "“do kilo”, “half kg”, “ek packet”",
    body: "Quantities snap to the item's unit: 50 g steps for loose produce, whole packets for packaged goods. No 1.37 kg of rice.",
  },
  {
    title: "Money can't be approximate",
    eg: "2 × ₹40 + 1 × ₹30 = ₹110",
    body: "The language model never does the arithmetic. Line totals and the basket total are computed in code from the shop's own price list.",
  },
];

/* ------------------------------------------------------------------ bits */

function Logo() {
  return (
    <span className="pk-logo">
      <svg viewBox="0 0 17 20" fill="currentColor" aria-hidden>
        <rect x="0" y="6" width="4" height="8" />
        <rect x="6.5" y="0" width="4" height="20" />
        <rect x="13" y="3.5" width="4" height="13" />
      </svg>
      TarangAI
    </span>
  );
}

function Arrow({ dir = "right" }: { dir?: "right" | "down" }) {
  return (
    <svg viewBox="0 0 16 16" className="pk-arrow" data-dir={dir} aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Kicker({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="pk-kicker">
      <span className="pk-kicker-n">{String(n).padStart(2, "0")}</span>
      <span className="pk-kicker-rule" aria-hidden />
      {children}
    </p>
  );
}

function Glass() {
  return (
    <div className="pk-glass" aria-hidden>
      <div className="pk-flutes">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <i className="pk-bloom pk-b1" />
      <i className="pk-bloom pk-b2" />
      <i className="pk-bloom pk-b3" />
      <i className="pk-veil" />
      <i className="pk-grain" />
      <i className="pk-fade" />
    </div>
  );
}

function Line({ sku, name, qty, price, out }: { sku: string; name: string; qty: string; price: string; out?: boolean }) {
  return (
    <div className="pk-line" data-out={out || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/products/${sku}.jpg`} alt="" />
      <span className="pk-line-nm">
        {name}
        <small>{qty}</small>
      </span>
      <span className="pk-line-pr">{price}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function Pitch() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);

  const go = useCallback((i: number) => {
    const n = Math.max(0, Math.min(SLIDES.length - 1, i));
    document.getElementById(SLIDES[n].id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    html.classList.add("pk-snap");

    const slides = [...root.querySelectorAll<HTMLElement>(".pk-slide")];

    // Which slide owns the middle of the screen
    const current = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(slides.indexOf(e.target as HTMLElement));
        }),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    // Animate each slide in, once
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            seen.unobserve(e.target);
          }
        }),
      { threshold: 0.18 },
    );
    slides.forEach((s) => {
      current.observe(s);
      seen.observe(s);
    });

    const onScroll = () => {
      const max = html.scrollHeight - innerHeight;
      setProgress(max > 0 ? scrollY / max : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      html.classList.remove("pk-snap");
      current.disconnect();
      seen.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Keyboard: like a deck
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const next = ["ArrowDown", "PageDown", "ArrowRight", "j"].includes(e.key) || (e.key === " " && !e.shiftKey && t?.tagName !== "BUTTON" && t?.tagName !== "A");
      const prev = ["ArrowUp", "PageUp", "ArrowLeft", "k"].includes(e.key) || (e.key === " " && e.shiftKey);
      if (next || prev || e.key === "Home" || e.key === "End") e.preventDefault();
      if (next) go(active + 1);
      else if (prev) go(active - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(SLIDES.length - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, go]);

  const onDark = SLIDES[active]?.id === "hard";

  return (
    <div className="pk" ref={rootRef} data-dark={onDark || undefined}>
      {/* ---------------- deck chrome */}
      <div className="pk-progress" aria-hidden>
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <header className="pk-bar">
        <Link href="/" aria-label="TarangAI home">
          <Logo />
        </Link>
        <p className="pk-bar-where" aria-live="polite">
          <span className="pk-mono">
            {String(active + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </span>
          <span className="pk-bar-label">{SLIDES[active]?.label}</span>
        </p>
        <Link href="/app" className="pk-btn pk-btn-sm">
          Try the counter
          <span className="pk-btn-dot" aria-hidden />
        </Link>
      </header>

      <nav className="pk-rail" aria-label="Slides">
        {SLIDES.map((s, i) => (
          <button key={s.id} onClick={() => go(i)} aria-current={i === active ? "step" : undefined} aria-label={`${i + 1}. ${s.label}`}>
            <span className="pk-rail-label">{s.label}</span>
            <span className="pk-rail-tick" aria-hidden />
          </button>
        ))}
      </nav>

      <main>
        {/* ======================================================== 01 cover */}
        <section className="pk-slide pk-cover" id="cover" aria-label="Cover">
          <Glass />
          <div className="pk-wrap pk-cover-grid">
            <div className="pk-cover-copy">
              <p className="pk-chip pk-anim">
                <span className="pk-chip-in">
                  <span className="pk-live" aria-hidden />
                  Voice agent for the kirana counter
                </span>
              </p>
              <h1 className="pk-anim" style={{ ["--d" as string]: "80ms" }}>
                Every customer heard.
                <br />
                <span className="pk-grad">Every sale collected.</span>
              </h1>
              <p className="pk-lede pk-anim" style={{ ["--d" as string]: "160ms" }}>
                Customers order in their language. Shopkeepers sell in theirs. TarangAI translates, bills and collects
                on UPI in between.
              </p>
              <div className="pk-ctas pk-anim" style={{ ["--d" as string]: "240ms" }}>
                <Link href="/app" className="pk-btn">
                  Try the counter
                  <span className="pk-btn-dot" aria-hidden />
                </Link>
                <button className="pk-ghost" onClick={() => go(1)}>
                  Start the deck <Arrow dir="down" />
                </button>
              </div>
            </div>

            {/* the whole pitch, in one card */}
            <div className="pk-cover-card pk-anim" style={{ ["--d" as string]: "320ms" }} aria-label="One sale, in two languages">
              <div className="pk-bubble pk-bubble-c" lang="ta">
                <span className="pk-who">Customer · தமிழ்</span>
                ரெண்டு கிலோ தக்காளி, ஒரு பாக்கெட் பால்
              </div>
              <div className="pk-bubble pk-bubble-s" lang="kn">
                <span className="pk-who">Shopkeeper hears · ಕನ್ನಡ</span>
                ಎರಡು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು
              </div>
              <div className="pk-basket">
                <Line sku="VEG001" name="Tomato" qty="2 kg × ₹40" price="₹80" />
                <Line sku="DRY001" name="Milk" qty="1 packet × ₹30" price="₹30" />
                <div className="pk-total">
                  <span>Total</span>
                  <strong>₹110</strong>
                </div>
                <div className="pk-paid">
                  <span className="pk-tick" aria-hidden />
                  Paid by UPI
                </div>
              </div>
            </div>
          </div>

          <div className="pk-wrap pk-cover-foot">
            <ul className="pk-greets" aria-label="Languages TarangAI speaks">
              {GREETINGS.map(([g, l]) => (
                <li key={l} lang={l}>
                  {g}
                </li>
              ))}
            </ul>
            <p className="pk-hint">
              <kbd>↓</kbd> next slide
            </p>
          </div>
        </section>

        {/* ======================================================== 02 problem */}
        <section className="pk-slide" id="problem" aria-labelledby="problem-h">
          <div className="pk-wrap">
            <Kicker n={2}>The problem</Kicker>
            <h2 id="problem-h" className="pk-h pk-anim">
              At a busy counter, language and maths
              <br className="pk-br" /> quietly cost sales.
            </h2>

            <div className="pk-split">
              <ol className="pk-problems">
                {PROBLEMS.map((p, i) => (
                  <li key={p.tag} className="pk-anim" style={{ ["--d" as string]: `${120 + i * 90}ms` }}>
                    <span className="pk-problem-n">{i + 1}</span>
                    <div>
                      <p className="pk-tag">{p.tag}</p>
                      <h3>{p.title}</h3>
                      <p>{p.body}</p>
                    </div>
                  </li>
                ))}
              </ol>

              {/* the same moment, without TarangAI */}
              <figure className="pk-scene pk-anim" style={{ ["--d" as string]: "200ms" }}>
                <figcaption>The same order, today</figcaption>
                <div className="pk-bubble pk-bubble-c" lang="ta">
                  <span className="pk-who">Customer · தமிழ்</span>
                  ரெண்டு கிலோ தக்காளி, ஒரு பால், ஒரு மாம்பழம்
                </div>
                <div className="pk-bubble pk-bubble-lost">
                  <span className="pk-who">Shopkeeper · speaks Kannada</span>
                  <span className="pk-dots" aria-label="Doesn't understand">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
                <div className="pk-scrawl" aria-label="Total worked out by hand">
                  <span>40 × 2</span>
                  <span>+ 30</span>
                  <span>+ ?</span>
                  <strong>= ₹ ??</strong>
                </div>
                <p className="pk-scene-out">
                  <span className="pk-x" aria-hidden />
                  Mango: out of stock. Nothing offered instead.
                </p>
              </figure>
            </div>
          </div>
        </section>

        {/* ======================================================== 03 solution */}
        <section className="pk-slide pk-soft" id="solution" aria-labelledby="solution-h">
          <div className="pk-wrap">
            <Kicker n={3}>The solution</Kicker>
            <h2 id="solution-h" className="pk-h pk-anim">
              A teammate behind the counter
              <br className="pk-br" /> who speaks <span className="pk-grad">both languages.</span>
            </h2>
            <p className="pk-sub pk-anim" style={{ ["--d" as string]: "80ms" }}>
              TarangAI listens to the customer, builds the bill from the shop&apos;s own stock and prices, tells the
              shopkeeper what to pack in their language, and collects the exact amount on UPI.
            </p>

            <div className="pk-ba pk-anim" style={{ ["--d" as string]: "160ms" }} role="table" aria-label="Before and after TarangAI">
              <div className="pk-ba-row pk-ba-head" role="row">
                <span role="columnheader">Today</span>
                <span role="columnheader" aria-hidden />
                <span role="columnheader">
                  With <strong>TarangAI</strong>
                </span>
              </div>
              {BEFORE_AFTER.map(([b, a]) => (
                <div className="pk-ba-row" role="row" key={b}>
                  <span role="cell" className="pk-ba-b">
                    {b}
                  </span>
                  <span role="cell" className="pk-ba-arrow" aria-hidden>
                    <Arrow />
                  </span>
                  <span role="cell" className="pk-ba-a">
                    <span className="pk-check" aria-hidden />
                    {a}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ======================================================== 04 what it is */}
        <section className="pk-slide" id="product" aria-labelledby="product-h">
          <div className="pk-wrap">
            <Kicker n={4}>What it is</Kicker>
            <div className="pk-head-row">
              <h2 id="product-h" className="pk-h pk-anim">
                One voice agent.
                <br className="pk-br" /> Three screens.
              </h2>
              <p className="pk-sub pk-anim" style={{ ["--d" as string]: "80ms" }}>
                It runs in the browser: on a 7-inch counter display, a tablet, a laptop or the shopkeeper&apos;s phone.
                No app to install, no customer sign-up.
              </p>
            </div>

            <div className="pk-products">
              <article className="pk-product pk-anim" style={{ ["--d" as string]: "120ms" }}>
                <div className="pk-shot pk-shot-counter" aria-hidden>
                  <span className="pk-orb" />
                  <span className="pk-shot-h">Speak any language.</span>
                  <span className="pk-shot-btn">Start a sale</span>
                </div>
                <p className="pk-tag">For the customer</p>
                <h3>Counter display</h3>
                <p>Push-to-talk, the basket filling live in the customer&apos;s language, and the payment QR.</p>
                <Link href="/app" className="pk-link">
                  Open the counter <Arrow />
                </Link>
              </article>

              <article className="pk-product pk-anim" style={{ ["--d" as string]: "200ms" }}>
                <div className="pk-shot pk-shot-shop" aria-hidden lang="kn">
                  <span className="pk-shot-row" data-on>
                    <i /> ಟೊಮ್ಯಾಟೊ <b>2 ಕಿಲೋ</b>
                  </span>
                  <span className="pk-shot-row" data-on>
                    <i /> ಹಾಲು <b>1 ಪ್ಯಾಕೆಟ್</b>
                  </span>
                  <span className="pk-shot-row">
                    <i /> ಅಕ್ಕಿ <b>1 ಕಿಲೋ</b>
                  </span>
                  <span className="pk-shot-cta">Request payment</span>
                </div>
                <p className="pk-tag">For the shopkeeper</p>
                <h3>Shopkeeper screen</h3>
                <p>The order in their language, read aloud. Tick packed or out of stock, request payment, talk back.</p>
                <Link href="/app/merchant" className="pk-link">
                  Open the shopkeeper screen <Arrow />
                </Link>
              </article>

              <article className="pk-product pk-anim" style={{ ["--d" as string]: "280ms" }}>
                <div className="pk-shot pk-shot-phone" aria-hidden>
                  <span className="pk-phone">
                    <span className="pk-phone-scan" />
                    <span className="pk-phone-row" />
                    <span className="pk-phone-row pk-short" />
                  </span>
                </div>
                <p className="pk-tag">For the owner</p>
                <h3>Merchant app</h3>
                <p>Set up the shop and manage stock. Add products by photo, by voice, or by typing in any language.</p>
                <Link href="/shop" className="pk-link">
                  Open the merchant app <Arrow />
                </Link>
              </article>
            </div>
          </div>
        </section>

        {/* ======================================================== 05 how it works */}
        <section className="pk-slide pk-soft" id="how" aria-labelledby="how-h">
          <div className="pk-wrap">
            <Kicker n={5}>How it works</Kicker>
            <h2 id="how-h" className="pk-h pk-anim">
              From a spoken order to a paid bill,
              <br className="pk-br" /> in five steps.
            </h2>

            <ol className="pk-steps">
              {STEPS.map((s, i) => (
                <li key={s.verb} className="pk-anim" style={{ ["--d" as string]: `${100 + i * 90}ms` }}>
                  <span className="pk-step-n">{String(i + 1).padStart(2, "0")}</span>
                  <h3>{s.verb}</h3>
                  <p>{s.body}</p>
                  <span className="pk-by">{s.by}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ======================================================== 06 the hard part */}
        <section className="pk-slide pk-dark" id="hard" aria-labelledby="hard-h">
          <div className="pk-wrap">
            <Kicker n={6}>The hard part</Kicker>
            <h2 id="hard-h" className="pk-h pk-anim">
              The hard part isn&apos;t the chat.
              <br className="pk-br" /> It&apos;s getting the order <span className="pk-grad-lt">exactly right.</span>
            </h2>

            {/* one utterance, all the way to a rupee amount */}
            <div className="pk-pipe pk-anim" style={{ ["--d" as string]: "100ms" }} aria-label="How one phrase becomes a bill line">
              <div className="pk-pipe-step">
                <span className="pk-pipe-k">Heard · Tamil, romanised</span>
                <span className="pk-pipe-v">“rendu kilo thakkali”</span>
              </div>
              <Arrow />
              <div className="pk-pipe-step">
                <span className="pk-pipe-k">Understood</span>
                <span className="pk-pipe-v">two kilo tomato</span>
              </div>
              <Arrow />
              <div className="pk-pipe-step">
                <span className="pk-pipe-k">Matched in stock</span>
                <span className="pk-pipe-v">Tomato · ₹40/kg</span>
              </div>
              <Arrow />
              <div className="pk-pipe-step pk-pipe-end">
                <span className="pk-pipe-k">Billed, in code</span>
                <span className="pk-pipe-v">2 kg × ₹40 = ₹80</span>
              </div>
            </div>

            <div className="pk-hard">
              {HARD.map((h, i) => (
                <article key={h.title} className="pk-anim" style={{ ["--d" as string]: `${180 + i * 80}ms` }}>
                  <h3>{h.title}</h3>
                  <p className="pk-eg">{h.eg}</p>
                  <p>{h.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ======================================================== 07 money */}
        <section className="pk-slide" id="money" aria-labelledby="money-h">
          <div className="pk-wrap">
            <Kicker n={7}>Where the money moves</Kicker>
            <div className="pk-head-row">
              <h2 id="money-h" className="pk-h pk-anim">
                The money goes
                <br className="pk-br" /> straight to the shop.
              </h2>
              <p className="pk-sub pk-anim" style={{ ["--d" as string]: "80ms" }}>
                TarangAI is software, not a wallet. It never holds the customer&apos;s money. It only asks for the
                right amount, at the right moment.
              </p>
            </div>

            <div className="pk-flow pk-anim" style={{ ["--d" as string]: "140ms" }}>
              <div className="pk-node">
                <span className="pk-node-i" aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
                    <path d="M10.5 18.5h3" />
                  </svg>
                </span>
                <h3>Customer</h3>
                <p>Scans the QR with any UPI app and pays the exact total.</p>
              </div>

              <div className="pk-edge">
                <span className="pk-edge-line" aria-hidden />
                <span className="pk-edge-lbl">₹110 via UPI</span>
              </div>

              <div className="pk-node pk-node-mid">
                <span className="pk-node-i" aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <path d="M14 14h3v3h-3zM18 18h3v3h-3z" />
                  </svg>
                </span>
                <h3>Cashfree</h3>
                <p>Creates an order for the exact amount and a dynamic UPI QR on the shop&apos;s own terminal.</p>
              </div>

              <div className="pk-edge">
                <span className="pk-edge-line" aria-hidden />
                <span className="pk-edge-lbl">Settles</span>
              </div>

              <div className="pk-node pk-node-end">
                <span className="pk-node-i" aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <path d="M3 10 12 4l9 6" />
                    <path d="M5 10v10h14V10" />
                    <path d="M10 20v-5h4v5" />
                  </svg>
                </span>
                <h3>The shop</h3>
                <p>Money lands in the merchant&apos;s Cashfree account. Not ours.</p>
              </div>

              <div className="pk-return">
                <span className="pk-return-line" aria-hidden />
                <p>
                  <span className="pk-tick" aria-hidden />
                  <span>
                    Cashfree confirms the payment, the counter turns green, and both sides hear{" "}
                    <strong>“payment received”</strong> in their own language.
                  </span>
                </p>
              </div>
            </div>

            <ul className="pk-guards">
              <li className="pk-anim" style={{ ["--d" as string]: "220ms" }}>
                <h3>The shopkeeper approves every sale</h3>
                <p>Nothing is charged until they press “Request payment”.</p>
              </li>
              <li className="pk-anim" style={{ ["--d" as string]: "290ms" }}>
                <h3>Only what was packed is billed</h3>
                <p>Items marked out of stock drop out of the total before the QR is made.</p>
              </li>
              <li className="pk-anim" style={{ ["--d" as string]: "360ms" }}>
                <h3>No customer accounts</h3>
                <p>Customers never sign up or share a phone number to buy.</p>
              </li>
            </ul>
          </div>
        </section>

        {/* ======================================================== 08 close + footer */}
        <section className="pk-slide pk-close" id="close" aria-labelledby="close-h">
          <Glass />
          <div className="pk-wrap pk-close-in">
            <Kicker n={8}>Try it</Kicker>
            <h2 id="close-h" className="pk-h pk-anim">
              Open the counter and
              <br className="pk-br" /> say what you need.
            </h2>
            <p className="pk-sub pk-anim" style={{ ["--d" as string]: "80ms" }}>
              Try <em>“rendu kilo thakkali, oru paal”</em>, then say <em>“that&apos;s all”</em>.
            </p>
            <div className="pk-ctas pk-anim" style={{ ["--d" as string]: "160ms" }}>
              <Link href="/app" className="pk-btn">
                Try the counter
                <span className="pk-btn-dot" aria-hidden />
              </Link>
              <Link href="/app/merchant" className="pk-ghost">
                Shopkeeper screen <Arrow />
              </Link>
              <Link href="/shop" className="pk-ghost">
                Merchant app <Arrow />
              </Link>
            </div>
          </div>

          <footer className="pk-foot">
            <div className="pk-wrap pk-foot-in">
              <div className="pk-foot-brand">
                <Logo />
                <p>A voice agent behind the kirana counter.</p>
              </div>
              <nav className="pk-foot-nav" aria-label="Footer">
                <div>
                  <p>Product</p>
                  <Link href="/app">Counter</Link>
                  <Link href="/app/merchant">Shopkeeper</Link>
                  <Link href="/app/inventory">Inventory</Link>
                  <Link href="/shop">Merchant app</Link>
                </div>
                <div>
                  <p>This deck</p>
                  {SLIDES.slice(1, 7).map((s, i) => (
                    <button key={s.id} onClick={() => go(i + 1)}>
                      {s.label}
                    </button>
                  ))}
                </div>
                <div>
                  <p>Built with</p>
                  <span>Sarvam AI</span>
                  <span>Cashfree Payments</span>
                </div>
              </nav>
            </div>
            <div className="pk-wrap pk-foot-base">
              <span>© 2026 TarangAI</span>
              <span className="pk-mono">
                <kbd>↑</kbd> <kbd>↓</kbd> to move between slides
              </span>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
