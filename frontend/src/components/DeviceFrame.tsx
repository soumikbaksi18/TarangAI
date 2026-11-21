"use client";

import { useEffect } from "react";
import { usePersistent } from "@/lib/usePersistent";

/** The backdrop: five panes of soft light, split by white seams. */
export function Flames() {
  return (
    <div className="flames" aria-hidden>
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

/** The counter hardware: 7" DSI touch display. */
export const DEVICE = { width: 1024, height: 600 } as const;

export function useDevicePreview() {
  return usePersistent("tp.devicePreview", false);
}

/**
 * Holds every app screen, over the prism "flames" backdrop. On the real device the app simply
 * fills the screen. On a laptop, "7-inch preview" (menu, or `?device=1`) locks it to an exact
 * 1024×600 box so the layout you design is the layout the counter shows.
 */
export function DeviceFrame({ children }: { children: React.ReactNode }) {
  const [preview, setPreview] = useDevicePreview();

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("device");
    if (q !== null) setPreview(q !== "0");
  }, [setPreview]);

  if (!preview) {
    return (
      <div className="app-bg relative flex min-h-dvh w-full flex-col md:h-dvh md:overflow-hidden">
        <Flames />
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 overflow-auto bg-[#dde2ec] p-6">
      <p className="text-xs text-muted">
        7″ counter display · {DEVICE.width} × {DEVICE.height} · touch
        <button onClick={() => setPreview(false)} className="ml-3 font-medium text-accent hover:underline">
          Exit preview
        </button>
      </p>
      {/* bezel; translateZ makes `fixed` sheets position inside the screen, like on the device */}
      <div className="rounded-[34px] bg-[#f7f8fb] p-3.5 shadow-[0_40px_90px_-30px_rgba(30,40,90,.45),0_0_0_1px_rgba(18,24,48,.08)]">
        <div
          className="app-bg relative flex shrink-0 flex-col overflow-hidden rounded-[20px] [transform:translateZ(0)]"
          style={{ width: DEVICE.width, height: DEVICE.height }}
        >
          <Flames />
          {children}
        </div>
      </div>
    </div>
  );
}
