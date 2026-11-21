import type { WifiNetwork } from "./nmcli";

export type { WifiNetwork } from "./nmcli";

/** What the kiosk's own Next server reports. `available: false` off the kiosk (e.g. a laptop browser). */
export type WifiState =
  | { available: false }
  | { available: true; enabled: boolean; networks: WifiNetwork[] };

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // fall through to the generic message
  }
  return `Request failed (${res.status})`;
}

/** Same-origin call to the kiosk server (not the FastAPI backend). */
export async function fetchWifi(rescan = false): Promise<WifiState> {
  const res = await fetch(`/api/wifi${rescan ? "?rescan=1" : ""}`, { cache: "no-store" });
  if (res.status === 404) return { available: false };
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { enabled: boolean; networks: WifiNetwork[] };
  return { available: true, enabled: body.enabled, networks: body.networks };
}

export async function joinWifi(ssid: string, password?: string): Promise<void> {
  const res = await fetch("/api/wifi/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(password ? { ssid, password } : { ssid }),
  });
  if (!res.ok) throw new Error(await readError(res));
}
