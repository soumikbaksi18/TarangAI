"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, audioUrl } from "./api";
import { AudioQueue } from "./audio";
import type { Message, SessionState } from "./types";

export type Audience = "customer" | "merchant" | "both";

/**
 * Keeps one sale in sync with the backend (polling), merges message updates,
 * and plays new spoken messages meant for this screen's audience.
 */
export function useLiveSession(sessionId: string | null, audience: Audience) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const lastId = useRef(0);
  const primed = useRef<string | null>(null); // session whose backlog we've marked as heard
  const audienceRef = useRef(audience);
  useEffect(() => {
    audienceRef.current = audience;
  }, [audience]);
  const queue = useMemo(() => new AudioQueue(setSpeaking), []);

  const playable = useCallback(
    (m: Message, s: SessionState): string[] => {
      const a = audienceRef.current;
      const out: string[] = [];
      const customerLang = s.customer_lang ?? "en-IN";
      if ((a === "customer" || a === "both") && (m.to === "customer" || m.to === "both"))
        out.push(customerLang);
      if ((a === "merchant" || a === "both") && (m.to === "merchant" || m.to === "both"))
        out.push(s.merchant_lang);
      return [...new Set(out)].filter((l) => m.audio_langs.includes(l));
    },
    [],
  );

  const apply = useCallback(
    (
      next: SessionState,
      opts: { autoplay?: boolean; silentBacklog?: boolean } = {},
    ) => {
      const { autoplay = true, silentBacklog = true } = opts;
      const firstLoad = primed.current !== next.id;
      primed.current = next.id;
      setSession(next);
      if (firstLoad) {
        setMessages([...next.messages].sort((a, b) => a.id - b.id));
        lastId.current = next.last_message_id;
      } else {
        if (next.messages.length) {
          setMessages((prev) => {
            const map = new Map(prev.map((m) => [m.id, m]));
            for (const m of next.messages) map.set(m.id, m);
            return [...map.values()].sort((a, b) => a.id - b.id);
          });
        }
        lastId.current = Math.max(lastId.current, next.last_message_id);
      }
      for (const m of next.messages) {
        for (const lang of playable(m, next)) {
          const key = `${m.id}:${lang}`;
          if ((firstLoad && silentBacklog) || !autoplay) queue.markSeen(key);
          else queue.enqueue(key, audioUrl(next.id, m.id, lang));
        }
      }
    },
    [playable, queue],
  );

  // Reset when switching sessions
  useEffect(() => {
    if (primed.current === sessionId) return; // already applied (e.g. right after creating it)
    setMessages([]);
    setSession(null);
    lastId.current = 0;
  }, [sessionId]);

  // Poll. Re-fetch a few recent messages too, so late translations show up.
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const s = await api.session(sessionId, Math.max(0, lastId.current - 6));
        if (alive) apply(s);
      } catch {}
      if (alive) timer = setTimeout(tick, 1500);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [sessionId, apply]);

  const play = useCallback(
    (messageId: number, lang: string) => {
      if (!session) return;
      queue.enqueue(`${messageId}:${lang}`, audioUrl(session.id, messageId, lang));
    },
    [queue, session],
  );

  const mergeMessage = useCallback((m: Message) => {
    setMessages((prev) => {
      const map = new Map(prev.map((x) => [x.id, x]));
      map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  return { session, messages, apply, play, mergeMessage, queue, speaking };
}
