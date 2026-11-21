"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Calculator,
  Check,
  Languages,
  Mic,
  PackageCheck,
  PackageX,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  UserX,
  Volume2,
} from "lucide-react";
import "./pitch.css";

/* ------------------------------------------------------------------ the deck */

const SLIDES = [
  { id: "cover", label: "Cover", dark: false },
  { id: "problem", label: "The problem", dark: false },
  { id: "solution", label: "The solution", dark: false },
  { id: "product", label: "What it is", dark: false },
  { id: "how", label: "How it works", dark: false },
  { id: "hard", label: "The hard part", dark: true },
  { id: "money", label: "The money", dark: false },
  { id: "close", label: "Try it", dark: true },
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

/* letters drifting behind the problem slide: [glyph, lang, x%, y%, depth, size] */
const GLYPHS: [string, string, number, number, number, number][] = [
  ["அ", "ta", 3, 74, -120, 180],
  ["ಕ", "kn", 84, 8, -60, 140],
  ["क", "hi", 72, 62, -180, 220],
  ["త", "te", 14, 70, -40, 120],
  ["ক", "bn", 46, 84, -90, 100],
  ["ગ", "gu", 92, 40, -150, 110],
];

const PROBLEMS = [
  { icon: Languages, glyph: "அ ≠ ಅ", title: "Two languages", line: "Customer speaks Tamil. Shop speaks Kannada." },
  { icon: Calculator, glyph: "40×2+30+?", title: "Mental maths", line: "Rush-hour totals, added up in the head." },
  { icon: PackageX, glyph: "0 left", title: "Silent stockouts", line: "Nothing offered instead. The sale walks out." },
];

const STEPS = [
  { icon: Mic, verb: "Listen", line: "Any language, even romanised", by: "Sarvam STT" },
  { icon: Sparkles, verb: "Think", line: "Matches items to your stock", by: "LLM agent" },
  { icon: Volume2, verb: "Speak", line: "Answers out loud, in kind", by: "Sarvam voice" },
  { icon: PackageCheck, verb: "Hand off", line: "Shopkeeper packs, in theirs", by: "Shop screen" },
  { icon: QrCode, verb: "Collect", line: "Exact total on UPI", by: "Cashfree" },
];

const PIPE = [
  { k: "Heard", v: "“rendu kilo thakkali”" },
  { k: "Understood", v: "2 kg tomato" },
  { k: "Matched", v: "Tomato · ₹40/kg" },
  { k: "Billed in code", v: "₹80" },
];

const HARD = [
  { title: "Mixed, romanised speech", eg: "“rendu kilo thakkali”" },
  { title: "One item, many names", eg: "thakkali · tamatar · ಟೊಮ್ಯಾಟೊ" },
  { title: "Units that snap", eg: "50 g steps · whole packets" },
  { title: "Maths in code, not AI", eg: "2 × ₹40 + ₹30 = ₹110" },
];

/* ------------------------------------------------------------------ bits */

type CSSVars = React.CSSProperties & Record<`--${string}`, string | number>;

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

/** Headline that rises in word by word. `start` continues the stagger across lines. */
function Words({ text, start = 0, grad }: { text: string; start?: number; grad?: "dk" | "lt" }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="pk-w">
            <span className={grad ? `pk-grad-${grad}` : undefined} style={{ "--i": start + i } as CSSVars}>
              {w}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}

/** Parallax layer. `d` = px travelled per viewport of scroll (negative = further away), `m` = px of pointer drift. */
function Px({ d = 0, m = 0, className, style, children, ...rest }: { d?: number; m?: number } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`px ${className ?? ""}`} style={{ "--d": d, "--m": m, ...style } as CSSVars} {...rest}>
      {children}
    </div>
  );
}

/** Counts up to `to` whenever `run` flips on. */
function Count({ to, run, prefix = "" }: { to: number; run: boolean; prefix?: string }) {
  const [n, setN] = useState(to);
  useEffect(() => {
    if (!run) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // already shows `to`
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - k, 4))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, to]);
  return (
    <span className="pk-num">
      {prefix}
      {n}
    </span>
  );
}

function Tick({ delay = 0 }: { delay?: number }) {
  return (
    <svg className="pk-tickdraw" viewBox="0 0 24 24" style={{ "--td": `${delay}ms` } as CSSVars} aria-hidden>
      <circle cx="12" cy="12" r="11" />
      <path d="M7 12.5l3.2 3.2L17 9" />
    </svg>
  );
}

function Wave({ bars = 5 }: { bars?: number }) {
  return (
    <span className="pk-wave" aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} style={{ "--b": i } as CSSVars} />
      ))}
    </span>
  );
}

function Orb({ size = 88 }: { size?: number }) {
  return (
    <span className="pk-orb" style={{ "--s": `${size}px` } as CSSVars} aria-hidden>
      <span className="pk-orb-ring" />
      <span className="pk-orb-ring pk-orb-ring2" />
      <span className="pk-orb-core">
        <Wave />
      </span>
    </span>
  );
}

function Product({ sku, name, price, contain }: { sku: string; name: string; price: string; contain?: boolean }) {
  return (
    <span className="pk-prod">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/products/${sku}.jpg`} alt="" data-contain={contain || undefined} />
      <span>
        {name}
        <b>{price}</b>
      </span>
    </span>
  );
}

function Kicker({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="pk-kicker pk-anim">
      <span className="pk-kicker-n">{String(n).padStart(2, "0")}</span>
      <span className="pk-kicker-rule" aria-hidden />
      {children}
    </p>
  );
}

/* ------------------------------------------------------------------ page */

export function Pitch() {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);

  const go = useCallback((i: number) => {
    const n = Math.max(0, Math.min(SLIDES.length - 1, i));
    document.getElementById(SLIDES[n].id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  /* one loop drives every scroll/pointer-linked value */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    html.classList.add("pk-snap");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slides = [...root.querySelectorAll<HTMLElement>(".pk-slide")];

    const current = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(slides.indexOf(e.target as HTMLElement));
        }),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    // play on arrival, reset once fully gone so it replays next time
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.intersectionRatio >= 0.3) e.target.classList.add("is-in");
          else if (!e.isIntersecting) e.target.classList.remove("is-in");
        }),
      { threshold: [0, 0.3] },
    );
    slides.forEach((s) => {
      current.observe(s);
      seen.observe(s);
    });

    let tx = 0,
      ty = 0,
      mx = 0,
      my = 0,
      raf = 0;
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / innerWidth) * 2 - 1;
      ty = (e.clientY / innerHeight) * 2 - 1;
      root.style.setProperty("--cx", `${e.clientX}px`);
      root.style.setProperty("--cy", `${e.clientY}px`);
    };
    const tick = () => {
      mx += (tx - mx) * 0.07;
      my += (ty - my) * 0.07;
      root.style.setProperty("--mx", mx.toFixed(4));
      root.style.setProperty("--my", my.toFixed(4));
      const vh = innerHeight;
      for (const s of slides) {
        const r = s.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        const p = (r.top + Math.min(r.height, vh) / 2 - vh / 2) / vh;
        s.style.setProperty("--p", p.toFixed(4));
        s.style.setProperty("--out", Math.min(1, Math.max(0, -p * 1.4)).toFixed(4));
      }
      const max = html.scrollHeight - vh;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      raf = requestAnimationFrame(tick);
    };
    if (!reduce) window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);

    // magnetic buttons
    const mags = [...root.querySelectorAll<HTMLElement>(".pk-mag")];
    const magMove = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${(e.clientX - r.left - r.width / 2) * 0.25}px`);
      el.style.setProperty("--gy", `${(e.clientY - r.top - r.height / 2) * 0.35}px`);
    };
    const magOut = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      el.style.setProperty("--gx", "0px");
      el.style.setProperty("--gy", "0px");
    };
    // 3D tilt + glare
    const tilts = [...root.querySelectorAll<HTMLElement>(".pk-tilt")];
    const tiltMove = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * 10}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * 8}deg`);
      el.style.setProperty("--gl-x", `${x * 100}%`);
      el.style.setProperty("--gl-y", `${y * 100}%`);
    };
    const tiltOut = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--rx", "0deg");
    };
    if (!reduce && matchMedia("(hover: hover)").matches) {
      mags.forEach((m) => {
        m.addEventListener("pointermove", magMove);
        m.addEventListener("pointerleave", magOut);
      });
      tilts.forEach((t) => {
        t.addEventListener("pointermove", tiltMove);
        t.addEventListener("pointerleave", tiltOut);
      });
    }

    return () => {
      html.classList.remove("pk-snap");
      current.disconnect();
      seen.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      mags.forEach((m) => {
        m.removeEventListener("pointermove", magMove);
        m.removeEventListener("pointerleave", magOut);
      });
      tilts.forEach((t) => {
        t.removeEventListener("pointermove", tiltMove);
        t.removeEventListener("pointerleave", tiltOut);
      });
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

  const onDark = SLIDES[active]?.dark;
  const at = (id: (typeof SLIDES)[number]["id"]) => SLIDES[active]?.id === id;

  return (
    <div className="pk" ref={rootRef} data-dark={onDark || undefined}>
      {/* ---------------- deck chrome */}
      <div className="pk-progress" aria-hidden>
        <span ref={barRef} />
      </div>

      <header className="pk-bar">
        <Link href="/" aria-label="TarangAI home">
          <Logo />
        </Link>
        <p className="pk-bar-where" aria-live="polite">
          <span className="pk-mono">
            <span className="pk-roll" key={active}>
              {String(active + 1).padStart(2, "0")}
            </span>{" "}
            / {String(SLIDES.length).padStart(2, "0")}
          </span>
          <span className="pk-bar-label" key={`l${active}`}>
            {SLIDES[active]?.label}
          </span>
        </p>
        <Link href="/app" className="pk-btn pk-btn-sm pk-mag">
          <span className="pk-btn-in">
            Try the counter
            <span className="pk-btn-dot" aria-hidden />
          </span>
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
          <div className="pk-bg" aria-hidden>
            <Px d={-260} m={-30} className="pk-blob pk-blob-a" />
            <Px d={-160} m={40} className="pk-blob pk-blob-b" />
            <Px d={-80} m={-20} className="pk-blob pk-blob-c" />
            <div className="pk-gridlines" />
            <i className="pk-grain" />
          </div>

          <div className="pk-wrap pk-cover-grid pk-stage">
            <div className="pk-cover-copy">
              <p className="pk-chip pk-anim">
                <span className="pk-chip-in">
                  <span className="pk-live" aria-hidden />
                  Voice agent for the kirana counter
                </span>
              </p>
              <h1 className="pk-display">
                <Words text="Every customer heard." />
                <br />
                <Words text="Every sale collected." start={3} grad="dk" />
              </h1>
              <p className="pk-lede pk-anim" style={{ "--dl": "520ms" } as CSSVars}>
                Order in any language. Billed from your prices. Paid on UPI.
              </p>
              <div className="pk-ctas pk-anim" style={{ "--dl": "640ms" } as CSSVars}>
                <Link href="/app" className="pk-btn pk-mag">
                  <span className="pk-btn-in">
                    Try the counter
                    <span className="pk-btn-dot" aria-hidden />
                  </span>
                </Link>
                <button className="pk-ghost" onClick={() => go(1)}>
                  Start the deck <ArrowDown size={16} className="pk-bob" />
                </button>
              </div>
            </div>

            {/* the whole pitch, in one scene */}
            <div className="pk-scene" aria-label="One sale, in two languages">
              <Px d={-70} m={-14} className="pk-scene-card pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
                <div className="pk-tilt pk-card">
                  <div className="pk-bubble pk-bubble-c pk-seq" style={{ "--s": 0 } as CSSVars} lang="ta">
                    <span className="pk-who">Customer · தமிழ்</span>
                    ரெண்டு கிலோ தக்காளி, ஒரு பாக்கெட் பால்
                  </div>
                  <div className="pk-bubble pk-bubble-s pk-seq" style={{ "--s": 1 } as CSSVars} lang="kn">
                    <span className="pk-who">Shopkeeper hears · ಕನ್ನಡ</span>
                    ಎರಡು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಒಂದು ಪ್ಯಾಕೆಟ್ ಹಾಲು
                  </div>
                  <div className="pk-basket pk-seq" style={{ "--s": 2 } as CSSVars}>
                    <div className="pk-total">
                      <span>Total</span>
                      <strong>
                        <Count to={110} run={at("cover")} prefix="₹" />
                      </strong>
                    </div>
                    <div className="pk-paid">
                      <Tick delay={2300} />
                      Paid by UPI
                    </div>
                  </div>
                  <i className="pk-glare" aria-hidden />
                </div>
              </Px>

              <Px d={40} m={26} className="pk-float pk-f1">
                <Product sku="VEG001" name="Tomato" price="₹40/kg" />
              </Px>
              <Px d={120} m={38} className="pk-float pk-f2">
                <Product sku="DRY001" name="Milk" price="₹30" contain />
              </Px>
              <Px d={-180} m={-30} className="pk-float pk-f3 pk-far">
                <Product sku="FRT004" name="Mango" price="₹120/kg" />
              </Px>
              <Px d={200} m={46} className="pk-float pk-f4">
                <span className="pk-pill-orb">
                  <Orb size={44} />
                  Listening…
                </span>
              </Px>
              <Px d={-120} m={-22} className="pk-float pk-f5 pk-far" lang="hi">
                <span className="pk-hello">नमस्ते</span>
              </Px>
              <Px d={90} m={30} className="pk-float pk-f6" lang="te">
                <span className="pk-hello">నమస్కారం</span>
              </Px>
            </div>
          </div>

          <div className="pk-marquee" aria-label="Languages TarangAI speaks">
            <ul>
              {[0, 1].map((k) =>
                GREETINGS.map(([g, l]) => (
                  <li key={`${k}${l}`} lang={l} aria-hidden={k === 1 || undefined}>
                    {g}
                  </li>
                )),
              )}
            </ul>
          </div>
        </section>

        {/* ======================================================== 02 problem */}
        <section className="pk-slide" id="problem" aria-labelledby="problem-h">
          <div className="pk-bg" aria-hidden>
            {GLYPHS.map(([g, l, x, y, d, size]) => (
              <Px key={g} d={d} m={d / 8} className="pk-glyph" style={{ left: `${x}%`, top: `${y}%`, fontSize: size }} lang={l}>
                {g}
              </Px>
            ))}
          </div>
          <div className="pk-wrap pk-stage">
            <Kicker n={2}>The problem</Kicker>
            <h2 id="problem-h" className="pk-h">
              <Words text="Sales get lost" />
              <br className="pk-br" /> <Words text="in translation." start={3} grad="dk" />
            </h2>

            <div className="pk-cards3">
              {PROBLEMS.map((p, i) => (
                <Px key={p.title} d={40 + i * 50} className="pk-anim" style={{ "--dl": `${300 + i * 120}ms` } as CSSVars}>
                  <article className="pk-pcard pk-tilt">
                    <span className="pk-pcard-glyph" aria-hidden>
                      {p.glyph}
                    </span>
                    <span className="pk-pcard-i" aria-hidden>
                      <p.icon size={20} strokeWidth={1.8} />
                    </span>
                    <h3>{p.title}</h3>
                    <p>{p.line}</p>
                    <i className="pk-glare" aria-hidden />
                  </article>
                </Px>
              ))}
            </div>
          </div>
        </section>

        {/* ======================================================== 03 solution */}
        <section className="pk-slide pk-soft" id="solution" aria-labelledby="solution-h">
          <div className="pk-bg" aria-hidden>
            <Px d={-200} m={-24} className="pk-blob pk-blob-b" style={{ left: "30%", top: "30%" }} />
          </div>
          <div className="pk-wrap pk-stage pk-center">
            <Kicker n={3}>The solution</Kicker>
            <h2 id="solution-h" className="pk-h">
              <Words text="A teammate who speaks" />
              <br className="pk-br" /> <Words text="both languages." start={4} grad="dk" />
            </h2>

            <div className="pk-bridge" aria-label="Tamil in, Kannada out">
              <Px d={60} m={-10} className="pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
                <div className="pk-bubble pk-bubble-c pk-bridge-b" lang="ta">
                  <span className="pk-who">Customer says</span>
                  ரெண்டு கிலோ தக்காளி
                </div>
              </Px>
              <div className="pk-bridge-mid pk-anim" style={{ "--dl": "450ms" } as CSSVars}>
                <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="pk-bridge-line" aria-hidden>
                  <path d="M0 30 C 60 0, 100 60, 160 30 S 260 0, 320 30 S 380 60, 400 30" />
                  <path d="M0 30 C 60 0, 100 60, 160 30 S 260 0, 320 30 S 380 60, 400 30" className="pk-bridge-flow" />
                </svg>
                <Orb size={84} />
              </div>
              <Px d={-60} m={10} className="pk-anim" style={{ "--dl": "600ms" } as CSSVars}>
                <div className="pk-bubble pk-bubble-s pk-bridge-b" lang="kn">
                  <span className="pk-who">Shopkeeper hears</span>
                  ಎರಡು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ
                </div>
              </Px>
            </div>

            <ul className="pk-pills">
              {["Translates both ways", "Bills from your prices", "Collects on UPI"].map((t, i) => (
                <li key={t} className="pk-anim" style={{ "--dl": `${750 + i * 110}ms` } as CSSVars}>
                  <Check size={15} strokeWidth={2.6} />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ======================================================== 04 what it is */}
        <section className="pk-slide" id="product" aria-labelledby="product-h">
          <div className="pk-wrap pk-stage">
            <Kicker n={4}>What it is</Kicker>
            <div className="pk-head-row">
              <h2 id="product-h" className="pk-h">
                <Words text="One agent." />
                <br className="pk-br" /> <Words text="Three screens." start={2} grad="dk" />
              </h2>
              <p className="pk-sub pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
                Runs in the browser.
                <br />
                Nothing to install.
              </p>
            </div>

            <div className="pk-screens">
              <Px d={30} className="pk-anim" style={{ "--dl": "350ms" } as CSSVars}>
                <Link href="/app" className="pk-screen pk-tilt">
                  <div className="pk-shot pk-shot-counter" aria-hidden>
                    <Orb size={64} />
                    <span className="pk-shot-h">Speak any language.</span>
                    <span className="pk-shot-btn">Start a sale</span>
                  </div>
                  <span className="pk-screen-meta">
                    <span>
                      <b>Counter</b> for the customer
                    </span>
                    <ArrowRight size={16} className="pk-go" />
                  </span>
                  <i className="pk-glare" aria-hidden />
                </Link>
              </Px>

              <Px d={110} className="pk-anim" style={{ "--dl": "470ms" } as CSSVars}>
                <Link href="/app/merchant" className="pk-screen pk-tilt">
                  <div className="pk-shot pk-shot-shop" aria-hidden lang="kn">
                    {[
                      ["ಟೊಮ್ಯಾಟೊ", "2 ಕಿಲೋ"],
                      ["ಹಾಲು", "1 ಪ್ಯಾಕೆಟ್"],
                      ["ಅಕ್ಕಿ", "1 ಕಿಲೋ"],
                    ].map(([n, q], i) => (
                      <span className="pk-shot-row" key={n} style={{ "--r": i } as CSSVars}>
                        <i>
                          <Check size={11} strokeWidth={3.2} />
                        </i>
                        {n} <b>{q}</b>
                      </span>
                    ))}
                    <span className="pk-shot-cta">Request payment</span>
                  </div>
                  <span className="pk-screen-meta">
                    <span>
                      <b>Shopkeeper</b> packs &amp; approves
                    </span>
                    <ArrowRight size={16} className="pk-go" />
                  </span>
                  <i className="pk-glare" aria-hidden />
                </Link>
              </Px>

              <Px d={190} className="pk-anim" style={{ "--dl": "590ms" } as CSSVars}>
                <Link href="/shop" className="pk-screen pk-tilt">
                  <div className="pk-shot pk-shot-phone" aria-hidden>
                    <span className="pk-phone">
                      <span className="pk-phone-scan" />
                      <span className="pk-phone-row" />
                      <span className="pk-phone-row pk-short" />
                    </span>
                  </div>
                  <span className="pk-screen-meta">
                    <span>
                      <b>Merchant app</b> stock by photo
                    </span>
                    <ArrowRight size={16} className="pk-go" />
                  </span>
                  <i className="pk-glare" aria-hidden />
                </Link>
              </Px>
            </div>
          </div>
        </section>

        {/* ======================================================== 05 how it works */}
        <section className="pk-slide pk-soft" id="how" aria-labelledby="how-h">
          <div className="pk-bg" aria-hidden>
            <Px d={-240} className="pk-bignum">5</Px>
          </div>
          <div className="pk-wrap pk-stage">
            <Kicker n={5}>How it works</Kicker>
            <h2 id="how-h" className="pk-h">
              <Words text="Spoken order to paid bill." />
            </h2>

            <ol className="pk-steps">
              <span className="pk-steps-line" aria-hidden>
                <span />
              </span>
              {STEPS.map((s, i) => (
                <li key={s.verb} style={{ "--k": i } as CSSVars}>
                  <span className="pk-step-i">
                    <s.icon size={22} strokeWidth={1.8} />
                  </span>
                  <span className="pk-step-n">{String(i + 1).padStart(2, "0")}</span>
                  <h3>{s.verb}</h3>
                  <p>{s.line}</p>
                  <span className="pk-by">{s.by}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ======================================================== 06 the hard part */}
        <section className="pk-slide pk-dark" id="hard" aria-labelledby="hard-h">
          <div className="pk-bg" aria-hidden>
            <Px d={-220} m={-40} className="pk-glow pk-glow-a" />
            <Px d={-120} m={30} className="pk-glow pk-glow-b" />
            <div className="pk-spot" />
            <div className="pk-dots-bg" />
          </div>
          <div className="pk-wrap pk-stage">
            <Kicker n={6}>The hard part</Kicker>
            <h2 id="hard-h" className="pk-h">
              <Words text="Chat is easy." />
              <br className="pk-br" /> <Words text="Exact bills aren't." start={3} grad="lt" />
            </h2>

            <Px d={50} className="pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
              <div className="pk-pipe" aria-label="How one phrase becomes a bill line">
                {PIPE.map((s, i) => (
                  <Fragment key={s.k}>
                    {i > 0 && (
                      <span className="pk-pipe-link" style={{ "--k": i } as CSSVars} aria-hidden>
                        <i />
                      </span>
                    )}
                    <div className="pk-pipe-step" style={{ "--k": i } as CSSVars} data-end={i === PIPE.length - 1 || undefined}>
                      <span className="pk-pipe-k">{s.k}</span>
                      <span className="pk-pipe-v">{s.v}</span>
                    </div>
                  </Fragment>
                ))}
              </div>
            </Px>

            <div className="pk-hard">
              {HARD.map((h, i) => (
                <Px key={h.title} d={90 + i * 30} className="pk-anim" style={{ "--dl": `${450 + i * 100}ms` } as CSSVars}>
                  <article>
                    <span className="pk-hard-n">{String(i + 1).padStart(2, "0")}</span>
                    <h3>{h.title}</h3>
                    <p className="pk-eg">{h.eg}</p>
                  </article>
                </Px>
              ))}
            </div>
          </div>
        </section>

        {/* ======================================================== 07 money */}
        <section className="pk-slide" id="money" aria-labelledby="money-h">
          <div className="pk-bg" aria-hidden>
            <Px d={-200} m={-20} className="pk-rupee">₹</Px>
          </div>
          <div className="pk-wrap pk-stage">
            <Kicker n={7}>The money</Kicker>
            <div className="pk-head-row">
              <h2 id="money-h" className="pk-h">
                <Words text="Straight to" />
                <br className="pk-br" /> <Words text="the shop." start={2} grad="dk" />
              </h2>
              <p className="pk-sub pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
                We&apos;re software, not a wallet.
                <br />
                We never hold the money.
              </p>
            </div>

            <div className="pk-flow pk-anim" style={{ "--dl": "380ms" } as CSSVars}>
              <span className="pk-flow-line" aria-hidden />
              <span className="pk-coins" aria-hidden>
                {[0, 1, 2].map((c) => (
                  <i key={c} style={{ "--c": c } as CSSVars}>
                    ₹
                  </i>
                ))}
              </span>

              <Px d={40} className="pk-node">
                <span className="pk-node-i">
                  <Smartphone size={24} strokeWidth={1.7} />
                </span>
                <h3>Customer</h3>
                <p>Scans with any UPI app</p>
              </Px>
              <Px d={90} className="pk-node pk-node-mid">
                <span className="pk-node-i">
                  <QrCode size={24} strokeWidth={1.7} />
                </span>
                <h3>Cashfree</h3>
                <p>
                  QR for exactly <Count to={110} run={at("money")} prefix="₹" />
                </p>
              </Px>
              <Px d={140} className="pk-node pk-node-end">
                <span className="pk-node-i">
                  <Store size={24} strokeWidth={1.7} />
                </span>
                <h3>The shop</h3>
                <p>Settles to the merchant</p>
                <span className="pk-toast">
                  <BadgeCheck size={16} strokeWidth={2.2} />
                  Payment received
                </span>
              </Px>
            </div>

            <ul className="pk-guards">
              {[
                [ShieldCheck, "Shopkeeper approves every sale"],
                [PackageCheck, "Only packed items are billed"],
                [UserX, "No customer sign-up"],
              ].map(([Icon, t], i) => {
                const I = Icon as typeof ShieldCheck;
                return (
                  <li key={t as string} className="pk-anim" style={{ "--dl": `${600 + i * 110}ms` } as CSSVars}>
                    <I size={18} strokeWidth={1.9} />
                    {t as string}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ======================================================== 08 close + footer */}
        <section className="pk-slide pk-dark pk-close" id="close" aria-labelledby="close-h">
          <div className="pk-bg" aria-hidden>
            <Px d={-260} m={-50} className="pk-glow pk-glow-a" />
            <Px d={-140} m={40} className="pk-glow pk-glow-c" />
            <div className="pk-spot" />
          </div>
          <div className="pk-wrap pk-close-in pk-stage">
            <div className="pk-anim">
              <Orb size={120} />
            </div>
            <h2 id="close-h" className="pk-display">
              <Words text="Say what" />
              <br className="pk-br" /> <Words text="you need." start={2} grad="lt" />
            </h2>
            <p className="pk-sub pk-anim" style={{ "--dl": "300ms" } as CSSVars}>
              Try <em>“rendu kilo thakkali, oru paal”</em>, then <em>“that&apos;s all”</em>.
            </p>
            <div className="pk-ctas pk-anim" style={{ "--dl": "420ms" } as CSSVars}>
              <Link href="/app" className="pk-btn pk-btn-lt pk-mag">
                <span className="pk-btn-in">
                  Try the counter
                  <span className="pk-btn-dot" aria-hidden />
                </span>
              </Link>
              <Link href="/app/merchant" className="pk-ghost">
                Shopkeeper screen <ArrowRight size={16} className="pk-go" />
              </Link>
              <Link href="/shop" className="pk-ghost">
                Merchant app <ArrowRight size={16} className="pk-go" />
              </Link>
            </div>
          </div>

          <footer className="pk-foot">
            <div className="pk-wrap pk-foot-in">
              <Logo />
              <span>Built with Sarvam AI &amp; Cashfree Payments</span>
              <span className="pk-mono">
                <kbd>↑</kbd> <kbd>↓</kbd> to move · © 2026
              </span>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
