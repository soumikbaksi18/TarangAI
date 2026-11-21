import { validateConnectRequest } from "@/lib/wifi/nmcli";
import { connectWifi, describeNmcliError, isLocalRequest, wifiControlEnabled } from "@/lib/wifi/server";

/** POST /api/wifi/connect { ssid, password? } → joins the network with NetworkManager. */
export async function POST(request: Request): Promise<Response> {
  if (!wifiControlEnabled() || !isLocalRequest(request)) {
    return Response.json({ error: "Wi-Fi control is only available on the kiosk" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const parsed = validateConnectRequest(body);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  try {
    await connectWifi(parsed.value);
    return Response.json({ connected: true, ssid: parsed.value.ssid });
  } catch (error: unknown) {
    // Log nmcli's stderr or the error code only. Never log `error` itself: its message holds the
    // full command line, which includes the password.
    const detail =
      typeof error === "object" && error !== null
        ? String((error as { stderr?: unknown; code?: unknown }).stderr || (error as { code?: unknown }).code || "")
        : "";
    console.error(`[wifi] connect to "${parsed.value.ssid}" failed: ${detail.trim() || "unknown error"}`);
    return Response.json({ error: describeNmcliError(error) }, { status: 502 });
  }
}
