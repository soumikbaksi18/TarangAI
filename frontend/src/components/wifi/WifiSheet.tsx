"use client";

import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { btnSecondary } from "@/components/ui";
import { WifiNetworkRow } from "@/components/wifi/WifiNetworkRow";
import { WifiPasswordForm } from "@/components/wifi/WifiPasswordForm";
import { API_URL } from "@/lib/api";
import { fetchWifi, joinWifi, type WifiNetwork, type WifiState } from "@/lib/wifi/client";

interface WifiSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called after the kiosk joins a network, so the menu can show the new name. */
  onConnected?: (ssid: string) => void;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

export function WifiSheet({ open, onClose, onConnected }: WifiSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Wi-Fi" width={640}>
      {/* Sheet renders nothing while closed, so each opening starts with fresh state and a new scan. */}
      <WifiPanel onConnected={onConnected} />
    </Sheet>
  );
}

function WifiPanel({ onConnected }: Pick<WifiSheetProps, "onConnected">) {
  const [state, setState] = useState<WifiState | null>(null);
  const [scanning, setScanning] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [target, setTarget] = useState<WifiNetwork | null>(null);
  const [askPassword, setAskPassword] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const scan = useCallback(async (rescan: boolean) => {
    setScanning(true);
    setScanError(null);
    try {
      setState(await fetchWifi(rescan));
    } catch (error: unknown) {
      setScanError(message(error));
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchWifi(true)
      .then((s) => !cancelled && setState(s))
      .catch((error: unknown) => !cancelled && setScanError(message(error)))
      .finally(() => !cancelled && setScanning(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const connect = async (network: WifiNetwork, password?: string) => {
    setTarget(network);
    setConnecting(true);
    setConnectError(null);
    try {
      await joinWifi(network.ssid, password);
      setTarget(null);
      setAskPassword(false);
      onConnected?.(network.ssid);
      await scan(false);
    } catch (error: unknown) {
      setConnectError(message(error));
      // A saved network whose password changed: ask for the new one.
      if (network.secured) setAskPassword(true);
    } finally {
      setConnecting(false);
    }
  };

  const select = (network: WifiNetwork) => {
    setConnectError(null);
    if (network.saved || !network.secured) {
      void connect(network);
    } else {
      setTarget(network);
      setAskPassword(true);
    }
  };

  return askPassword && target ? (
        <WifiPasswordForm
          ssid={target.ssid}
          busy={connecting}
          error={connectError}
          onBack={() => {
            setAskPassword(false);
            setTarget(null);
            setConnectError(null);
          }}
          onSubmit={(password) => void connect(target, password)}
        />
      ) : (
        <NetworkList
          state={state}
          scanning={scanning}
          scanError={scanError}
          connectError={connectError}
          connectingTo={connecting ? target?.ssid ?? null : null}
          onRescan={() => void scan(true)}
          onSelect={select}
        />
      );
}

interface NetworkListProps {
  state: WifiState | null;
  scanning: boolean;
  scanError: string | null;
  connectError: string | null;
  connectingTo: string | null;
  onRescan: () => void;
  onSelect: (network: WifiNetwork) => void;
}

function NetworkList({ state, scanning, scanError, connectError, connectingTo, onRescan, onSelect }: NetworkListProps) {
  if (state && !state.available) {
    return <p className="mt-2 text-sm text-muted">Wi-Fi settings are only available on the counter kiosk.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">
          The counter reaches its backend at <span className="font-mono">{API_URL}</span>. Pick a network that can
          reach it.
        </p>
        <button type="button" onClick={onRescan} disabled={scanning} className={`${btnSecondary} h-11 shrink-0 px-4 text-sm`}>
          {scanning ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Scan
        </button>
      </div>

      {scanError && <p className="text-sm text-bad">{scanError}</p>}
      {connectError && <p className="text-sm text-bad">{connectError}</p>}

      {state?.available && !state.enabled && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <WifiOff className="size-4" /> Wi-Fi is turned off on this device.
        </p>
      )}

      {!state && scanning && <p className="text-sm text-muted">Looking for networks…</p>}

      {state?.available && state.enabled && state.networks.length === 0 && !scanning && (
        <p className="text-sm text-muted">No networks found. Scan again.</p>
      )}

      <div className="space-y-1.5">
        {state?.available &&
          state.networks.map((network) => (
            <WifiNetworkRow
              key={network.ssid}
              network={network}
              connecting={connectingTo === network.ssid}
              disabled={connectingTo !== null}
              onSelect={onSelect}
            />
          ))}
      </div>
    </div>
  );
}
