// Server-side only: imported by the /api/wifi route handlers, never by client components.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  buildConnectArgs,
  type ConnectRequest,
  parseNetworks,
  parseSavedWifi,
  SCAN_FIELDS,
  type WifiNetwork,
} from "./nmcli";

const run = promisify(execFile);
const NMCLI = process.env.KIOSK_NMCLI_PATH || "nmcli";
const SCAN_TIMEOUT_MS = 20_000;
const CONNECT_TIMEOUT_MS = 45_000;

export interface WifiStatus {
  enabled: boolean;
  networks: WifiNetwork[];
}

/**
 * Wi-Fi control is only for the kiosk: the Next server on the Pi, started by kiosk/start-tarangai.sh
 * with KIOSK_WIFI=1 and bound to 127.0.0.1. Everywhere else the API answers 404.
 */
export function wifiControlEnabled(): boolean {
  return process.env.KIOSK_WIFI === "1";
}

const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];

function hostnameOf(host: string): string {
  const h = host.toLowerCase();
  return h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : h.split(":")[0];
}

/**
 * Only accept calls from the kiosk's own pages on this machine. The server binds to 127.0.0.1; on top of
 * that the Host must be local (blocks DNS rebinding) and the call must not come from another site
 * (Origin / Sec-Fetch-Site), so a web page open in the kiosk browser cannot change the Wi-Fi.
 */
export function isLocalRequest(request: Request): boolean {
  const { headers } = request;
  if (!LOCAL_HOSTNAMES.includes(hostnameOf(headers.get("host") ?? ""))) return false;

  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = headers.get("origin");
  if (!origin) return true;
  try {
    return LOCAL_HOSTNAMES.includes(hostnameOf(new URL(origin).host));
  } catch {
    return false;
  }
}

async function nmcli(args: string[], timeout: number): Promise<string> {
  const { stdout } = await run(NMCLI, args, { timeout, maxBuffer: 1024 * 1024 });
  return stdout;
}

async function savedWifi(): Promise<Set<string>> {
  return parseSavedWifi(await nmcli(["-t", "-f", "NAME,TYPE", "connection", "show"], SCAN_TIMEOUT_MS));
}

export async function scanWifi(rescan: boolean): Promise<WifiStatus> {
  const radio = (await nmcli(["radio", "wifi"], SCAN_TIMEOUT_MS)).trim();
  if (radio !== "enabled") return { enabled: false, networks: [] };

  const [list, saved] = await Promise.all([
    nmcli(
      ["-t", "-f", SCAN_FIELDS, "device", "wifi", "list", "--rescan", rescan ? "yes" : "auto"],
      SCAN_TIMEOUT_MS,
    ),
    savedWifi(),
  ]);
  return { enabled: true, networks: parseNetworks(list, saved) };
}

export async function connectWifi(req: ConnectRequest): Promise<void> {
  const args = buildConnectArgs(req, await savedWifi());
  await nmcli(args, CONNECT_TIMEOUT_MS);
}

/** Turn an nmcli failure into something a shopkeeper can act on, without echoing the password. */
export function describeNmcliError(error: unknown): string {
  const stderr =
    typeof error === "object" && error !== null && "stderr" in error ? String((error as { stderr: unknown }).stderr) : "";
  if (/secrets were required|802-1x|password|psk|authentication/i.test(stderr)) {
    return "Wrong password, or the network needs one";
  }
  if (/no network with ssid/i.test(stderr)) return "Network not found. Move closer and scan again";
  if (/timeout|timed out/i.test(stderr) || (error as { killed?: boolean })?.killed) {
    return "The network did not answer in time";
  }
  if (/not authorized|permission/i.test(stderr)) return "The kiosk user is not allowed to change Wi-Fi";
  if ((error as { code?: unknown })?.code === "ENOENT") return "nmcli is not installed on this device";
  return "Could not connect to that network";
}
