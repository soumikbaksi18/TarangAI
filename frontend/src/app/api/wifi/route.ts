import { connection } from "next/server";
import { isLocalRequest, scanWifi, wifiControlEnabled } from "@/lib/wifi/server";

/** GET /api/wifi?rescan=1 → { enabled, networks } for the kiosk's Wi-Fi panel. */
export async function GET(request: Request): Promise<Response> {
  // Never prerender: KIOSK_WIFI is read at runtime on the Pi, and every scan must be live.
  await connection();
  if (!wifiControlEnabled() || !isLocalRequest(request)) {
    return Response.json({ error: "Wi-Fi control is only available on the kiosk" }, { status: 404 });
  }

  const rescan = new URL(request.url).searchParams.get("rescan") === "1";
  try {
    return Response.json(await scanWifi(rescan), { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    console.error("[wifi] scan failed", error);
    return Response.json({ error: "Could not scan for Wi-Fi networks" }, { status: 500 });
  }
}
