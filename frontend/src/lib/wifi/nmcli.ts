/**
 * Pure helpers for driving NetworkManager's `nmcli` on the kiosk (Raspberry Pi).
 * No Node imports here, so the parsing and validation can be unit tested anywhere.
 */

export type WifiBand = "2.4 GHz" | "5 GHz" | "6 GHz" | "unknown";

export interface WifiNetwork {
  ssid: string;
  /** Strongest signal seen for this SSID, 0-100. */
  signal: number;
  /** Band of the strongest access point. */
  band: WifiBand;
  /** Every band this SSID was seen on, sorted. */
  bands: WifiBand[];
  security: string;
  secured: boolean;
  inUse: boolean;
  /** NetworkManager already has a profile (and password) for it. */
  saved: boolean;
}

export interface ConnectRequest {
  ssid: string;
  password?: string;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

/** Fields `nmcli -t -f IN-USE,SSID,SECURITY,SIGNAL,FREQ device wifi list` prints. */
export const SCAN_FIELDS = "IN-USE,SSID,SECURITY,SIGNAL,FREQ";

const MAX_SSID_BYTES = 32;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 63;
const CONNECT_WAIT_SECONDS = "30";
const BAND_ORDER: readonly WifiBand[] = ["2.4 GHz", "5 GHz", "6 GHz", "unknown"];

/** Split one line of `nmcli -t` output. nmcli escapes `:` and `\` inside fields with a backslash. */
export function splitTerse(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "\\" && i + 1 < line.length) {
      current += line[i + 1];
      i++;
    } else if (ch === ":") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  return [...fields, current];
}

export function bandFromFrequency(freq: string): WifiBand {
  const mhz = Number.parseInt(freq, 10);
  if (Number.isNaN(mhz)) return "unknown";
  if (mhz < 3000) return "2.4 GHz";
  if (mhz < 5925) return "5 GHz";
  return "6 GHz";
}

/** Names of saved Wi-Fi profiles, from `nmcli -t -f NAME,TYPE connection show`. */
export function parseSavedWifi(output: string): Set<string> {
  const names = output
    .split("\n")
    .map(splitTerse)
    .filter(([name, type]) => name && type === "802-11-wireless")
    .map(([name]) => name);
  return new Set(names);
}

/** Parse a scan into one entry per SSID: the connected one first, then strongest signal. */
export function parseNetworks(output: string, saved: ReadonlySet<string>): WifiNetwork[] {
  const bySsid = new Map<string, WifiNetwork>();

  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const [inUse = "", ssid = "", security = "", signalText = "", freq = ""] = splitTerse(line);
    if (!ssid.trim() || ssid === "--") continue; // hidden network

    const signal = Number.parseInt(signalText, 10) || 0;
    const band = bandFromFrequency(freq);
    const sec = security.trim() === "--" ? "" : security.trim();
    const seen = bySsid.get(ssid);
    const bands = sortBands([...(seen?.bands ?? []), band]);
    const stronger = !seen || signal > seen.signal;

    bySsid.set(ssid, {
      ssid,
      signal: stronger ? signal : seen.signal,
      band: stronger ? band : seen.band,
      bands,
      security: stronger ? sec : seen.security,
      secured: (seen?.secured ?? false) || sec.length > 0,
      inUse: (seen?.inUse ?? false) || inUse.trim() === "*",
      saved: saved.has(ssid),
    });
  }

  return [...bySsid.values()].sort(
    (a, b) => Number(b.inUse) - Number(a.inUse) || b.signal - a.signal || a.ssid.localeCompare(b.ssid),
  );
}

function sortBands(bands: WifiBand[]): WifiBand[] {
  return BAND_ORDER.filter((b) => bands.includes(b));
}

function hasControlChars(value: string): boolean {
  return [...value].some((ch) => {
    const code = ch.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}

/** Validate the body of `POST /api/wifi/connect`. */
export function validateConnectRequest(body: unknown): Validation<ConnectRequest> {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Expected a JSON object" };
  const { ssid, password } = body as Record<string, unknown>;

  if (typeof ssid !== "string" || !ssid.trim()) return { ok: false, error: "Pick a network" };
  if (new TextEncoder().encode(ssid).length > MAX_SSID_BYTES) return { ok: false, error: "Network name is too long" };
  if (hasControlChars(ssid)) return { ok: false, error: "Network name has invalid characters" };

  if (password === undefined || password === "") return { ok: true, value: { ssid } };
  if (typeof password !== "string") return { ok: false, error: "Password must be text" };
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return { ok: false, error: `Wi-Fi passwords are ${MIN_PASSWORD} to ${MAX_PASSWORD} characters` };
  }
  if (hasControlChars(password)) return { ok: false, error: "Password has invalid characters" };

  return { ok: true, value: { ssid, password } };
}

/** nmcli argv (never a shell string) to join a network. */
export function buildConnectArgs(req: ConnectRequest, saved: ReadonlySet<string>): string[] {
  const wait = ["--wait", CONNECT_WAIT_SECONDS];
  if (!req.password && saved.has(req.ssid)) return [...wait, "connection", "up", "id", req.ssid];
  const base = [...wait, "device", "wifi", "connect", req.ssid];
  return req.password ? [...base, "password", req.password] : base;
}
