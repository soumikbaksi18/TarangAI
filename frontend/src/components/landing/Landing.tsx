"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Features } from "./Features";
import { DeviceModel } from "./DeviceModel";
import "./landing.css";

/** What Tarang does, scrolling above the headline. */
const TICKER = ["Voice billing", "Live translation", "Stock matching", "Shopkeeper readout", "UPI checkout", "11 languages"];

const ALL_LANGS = [
  { native: "English", greet: "Hello", name: "English" },
  { native: "हिन्दी", greet: "नमस्ते", name: "Hindi" },
  { native: "தமிழ்", greet: "வணக்கம்", name: "Tamil" },
  { native: "ಕನ್ನಡ", greet: "ನಮಸ್ಕಾರ", name: "Kannada" },
  { native: "తెలుగు", greet: "నమస్కారం", name: "Telugu" },
  { native: "বাংলা", greet: "নমস্কার", name: "Bengali" },
  { native: "मराठी", greet: "नमस्कार", name: "Marathi" },
  { native: "ગુજરાતી", greet: "નમસ્તે", name: "Gujarati" },
  { native: "മലയാളം", greet: "നമസ്കാരം", name: "Malayalam" },
  { native: "ਪੰਜਾਬੀ", greet: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", name: "Punjabi" },
  { native: "ଓଡ଼ିଆ", greet: "ନମସ୍କାର", name: "Odia" },
];

const STEPS = [
  { n: "01", title: "Customer speaks", body: "In their own language, or types it. No app, no sign-up.", by: "Sarvam speech" },
  { n: "02", title: "Basket fills itself", body: "Items are matched to your stock. Out-of-stock lines get flagged before you pack.", by: "TarangAI" },
  { n: "03", title: "Shopkeeper packs", body: "The order is read out in your language, line by line, with quantities.", by: "Sarvam voice" },
  { n: "04", title: "Customer pays by UPI", body: "A QR for the exact total. The counter turns green when the money lands.", by: "Cashfree" },
];

const MERCHANT = [
  { title: "Hear orders in your language", body: "A Tamil customer, a Kannada shopkeeper. Each hears the other in their own tongue." },
  { title: "Your stock, your prices", body: "Edit items and prices from the inventory screen. Tarang only sells what you have." },
  { title: "One screen or two", body: "Run everything on the counter display, or pack from your own phone." },
  { title: "Exact totals, every time", body: "No mental maths at rush hour. Every line and the total are on screen before payment." },
];

/** The two platforms Tarang runs on, and exactly what each one does in the product. */
const PARTNERS = [
  {
    key: "sarvam",
    logo: "/brands/sarvam.svg",
    name: "Sarvam AI",
    href: "https://www.sarvam.ai",
    role: "Voice, language and AI",
    body: "Every word Tarang hears, understands, translates and speaks runs on Sarvam's models, built for Indian languages.",
    stat: "11",
    statLabel: "languages heard and spoken",
    uses: [
      ["Saaras", "speech-to-text"],
      ["Sarvam-105B", "the agent's brain"],
      ["Sarvam Translate", "both sides of the counter"],
      ["Mayura", "language detection"],
      ["Bulbul", "natural voice replies"],
      ["Vision", "reads product packs"],
    ],
  },
  {
    key: "cashfree",
    logo: "/brands/cashfree.svg",
    name: "Cashfree Payments",
    href: "https://www.cashfree.com",
    role: "UPI payments",
    body: "Every sale becomes a Cashfree order for the exact total, collected on UPI and settled straight to the shop.",
    stat: "₹0",
    statLabel: "held by Tarang, money goes to the shop",
    uses: [
      ["Terminals", "shop onboarding"],
      ["Orders", "exact basket total"],
      ["Dynamic UPI QR", "scan with any UPI app"],
      ["Payment links", "tap to pay"],
      ["Webhooks", "signed, instant confirmation"],
      ["Payment status", "the counter turns green when paid"],
    ],
  },
] as const;

const TRUST = [
  { title: "Money goes to your UPI", body: "Payments are collected through Cashfree and settle to the shop, not to us." },
  { title: "No customer accounts", body: "Customers never sign up or share a phone number to buy." },
  { title: "You approve every sale", body: "Nothing is charged until the shopkeeper sends the order to payment." },
];

/**
 * The background glow's shape by scroll depth (q = scrolled screens). It grows a little past the hero, then
 * holds as a soft glow from the top, so the statement below sits on light, not a full blue screen.
 */
const KEYS = [
  { q: 0, tip: 0.3, half: 0.34, soft: 0.22 },
  { q: 0.03, tip: 0.45, half: 0.38, soft: 0.26 },
  { q: 0.08, tip: 0.56, half: 0.42, soft: 0.28 },
  { q: 0.2, tip: 0.62, half: 0.46, soft: 0.3 },
];

type Char = { el: HTMLElement; i: number; n: number; hl: boolean };

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function hexRgb(hex: string) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] as const;
}

function mixHex(a: string, b: string, t: number) {
  const A = hexRgb(a);
  const B = hexRgb(b);
  const u = smoothstep(t);
  return [
    Math.round(lerp(A[0], B[0], u)),
    Math.round(lerp(A[1], B[1], u)),
    Math.round(lerp(A[2], B[2], u)),
  ] as const;
}

function rgba(rgb: readonly [number, number, number], a: number) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

function sampleKeys(q: number) {
  if (q <= KEYS[0].q) return { tip: KEYS[0].tip, half: KEYS[0].half, soft: KEYS[0].soft };
  if (q >= KEYS[KEYS.length - 1].q) {
    const k = KEYS[KEYS.length - 1];
    return { tip: k.tip, half: k.half, soft: k.soft };
  }
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i];
    const b = KEYS[i + 1];
    if (q >= a.q && q <= b.q) {
      const t = (q - a.q) / (b.q - a.q);
      return {
        tip: lerp(a.tip, b.tip, t),
        half: lerp(a.half, b.half, t),
        soft: lerp(a.soft, b.soft, t),
      };
    }
  }
  return { tip: KEYS[0].tip, half: KEYS[0].half, soft: KEYS[0].soft };
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-9;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return Math.hypot(px - qx, py - qy);
}

function splitLetters(root: HTMLElement): Char[] {
  // React Strict Mode remounts effects without resetting DOM — never nest a second split.
  const existing = [...root.querySelectorAll<HTMLElement>(".c")];
  if (existing.length) {
    for (const el of existing) {
      if (el.querySelector(".c")) {
        el.style.opacity = "";
        el.style.filter = "";
        el.style.color = "";
      }
    }
    const leaves = existing.filter((el) => !el.querySelector(".c"));
    const n = leaves.length || 1;
    return leaves.map((el, i) => ({ el, i, n, hl: !!el.closest(".hl") }));
  }

  const chars: Char[] = [];
  const walk = (node: Node, hl: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (!text) return;
      const frag = document.createDocumentFragment();
      const words = text.split(/(\s+)/);
      for (const part of words) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
          continue;
        }
        const w = document.createElement("span");
        w.className = "w";
        for (const ch of part) {
          const s = document.createElement("span");
          s.className = "c";
          s.textContent = ch;
          w.appendChild(s);
          chars.push({ el: s, i: 0, n: 0, hl });
        }
        frag.appendChild(w);
      }
      node.parentNode?.replaceChild(frag, node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") return;
    const nextHl = hl || el.classList.contains("hl");
    [...el.childNodes].forEach((c) => walk(c, nextHl));
  };
  walk(root, false);
  const n = chars.length || 1;
  chars.forEach((c, i) => {
    c.i = i;
    c.n = n;
  });
  return chars;
}

function paint(
  chars: Char[],
  p: number,
  spread: number,
  final: string,
  accent: string,
  ghost: string,
  floor = 0,
) {
  const g = hexRgb(ghost);
  const a = hexRgb(accent);
  const f = hexRgb(final);
  const fa = hexRgb("#5b7cf0");
  for (const c of chars) {
    const t = Math.min(1, Math.max(0, (p * (1 + spread) - c.i / c.n) / spread));
    let op = 0;
    let blur = 8;
    let rgb = g;
    if (t <= 0) {
      op = 0;
      blur = 8;
      rgb = g;
    } else if (t < 0.35) {
      const u = t / 0.35;
      op = u;
      blur = lerp(8, 1.5, u);
      rgb = g;
    } else if (t < 0.7) {
      const u = (t - 0.35) / 0.35;
      op = 1;
      blur = lerp(1.5, 0, u);
      rgb = [Math.round(lerp(g[0], a[0], u)), Math.round(lerp(g[1], a[1], u)), Math.round(lerp(g[2], a[2], u))];
    } else {
      const u = (t - 0.7) / 0.3;
      op = 1;
      blur = 0;
      const end = c.hl ? fa : f;
      rgb = [Math.round(lerp(a[0], end[0], u)), Math.round(lerp(a[1], end[1], u)), Math.round(lerp(a[2], end[2], u))];
    }
    c.el.style.opacity = String(Math.max(floor, op));
    c.el.style.color = rgba(rgb, 1);
    c.el.style.filter = blur > 0.05 ? `blur(${blur}px)` : "none";
  }
}

/** A tiny preview of each step, as it looks on the counter. */
function StepVisual({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="sv sv-speak">
        <span className="sv-mic">
          <svg viewBox="0 0 20 20">
            <path d="M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM5 9.5a5 5 0 0 0 10 0M10 14.5v3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </span>
        <span className="sv-wave">
          {[5, 9, 14, 8, 12, 6, 10, 4].map((h, k) => (
            <i key={k} style={{ height: h * 2, animationDelay: `${k * 0.11}s` }} />
          ))}
        </span>
        <span className="sv-said" lang="ta">ரெண்டு கிலோ தக்காளி</span>
      </div>
    );
  if (i === 1)
    return (
      <div className="sv sv-basket">
        <p>
          <span>Tomato · 2 kg</span>
          <b>₹80</b>
        </p>
        <p>
          <span>Milk · 1</span>
          <b>₹30</b>
        </p>
        <p className="out">
          <span>Maggi · 2</span>
          <em>Out of stock</em>
        </p>
      </div>
    );
  if (i === 2)
    return (
      <div className="sv sv-pack">
        <span className="sv-spk">
          <svg viewBox="0 0 20 20">
            <path d="M3.5 8v4h3l4 3.5v-11l-4 3.5ZM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5.5a6.4 6.4 0 0 1 0 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span lang="kn">ಎರಡು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ</span>
        </span>
        <p className="done">
          <i />
          Tomato · 2 kg
        </p>
        <p>
          <i />
          Milk · 1
        </p>
      </div>
    );
  return (
    <div className="sv sv-pay">
      <svg className="sv-qr" viewBox="0 0 21 21">
        <path
          d="M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1zM3 3h3v3H3zM15 3h3v3h-3zM3 15h3v3H3zM10 1h2v2h-2zM10 5h2v4h-2zM13 10h3v2h-3zM10 10h2v2h-2zM18 10h2v3h-2zM13 13h2v2h-2zM16 15h4v2h-4zM13 17h2v3h-2zM16 18h2v2h-2zM10 14h2v6h-2z"
          fill="currentColor"
        />
      </svg>
      <span className="sv-amt">
        <small>Total</small>
        ₹170
      </span>
      <span className="sv-paid">Paid</span>
    </div>
  );
}

function Chevron({ size = 12 }: { size?: number }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} aria-hidden>
      <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="#0b1d3a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DemoBtn({ className = "", label = "Get a demo" }: { className?: string; label?: string }) {
  return (
    <Link href="/app" className={`btn ${className}`.trim()}>
      <span className="lbl">{label}</span>
      <span className="dot" aria-hidden>
        <Chevron />
      </span>
    </Link>
  );
}

export function Landing() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const canvas = root.querySelector<HTMLCanvasElement>("#bg");
    const nav = root.querySelector<HTMLElement>("#nav");
    const h1 = root.querySelector<HTMLElement>("#h1");
    const stmt = root.querySelector<HTMLElement>("#stmt");
    const h2 = root.querySelector<HTMLElement>("#h2");
    const row = root.querySelector<HTMLElement>("#row");
    const split = root.querySelector<HTMLElement>("#split");
    const pin = root.querySelector<HTMLElement>("#statement .pin");
    if (!canvas || !nav || !h1 || !stmt || !h2 || !row || !split) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const CW = 96;
    const CH = 60;
    const img = ctx.createImageData(CW, CH);

    // Snapshot HTML so React Strict Mode cleanup can restore a clean tree.
    const snap = new Map<HTMLElement, string>([
      [h1, h1.innerHTML],
      [stmt, stmt.innerHTML],
      [h2, h2.innerHTML],
    ]);

    const h1Chars = splitLetters(h1);
    const stmtChars = splitLetters(stmt);
    const h2Chars = splitLetters(h2);
    paint(h1Chars, 0, 0.35, "#0b1d3a", "#3f7cff", "#ffffff");
    paint(stmtChars, 0, 0.16, "#0b1d3a", "#3f7cff", "#7f9cc4", 0.22);
    paint(h2Chars, 0, 0.35, "#ffffff", "#8fe6f4", "#5c6f92");

    let tip = -0.3;
    let half = 0.3;
    let soft = 0.1;
    let tipT = tip;
    let halfT = half;
    let softT = soft;
    let introDone = false;
    const t0 = performance.now();
    let raf = 0;
    const state = { alive: true };

    const edge: { x: number; y: number }[] = new Array(48);

    function signedDist(px: number, py: number, tipV: number, halfV: number) {
      const aspect = innerWidth / innerHeight;
      let best = 1e9;
      for (let i = 0; i < 47; i++) {
        const a = edge[i];
        const b = edge[i + 1];
        best = Math.min(best, distToSegment(px, py, a.x, a.y, b.x, b.y));
      }
      const inside = py < tipV && px < halfV * aspect * Math.pow(Math.max(0, 1 - py / tipV), 0.72);
      return inside ? -best : best;
    }

    function rebuildEdge(tipV: number, halfV: number) {
      const aspect = innerWidth / innerHeight;
      for (let i = 0; i < 48; i++) {
        const yy = -0.3 + ((tipV - -0.3) * i) / 47;
        const CX = halfV * aspect * Math.pow(Math.max(0, 1 - yy / tipV), 0.72);
        edge[i] = { x: CX, y: yy };
      }
    }

    function drawBowl(now: number) {
      const driftTip = Math.sin(now * 0.00033 + 1.3) * 0.02;
      const driftHalf = Math.sin(now * 0.0005) * 0.015;
      const tipV = tip + driftTip;
      const halfV = half + driftHalf;
      rebuildEdge(tipV, halfV);
      const RND = 0.25;
      const aspect = innerWidth / innerHeight;
      const data = img.data;

      for (let y = 0; y < CH; y++) {
        const py = y / (CH - 1);
        for (let x = 0; x < CW; x++) {
          const nx = x / (CW - 1);
          const px = Math.abs(nx - 0.5) * aspect;
          const sd = signedDist(px, py, tipV, halfV) - RND;
          const g = 1 - smoothstep((sd + soft) / (2 * soft));
          let rgb: readonly [number, number, number];
          if (g < 0.38) rgb = mixHex("#ffffff", "#d2daff", g / 0.38);
          else rgb = mixHex("#d2daff", "#8fd5f1", (g - 0.38) / 0.62);
          const i = (y * CW + x) * 4;
          data[i] = rgb[0];
          data[i + 1] = rgb[1];
          data[i + 2] = rgb[2];
          data[i + 3] = 255;
        }
      }
      ctx!.putImageData(img, 0, 0);
    }

    function onScroll() {
      const q = scrollY / innerHeight;
      const sampled = sampleKeys(q);
      tipT = sampled.tip;
      halfT = sampled.half;
      softT = sampled.soft;

      const s = Math.min(1, Math.max(0, (q - 0.5) / 0.6));
      const rise = 0.205 * (1 - s) * (1 - s) * innerHeight;
      stmt!.style.transform = `translateY(${rise}px)`;
      const p = Math.min(1, Math.max(0, (q - 0.4) / 1.15));
      paint(stmtChars, p, 0.16, "#0b1d3a", "#3f7cff", "#7f9cc4", 0.22);
      // the 3D counter fades and slides in beside the statement as it fills in
      pin?.style.setProperty("--dev", String(Math.min(1, Math.max(0, (q - 0.3) / 0.5))));
      nav!.classList.toggle("on", q > 0.5);

      const splitTop = split!.getBoundingClientRect().top;
      const p2 = Math.min(1, Math.max(0, (0.8 - splitTop / innerHeight) / 0.65));
      paint(h2Chars, p2, 0.35, "#ffffff", "#8fe6f4", "#5c6f92");
      row!.classList.toggle("on", p2 > 0.92);
    }

    // Sections below the fold: reveal once, as they arrive
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    root.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    root.classList.add("reveal-on");

    function loop(now: number) {
      if (!state.alive) return;
      try {
        const elapsed = now - t0;

        if (!introDone) {
          if (elapsed < 250) {
            tip = -0.3;
            half = 0.3;
            soft = 0.1;
          } else if (elapsed < 250 + 1050) {
            const u = smoothstep((elapsed - 250) / 1050);
            const rest = sampleKeys(0);
            tip = lerp(-0.3, rest.tip, u);
            half = lerp(0.3, rest.half, u);
            soft = lerp(0.1, rest.soft, u);
          } else {
            introDone = true;
            const rest = sampleKeys(scrollY / innerHeight);
            tip = rest.tip;
            half = rest.half;
            soft = rest.soft;
            tipT = tip;
            halfT = half;
            softT = soft;
          }
        } else {
          tip += (tipT - tip) * 0.12;
          half += (halfT - half) * 0.12;
          soft += (softT - soft) * 0.12;
        }

        const hp = Math.min(1, Math.max(0, (elapsed - 180) / 1250));
        paint(h1Chars, hp, 0.35, "#0b1d3a", "#3f7cff", "#ffffff");

        drawBowl(now);
        onScroll();
      } catch (err) {
        console.error("TarangAI landing loop", err);
      }
      if (state.alive) raf = requestAnimationFrame(loop);
    }

    const onScrollPassive = () => onScroll();
    const onResize = () => onScroll();

    root.classList.remove("ready");
    void root.offsetWidth;
    root.classList.add("ready");
    raf = requestAnimationFrame(loop);
    onScroll();

    window.addEventListener("scroll", onScrollPassive, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      state.alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScrollPassive);
      window.removeEventListener("resize", onResize);
      io.disconnect();
      root.classList.remove("ready", "reveal-on");
      snap.forEach((html, el) => {
        el.innerHTML = html;
      });
    };
  }, []);

  return (
    <div className="ta-landing" ref={rootRef}>
      <div className="atmo">
        <canvas id="bg" width={96} height={60} />
      </div>

      <header className="nav" id="nav">
        <Link href="/" className="brand" aria-label="TarangAI">
          <svg viewBox="0 0 17 20" fill="currentColor" aria-hidden>
            <rect x="0" y="6" width="4" height="8" />
            <rect x="6.5" y="0" width="4" height="20" />
            <rect x="13" y="3.5" width="4" height="13" />
          </svg>
          TarangAI
        </Link>

        <nav className="navlinks" aria-label="Primary">
          <a href="#product">Product</a>
          <a href="#languages">Languages</a>
          <a href="#merchants">Merchants</a>
          <a href="#security">Security</a>
          <a href="#resources">Resources</a>
        </nav>

        <div className="nav-right">
          <Link href="/app" className="login">
            Login
          </Link>
          <div className="navcta">
            <DemoBtn />
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="hero">
          {/* sound waves (tarang) pulsing in from both edges */}
          <div className="waves-l" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ width: 70 + i * 22, animationDelay: `${i * 0.25}s` }} />
            ))}
          </div>
          <div className="waves-r" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ width: 70 + i * 22, animationDelay: `${i * 0.25}s` }} />
            ))}
          </div>

          <div className="hero-in">
            <div className="ticker fade-up" aria-hidden>
              <div className="ticker-track">
                {[0, 1].map((k) => (
                  <div className="ticker-row" key={k}>
                    {TICKER.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <h1 id="h1">
              Meet <span className="hl">Tarang</span>, your AI teammate{" "}
              <br />
              for every kirana counter
            </h1>

            <p className="hero-sub fade-up">
              Customers speak in their own language. Tarang fills the basket, tells the shopkeeper what to pack, and
              collects the exact total on UPI.
            </p>

            <div className="hero-ctas fade-up">
              <DemoBtn className="lg" label="Try the counter" />
              <a href="#product" className="book">
                <span className="book-orb" aria-hidden />
                <span className="book-tx">
                  <strong>See how a sale works</strong>
                  <small>
                    <span className="gdot" aria-hidden />4 steps, voice to UPI
                  </small>
                </span>
              </a>
            </div>

            <p className="built-row fade-up">
              <span className="built">
                <span>Built with</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brands/sarvam.svg" alt="Sarvam AI" className="b-sarvam" />
                <i aria-hidden />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brands/cashfree.svg" alt="Cashfree Payments" className="b-cashfree" />
              </span>
            </p>
          </div>

          <div className="speaks fade-up">
            <p>Speaks with customers in</p>
            <div className="speaks-mq" aria-label="Languages Tarang speaks">
              <div className="speaks-track">
                {[0, 1].map((k) => (
                  <div className="speaks-row" key={k} aria-hidden={k === 1}>
                    {ALL_LANGS.map((l) => (
                      <span key={l.name} title={l.name}>
                        {l.native}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="statement" id="statement">
          <div className="pin">
            <p id="stmt">
              Tarang is an AI teammate
              <br /> that listens in any language, fills the basket,
              <br /> hands off to the shopkeeper, translates back
              <br /> and collects UPI so a kirana never misses a sale
            </p>
            <div className="stmt-dev">
              <DeviceModel className="stmt-device" hint={false} distance={1.2} />
            </div>
          </div>
        </section>

        <div className="below below-feat">
          <Features />
        </div>

        <section className="split" id="split">
          <div className="l">
            <p className="split-eyebrow">For kirana operators</p>
            <h2 id="h2">
              AI teammate that sells
              <br />
              like you speak
            </h2>
            <div id="row">
              <p className="lede">
                Tarang handles speech, translation, stock matching and checkout, so the counter stays focused on
                packing and people.
              </p>
              <ul className="points">
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM5 9.5a5 5 0 0 0 10 0M10 14.5v3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  </span>
                  <span>
                    <strong>Hear every customer</strong>
                    In 11 languages, without asking which one
                  </span>
                </li>
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M3.5 5h8M7.5 3v2M5.5 5c.6 3 2.4 5.2 5 6.5M9.5 5c-.6 3-2.6 5.6-6 7M11 17l3.3-8 3.2 8M12.2 14.5h4.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <span>
                    <strong>Bill in your language</strong>
                    The order is read back to you, line by line
                  </span>
                </li>
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h2v2h-2zM15 15h2v2h-2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
                  </span>
                  <span>
                    <strong>Collect on UPI</strong>
                    A QR for the exact total, confirmed on screen
                  </span>
                </li>
              </ul>
              <DemoBtn className="lg on-dark" label="Try the counter" />
            </div>
          </div>
          <div className="r">
            <div className="mock" aria-label="Example sale on the counter screen">
              <div className="mock-top">
                <span className="live" aria-hidden />
                Live at the counter
              </div>
              <div className="bubble cust" lang="ta">
                <span className="who">Customer · தமிழ்</span>
                ரெண்டு கிலோ தக்காளி, ஒரு பால், ஒரு கிலோ அரிசி
              </div>
              <div className="bubble shop" lang="kn">
                <span className="who">Shopkeeper hears · ಕನ್ನಡ</span>
                ಎರಡು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಒಂದು ಹಾಲು, ಒಂದು ಕಿಲೋ ಅಕ್ಕಿ
              </div>
              <div className="basket">
                {[
                  ["VEG001", "Tomato", "2 kg", "₹80"],
                  ["DRY001", "Milk", "1 packet", "₹30"],
                  ["STP001", "Sona Masoori Rice", "1 kg", "₹60"],
                ].map(([sku, name, qty, price]) => (
                  <div className="line" key={sku}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/products/${sku}.jpg`} alt="" />
                    <span className="nm">
                      {name}
                      <small>{qty}</small>
                    </span>
                    <span className="pr">{price}</span>
                  </div>
                ))}
                <div className="total">
                  <span>Total</span>
                  <strong>₹170</strong>
                </div>
                <div className="paid">
                  <svg className="tick" viewBox="0 0 16 16" aria-hidden>
                    <circle cx="8" cy="8" r="8" fill="#1fa45a" />
                    <path d="m4.8 8.2 2.1 2.1 4.3-4.4" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Paid by UPI
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="below">
          <section className="sec" id="product">
            <p className="eyebrow reveal">How a sale works</p>
            <div className="flow-head">
              <h2 className="reveal">From a spoken order to a UPI payment, in four steps</h2>
              <p className="reveal">Under a minute at the counter, start to finish. No app for the customer, no typing for you.</p>
            </div>
            <ol className="flow">
              <span className="flow-line" aria-hidden>
                <span />
              </span>
              {STEPS.map((st, i) => (
                <li key={st.n} className="flow-step reveal" style={{ transitionDelay: `${i * 90}ms`, "--i": i } as React.CSSProperties}>
                  <span className="flow-n">{st.n}</span>
                  <div className="flow-vis" aria-hidden>
                    <StepVisual i={i} />
                  </div>
                  <h3>{st.title}</h3>
                  <p>{st.body}</p>
                  <span className="flow-by">{st.by}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="sec" id="powered">
            <p className="eyebrow reveal">Powered by</p>
            <h2 className="reveal">India&apos;s voice AI and India&apos;s payment rails, at one counter</h2>
            <div className="partners">
              {PARTNERS.map((p, i) => (
                <a
                  key={p.key}
                  href={p.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`partner ${p.key} reveal`}
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  <span className="pt-head">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.logo} alt={p.name} className="pt-logo" />
                    <span className="pt-role">{p.role}</span>
                  </span>
                  <p className="pt-body">{p.body}</p>
                  <ul className="pt-uses">
                    {p.uses.map(([what, why]) => (
                      <li key={what}>
                        <strong>{what}</strong>
                        <span>{why}</span>
                      </li>
                    ))}
                  </ul>
                  <span className="pt-stat">
                    <b>{p.stat}</b>
                    <span>{p.statLabel}</span>
                    <svg viewBox="0 0 16 16" className="pt-go" aria-hidden>
                      <path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </a>
              ))}
            </div>
          </section>

          <section className="sec" id="languages">
            <p className="eyebrow reveal">Languages</p>
            <h2 className="reveal">Your customer speaks one language. You hear yours.</h2>
            <ul className="langs">
              {ALL_LANGS.map((l, i) => (
                <li key={l.name} className="reveal" style={{ transitionDelay: `${i * 40}ms` }}>
                  <span className="g">{l.greet}</span>
                  <span className="nm">
                    {l.native}
                    {l.native !== l.name && <small>{l.name}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="sec" id="merchants">
            <p className="eyebrow reveal">For shopkeepers</p>
            <h2 className="reveal">Built for the busiest counter on the street</h2>
            <div className="cards">
              {MERCHANT.map((m, i) => (
                <div key={m.title} className="card reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                  <h3>{m.title}</h3>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="sec" id="security">
            <p className="eyebrow reveal">Payments and privacy</p>
            <h2 className="reveal">The shop stays in control of the money</h2>
            <div className="cards three">
              {TRUST.map((m, i) => (
                <div key={m.title} className="card reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                  <h3>{m.title}</h3>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="cta-band reveal" id="resources">
            <h2>Open the counter and say what you need</h2>
            <p>Runs in the browser on a 7-inch counter display, a tablet, or a laptop.</p>
            <div className="cta-links">
              <DemoBtn className="lg" label="Try the counter" />
              <Link href="/app/merchant" className="ghost">
                Shopkeeper screen
              </Link>
              <Link href="/app/inventory" className="ghost">
                Inventory
              </Link>
            </div>
          </section>

          <footer className="foot">
            <span>© 2026 TarangAI</span>
            <span className="built">
              <span>Built with</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brands/sarvam.svg" alt="Sarvam AI" className="b-sarvam" />
              <i aria-hidden />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brands/cashfree.svg" alt="Cashfree Payments" className="b-cashfree" />
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
