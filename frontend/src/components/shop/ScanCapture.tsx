"use client";

import { Barcode, Camera, ImageUp, Loader2, Mic, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { merchantApi } from "@/lib/api";
import { barcodeSupported, detectBarcode } from "@/lib/barcode";
import { downscale } from "@/lib/image";
import type { ProductDraft } from "@/lib/types";
import { secondaryBtn } from "./fields";

const noop = () => () => {};

type Phase =
  | { kind: "camera" }
  | { kind: "identifying"; photo: string }
  | { kind: "nothing"; photo: string }
  | { kind: "error"; photo?: string; message: string };

/**
 * Point the phone at a product. The live camera watches for a barcode (and snaps when it sees one);
 * the shutter takes the photo. The backend shows the photo to Sarvam's vision model, which reads the
 * pack (brand, name, size, MRP) or recognises loose produce, with the barcode's Open Food Facts entry as a hint.
 */
export function ScanCapture({ onDrafts, onUseVoice }: { onDrafts: (d: ProductDraft[]) => void; onUseVoice: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "camera" });
  const [cam, setCam] = useState<"starting" | "live" | "unavailable">("starting");
  const [barcode, setBarcode] = useState<string | null>(null);
  const busy = phase.kind === "identifying";
  // browser-only; false while server rendering so hydration matches
  const canDetect = useSyncExternalStore(noop, barcodeSupported, () => false);

  // camera on while we're on the viewfinder
  useEffect(() => {
    if (phase.kind !== "camera") return;
    let stream: MediaStream | undefined;
    let cancelled = false;
    // no getUserMedia on plain http (e.g. a phone on the LAN): fall back to the photo picker
    const media = navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      : Promise.reject(new Error("camera unavailable"));
    media
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          await v.play().catch(() => {});
        }
        setCam("live");
      })
      .catch(() => setCam("unavailable"));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [phase.kind]);

  const process = useCallback(
    async (photo: Blob, code: string | null) => {
      const url = URL.createObjectURL(photo);
      setPhase({ kind: "identifying", photo: url });
      try {
        if (!code) code = await createImageBitmap(photo).then(detectBarcode).catch(() => null);
        if (code) setBarcode(code);
        const res = await merchantApi.understandScan({ image: photo, barcode: code });
        if (res.drafts.length) onDrafts(res.drafts);
        else setPhase({ kind: "nothing", photo: url });
      } catch (e) {
        setPhase({ kind: "error", photo: url, message: (e as Error).message });
      }
    },
    [onDrafts],
  );

  const shoot = useCallback(
    async (code: string | null) => {
      const v = videoRef.current;
      if (!v || !v.videoWidth) return;
      const photo = await downscale(v);
      void process(photo, code);
    },
    [process],
  );

  // watch for a barcode in the live picture, and snap when one is steady
  useEffect(() => {
    if (phase.kind !== "camera" || cam !== "live" || !canDetect) return;
    let stop = false;
    let last: string | null = null;
    const tick = async () => {
      if (stop) return;
      const v = videoRef.current;
      const code = v && v.readyState >= 2 ? await detectBarcode(v) : null;
      if (stop) return;
      if (code && code === last) {
        setBarcode(code);
        void shoot(code);
        return;
      }
      last = code;
      setTimeout(tick, 350);
    };
    const t = setTimeout(tick, 600);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [phase.kind, cam, shoot, canDetect]);

  const reset = () => {
    setBarcode(null);
    setCam("starting");
    setPhase({ kind: "camera" });
  };

  const photo = "photo" in phase ? phase.photo : undefined;

  return (
    <div>
      <div className="relative aspect-[3/4] overflow-hidden rounded-[28px] bg-[#14151a]">
        {phase.kind === "camera" ? (
          <video ref={videoRef} playsInline muted className="size-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob preview
          photo && <img src={photo} alt="Captured product" className="size-full object-cover" />
        )}

        {/* viewfinder frame */}
        {(phase.kind === "camera" || busy) && (
          <div className="pointer-events-none absolute inset-8 rounded-3xl shadow-[0_0_0_999px_rgba(20,21,26,.35)] ring-2 ring-white/80">
            {busy && <span className="viewfinder-sweep" />}
          </div>
        )}

        {phase.kind === "camera" && cam === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-white/80">
            <Loader2 className="size-6 animate-spin" />
          </div>
        )}
        {phase.kind === "camera" && cam === "unavailable" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-white">
            <Camera className="size-8 opacity-70" />
            <p className="text-sm text-white/80">The live camera isn&apos;t available here. Take or choose a photo instead.</p>
          </div>
        )}

        {/* status */}
        <div className="absolute inset-x-0 top-0 flex justify-center p-4">
          <span className="inline-flex h-8 items-center gap-2 rounded-full bg-black/55 px-3.5 text-xs font-semibold text-white backdrop-blur">
            {phase.kind === "camera" && (barcode ? <><Barcode className="size-3.5" /> {barcode}</> : "Show the label or barcode")}
            {phase.kind === "identifying" && <><Loader2 className="size-3.5 animate-spin" /> Identifying the product…</>}
            {phase.kind === "nothing" && "Couldn't recognise a product"}
            {phase.kind === "error" && "Something went wrong"}
          </span>
        </div>

        {phase.kind === "camera" && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-5">
            <button onClick={() => fileRef.current?.click()} aria-label="Choose a photo" className="press grid size-12 place-items-center rounded-full bg-white/20 text-white backdrop-blur">
              <ImageUp className="size-5" />
            </button>
            <button
              onClick={() => (cam === "live" ? void shoot(barcode) : fileRef.current?.click())}
              aria-label="Take photo"
              className="press grid size-[74px] place-items-center rounded-full bg-white/30 backdrop-blur"
            >
              <span className="size-[60px] rounded-full bg-white" />
            </button>
            <span className="size-12" />
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void process(await downscale(f), null);
        }}
      />

      {phase.kind === "camera" && (
        <p className="mt-3 px-2 text-center text-[13px] text-muted">
          Packs or loose produce: we read the name, size and MRP. {canDetect ? "Barcodes are picked up automatically." : ""}
        </p>
      )}

      {(phase.kind === "nothing" || phase.kind === "error") && (
        <div className="mt-4 rounded-3xl bg-surface p-4 shadow-card">
          <p className="text-[15px] font-semibold text-ink">{phase.kind === "nothing" ? "No product found in that photo" : "Couldn't scan that"}</p>
          <p className="mt-1 text-[13px] text-muted">
            {phase.kind === "error"
              ? phase.message
              : "Try a closer, well-lit photo with the product filling the frame, or just say the product."}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={reset} className={secondaryBtn}>
              <RotateCcw className="size-4" /> Retake
            </button>
            <button onClick={onUseVoice} className={secondaryBtn}>
              <Mic className="size-4" /> Say it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
