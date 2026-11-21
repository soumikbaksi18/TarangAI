"use client";

import { ChevronRight, Wifi } from "lucide-react";
import { useEffect, useState } from "react";
import { eyebrow } from "@/components/ui";
import { fetchWifi } from "@/lib/wifi/client";

type Current = { kind: "loading" } | { kind: "hidden" } | { kind: "shown"; label: string };

/**
 * "Device → Wi-Fi" row in the menu, showing the current network. Renders nothing unless the page is
 * served by the kiosk itself. The Wi-Fi sheet lives in TopBar: a sheet opened inside the menu drawer
 * would be trapped by the drawer's transform.
 */
export function WifiMenuItem({ onOpen }: { onOpen: () => void }) {
  const [current, setCurrent] = useState<Current>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetchWifi(false)
      .then((state) => {
        if (cancelled) return;
        if (!state.available) return setCurrent({ kind: "hidden" });
        const inUse = state.networks.find((n) => n.inUse);
        const label = !state.enabled ? "Off" : inUse ? `${inUse.ssid} · ${inUse.band}` : "Not connected";
        setCurrent({ kind: "shown", label });
      })
      .catch(() => !cancelled && setCurrent({ kind: "shown", label: "Unavailable" }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (current.kind === "hidden") return null;

  return (
    <>
      <p className={`${eyebrow} mb-2 mt-6`}>Device</p>
      <button
        type="button"
        onClick={onOpen}
        className="press flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 text-left active:bg-surface-3"
      >
        <Wifi className="size-5 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-tight">Wi-Fi</span>
          <span className="block truncate text-xs text-muted">
            {current.kind === "loading" ? "Checking…" : current.label}
          </span>
        </span>
        <ChevronRight className="size-5 text-subtle" aria-hidden />
      </button>
    </>
  );
}
