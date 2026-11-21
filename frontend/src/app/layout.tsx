import type { Metadata } from "next";
import {
  Geist_Mono,
  Hanken_Grotesk,
  Inter_Tight,
  Source_Serif_4,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";
import "./globals.css";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const interTight = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"], weight: ["400", "500", "600"] });
const serif = Source_Serif_4({ variable: "--font-serif", subsets: ["latin"], weight: ["500", "600"], style: ["italic"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Every script a customer might read on the counter. Not preloaded: the browser only fetches the ones a screen uses.
const deva = Noto_Sans_Devanagari({ variable: "--font-deva", weight: ["400", "500", "600"], preload: false, display: "swap" });
const knda = Noto_Sans_Kannada({ variable: "--font-knda", weight: ["400", "500", "600"], preload: false, display: "swap" });
const taml = Noto_Sans_Tamil({ variable: "--font-taml", weight: ["400", "500", "600"], preload: false, display: "swap" });
const telu = Noto_Sans_Telugu({ variable: "--font-telu", weight: ["400", "500", "600"], preload: false, display: "swap" });
const gujr = Noto_Sans_Gujarati({ variable: "--font-gujr", weight: ["400", "500", "600"], preload: false, display: "swap" });
const beng = Noto_Sans_Bengali({ variable: "--font-beng", weight: ["400", "500", "600"], preload: false, display: "swap" });
const mlym = Noto_Sans_Malayalam({ variable: "--font-mlym", weight: ["400", "500", "600"], preload: false, display: "swap" });
const guru = Noto_Sans_Gurmukhi({ variable: "--font-guru", weight: ["400", "500", "600"], preload: false, display: "swap" });
const orya = Noto_Sans_Oriya({ variable: "--font-orya", weight: ["400", "500", "600"], preload: false, display: "swap" });
const scripts = [deva, knda, taml, telu, gujr, beng, mlym, guru, orya];

export const metadata: Metadata = {
  title: "TarangAI",
  description: "Speak any language, buy from any shop. Voice billing and UPI collection across Indian languages.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${hanken.variable} ${interTight.variable} ${serif.variable} ${mono.variable} ${scripts.map((s) => s.variable).join(" ")} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
