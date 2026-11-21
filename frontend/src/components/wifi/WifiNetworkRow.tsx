"use client";

import { Check, Loader2, Lock, Wifi, WifiHigh, WifiLow } from "lucide-react";
import type { WifiNetwork } from "@/lib/wifi/client";

interface WifiNetworkRowProps {
  network: WifiNetwork;
  connecting: boolean;
  disabled: boolean;
  onSelect: (network: WifiNetwork) => void;
}

function SignalIcon({ signal }: { signal: number }) {
  if (signal >= 67) return <Wifi className="size-5" aria-hidden />;
  if (signal >= 34) return <WifiHigh className="size-5" aria-hidden />;
  return <WifiLow className="size-5" aria-hidden />;
}

export function WifiNetworkRow({ network, connecting, disabled, onSelect }: WifiNetworkRowProps) {
  const { ssid, signal, bands, secured, saved, inUse } = network;
  const detail = [inUse ? "Connected" : saved ? "Saved" : secured ? "Secured" : "Open", bands.join(" · ")]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      onClick={() => onSelect(network)}
      disabled={disabled || inUse}
      className={`press flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left disabled:cursor-default ${
        inUse ? "bg-ink text-white" : "bg-surface-2 text-foreground active:bg-surface-3 disabled:opacity-60"
      }`}
    >
      <span className={inUse ? "text-white" : "text-accent"}>
        <SignalIcon signal={signal} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium leading-tight">{ssid}</span>
        <span className={`block text-xs ${inUse ? "text-white/65" : "text-muted"}`}>{detail}</span>
      </span>
      {secured && !inUse && <Lock className="size-4 shrink-0 text-subtle" aria-label="Password protected" />}
      {connecting && <Loader2 className="size-5 shrink-0 animate-spin" aria-label="Connecting" />}
      {inUse && <Check className="size-5 shrink-0" aria-hidden />}
    </button>
  );
}
