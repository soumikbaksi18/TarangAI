"use client";

import { Cctv, Loader2, RotateCcw, ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cameraFrameUrl, merchantApi } from "@/lib/api";
import type { CounterCameraStatus, ProductDraft } from "@/lib/types";
import { secondaryBtn } from "./fields";

const POLL_MS = 600;
const FRAME_MS = 150;

const STAGE: Record<CounterCameraStatus["stage"], string> = {
  learning: "Keep the counter clear for a moment…",
  waiting: "Put a product on the counter",
  moving: "Hold still…",
  identifying: "Identifying the product…",
};

/**
 * The RTSP camera over the counter. The backend watches the video and scans each product put down;
 * this screen shows the picture and collects the drafts. The camera is only on while this is open.
 */
export function CounterCapture({ onDrafts }: { onDrafts: (d: ProductDraft[]) => void }) {
  const [status, setStatus] = useState<CounterCameraStatus | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [frame, setFrame] = useState(0);
  const nextFrame = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = status?.state === "live" && !problem;
  const identifying = live && status.stage === "identifying";

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let seen: number | null = null;
    const poll = async () => {
      try {
        const s = await merchantApi.camera(seen);
        if (stop) return;
        seen = s.last_id;
        setStatus(s);
        setProblem(null);
        const drafts = s.scans.flatMap((x) => x.drafts);
        if (drafts.length) return onDrafts(drafts); // the page moves on to checking them
        const last = s.scans.at(-1);
        if (last) setMessage(last.error ?? "Couldn't recognise that. Turn the label towards the camera and put it down again.");
        else if (s.stage === "identifying") setMessage(null);
      } catch (e) {
        if (stop) return;
        setProblem((e as Error).message);
      }
      timer = setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [onDrafts]);

  useEffect(() => () => clearTimeout(nextFrame.current), []);
  const queueFrame = (ms: number) => {
    clearTimeout(nextFrame.current);
    nextFrame.current = setTimeout(() => setFrame((n) => n + 1), ms);
  };

  const run = async (action: () => Promise<CounterCameraStatus>) => {
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-[#14151a]">
        {live ? (
          // eslint-disable-next-line @next/next/no-img-element -- live frames from the backend
          <img
            src={cameraFrameUrl(frame)}
            alt="Counter camera"
            onLoad={() => queueFrame(FRAME_MS)}
            onError={() => queueFrame(1000)}
            className="size-full object-contain"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-white">
            {problem || status?.state === "offline" ? <Cctv className="size-8 opacity-70" /> : <Loader2 className="size-6 animate-spin opacity-80" />}
            <p className="text-sm text-white/80">
              {problem ??
                (status?.state === "offline"
                  ? "Can't reach the counter camera. Check its power and network. Still trying…"
                  : "Connecting to the counter camera…")}
            </p>
          </div>
        )}
        {identifying && (
          <div className="pointer-events-none absolute inset-4">
            <span className="viewfinder-sweep" />
          </div>
        )}
        {live && (
          <div className="absolute inset-x-0 top-0 flex justify-center p-3" aria-live="polite">
            <span className="inline-flex h-8 items-center gap-2 rounded-full bg-black/55 px-3.5 text-xs font-semibold text-white backdrop-blur">
              {identifying && <Loader2 className="size-3.5 animate-spin" />}
              {STAGE[status.stage]}
            </span>
          </div>
        )}
      </div>

      {message && <p className="mt-3 rounded-2xl bg-bad-soft px-4 py-3 text-sm text-bad">{message}</p>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => void run(merchantApi.cameraScan)} disabled={!live || identifying} className={secondaryBtn}>
          <ScanLine className="size-4" /> Scan now
        </button>
        <button onClick={() => void run(merchantApi.cameraRelearn)} disabled={!live || identifying} className={secondaryBtn}>
          <RotateCcw className="size-4" /> Counter is empty
        </button>
      </div>
      <p className="mt-3 px-2 text-center text-[13px] text-muted">
        One product at a time, label facing the camera. If scans start by themselves, clear the counter and tap “Counter is empty”.
      </p>
    </div>
  );
}
