"use client";

import { useEffect, useState } from "react";
import { usePersistent } from "@/lib/usePersistent";

/**
 * The backdrop: fluted glass. Six tinted columns of light, soft blue blooms behind them,
 * a bright veil in the middle so text stays crisp, a touch of grain, and a fade to white.
 */
export function Flames() {
  return (
    <div className="flames" aria-hidden>
      <div className="flutes">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <i className="fl-lav" />
      <i className="fl-bloom fl-b1" />
      <i className="fl-bloom fl-b2" />
      <i className="fl-bloom fl-b3" />
      <i className="fl-veil" />
      <i className="fl-grain" />
      <i className="fl-fade" />
    </div>
  );
}

/** The counter hardware: 7" DSI touch display. */
export const DEVICE = { width: 1024, height: 600 } as const;

/** Default ON so desktop always opens inside the 1024×600 counter mockup. */
export function useDevicePreview() {
  return usePersistent("ta.devicePreview", true);
}

function useFitScale(enabled: boolean) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!enabled) return;
    const fit = () => {
      const chromeX = 56; // bezel + page padding
      const chromeY = 100; // label + bezel + stand
      const availW = window.innerWidth - chromeX;
      const availH = window.innerHeight - chromeY;
      setScale(Math.min(1, availW / DEVICE.width, availH / DEVICE.height));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [enabled]);

  return scale;
}

/**
 * Holds every app screen, over the prism "flames" backdrop.
 * On a laptop, the app sits inside a 1024×600 counter-device mockup by default
 * (`?device=0` or the Display toggle exits it). On the real panel it fills the glass.
 */
export function DeviceFrame({ children }: { children: React.ReactNode }) {
  const [preview, setPreview] = useDevicePreview();
  const [nativePanel, setNativePanel] = useState(false);
  const scale = useFitScale(preview && !nativePanel);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("device");
    if (q !== null) setPreview(q !== "0");
  }, [setPreview]);

  useEffect(() => {
    const check = () => {
      // Real 7″ panel (or anything that can't fit the bezel) → fill the screen.
      setNativePanel(window.innerWidth <= DEVICE.width + 48 && window.innerHeight <= DEVICE.height + 48);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  if (!preview || nativePanel) {
    return (
      <div className="app-bg relative flex min-h-dvh w-full flex-col md:h-dvh md:overflow-hidden">
        <Flames />
        {children}
      </div>
    );
  }

  return (
    <div className="device-desk flex min-h-dvh w-full flex-col items-center justify-center gap-5 overflow-auto px-4 py-6">
      <p className="text-xs tracking-wide text-[#5a6478]">
        Counter display · {DEVICE.width} × {DEVICE.height}
        <button
          type="button"
          onClick={() => setPreview(false)}
          className="ml-3 font-medium text-accent hover:underline"
        >
          Exit preview
        </button>
      </p>

      <div
        className="origin-center"
        style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}
      >
        {/* External device shell */}
        <div className="device-shell">
          <div className="device-speaker" aria-hidden />
          <div
            className="app-bg relative flex shrink-0 flex-col overflow-hidden rounded-[14px] [transform:translateZ(0)]"
            style={{ width: DEVICE.width, height: DEVICE.height }}
          >
            <Flames />
            {children}
          </div>
          <div className="device-home" aria-hidden />
        </div>
        <div className="device-stand" aria-hidden />
        <div className="device-base" aria-hidden />
      </div>
    </div>
  );
}
