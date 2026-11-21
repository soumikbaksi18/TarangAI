"use client";

import { Sparkles, Store, User, Volume2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { lang, textIn } from "@/lib/languages";
import type { Message } from "@/lib/types";

const ROLE = {
  customer: { icon: User, label: "Customer", tint: "bg-sky/40 text-[#1f5fa8]" },
  agent: { icon: Sparkles, label: "TarangAI", tint: "bg-gradient-to-br from-lav to-peri text-[#3b2f99]" },
  merchant: { icon: Store, label: "Shopkeeper", tint: "bg-warn-soft text-warn" },
} as const;

/** The running conversation, shown in the viewer's language (with English underneath). */
export function ConversationFeed({
  messages,
  viewerLang,
  viewer,
  onReplay,
  className = "",
}: {
  messages: Message[];
  viewerLang: string;
  viewer: "customer" | "merchant";
  onReplay?: (messageId: number, lang: string) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const visible = messages.filter((m) =>
    viewer === "customer" ? m.to !== "merchant" || m.role === "customer" : true,
  );
  useEffect(() => {
    // scroll only the feed itself, never the page (keeps the mic in view on phones)
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [visible.length]);

  return (
    <div ref={box} className={`scroll-thin space-y-2 overflow-y-auto pr-1 ${className}`}>
      {visible.length === 0 && <p className="py-6 text-center text-sm text-muted">No conversation yet.</p>}
      {visible.map((m) => {
        const role = ROLE[m.role];
        const Icon = role.icon;
        const main = textIn(m, viewerLang) ?? (m.text_en || m.text);
        const showEn = m.text_en && m.text_en !== main;
        const forOther = viewer === "merchant" ? m.to === "customer" && m.role === "agent" : false;
        const canReplay = onReplay && m.audio_langs.includes(viewerLang);
        return (
          <div
            key={m.id}
            className={`fade-up flex gap-3 rounded-2xl bg-surface p-3 shadow-[0_1px_2px_rgba(16,24,40,.05),0_4px_12px_-6px_rgba(36,48,110,.12)] ${forOther ? "opacity-60" : ""}`}
          >
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${role.tint}`}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">
                {role.label}
                {m.role === "customer" && ` · ${lang(m.lang).native}`}
                {m.role === "agent" && m.to !== "both" && ` → ${m.to === "customer" ? "customer" : "shopkeeper"}`}
              </p>
              <p className="text-[15px] leading-snug text-ink">{main}</p>
              {showEn && <p className="mt-0.5 text-[13px] leading-snug text-muted">{m.text_en}</p>}
            </div>
            {canReplay && (
              <button
                onClick={() => onReplay(m.id, viewerLang)}
                className="press grid size-11 shrink-0 place-items-center self-center rounded-full bg-surface-2 text-foreground/80 active:bg-surface-3"
                aria-label="Play again"
              >
                <Volume2 className="size-5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
