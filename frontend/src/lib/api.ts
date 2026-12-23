import type {
  CounterCameraStatus,
  InventoryItem,
  Language,
  MerchantState,
  ProductDraft,
  ProductInput,
  TerminalDetails,
  SessionState,
  SessionSummary,
  Status,
  TurnEvent,
} from "./types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: isForm
      ? init?.headers
      : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let detail = await res.text();
    try {
      detail = JSON.parse(detail).detail ?? detail;
    } catch {}
    throw new Error(typeof detail === "string" ? detail : `API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(body),
});

export const api = {
  status: () => apiFetch<Status>("/status"),
  languages: () => apiFetch<Language[]>("/languages"),
  inventory: (lang: string, q?: string) =>
    apiFetch<{ categories: string[]; items: InventoryItem[] }>(
      `/inventory?lang=${encodeURIComponent(lang)}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
    ),

  createSession: (body: {
    customer_lang?: string | null;
    merchant_lang?: string | null;
    greet?: boolean;
  }) => apiFetch<SessionState>("/sessions", json(body)),
  listSessions: () => apiFetch<SessionSummary[]>("/sessions"),
  session: (id: string, after = 0) =>
    apiFetch<SessionState>(`/sessions/${id}?after=${after}`),
  updateSession: (
    id: string,
    body: { customer_lang?: string; merchant_lang?: string },
  ) =>
    apiFetch<SessionState>(`/sessions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  sendToMerchant: (id: string) =>
    apiFetch<SessionState>(`/sessions/${id}/send-to-merchant`, { method: "POST" }),
  updateLine: (
    id: string,
    sku: string,
    body: { status?: string; quantity?: number },
  ) =>
    apiFetch<SessionState>(`/sessions/${id}/items/${sku}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  merchantSay: (id: string, input: { audio?: Blob; text?: string }) => {
    const form = new FormData();
    if (input.audio) form.append("audio", input.audio, "speech.wav");
    if (input.text) form.append("text", input.text);
    return apiFetch<{ session: SessionState }>(`/sessions/${id}/merchant/say`, {
      method: "POST",
      body: form,
    });
  },
  checkout: (id: string) =>
    apiFetch<SessionState>(`/sessions/${id}/checkout`, { method: "POST" }),
  simulatePayment: (id: string) =>
    apiFetch<SessionState>(`/sessions/${id}/payment/simulate`, { method: "POST" }),
  cancel: (id: string) =>
    apiFetch<SessionSummary>(`/sessions/${id}/reset`, { method: "POST" }),
};

type ShelfResponse = { categories: string[]; units: string[]; lang: string; items: InventoryItem[] };

/** The merchant app: onboarding (Cashfree terminal) and inventory management. */
export const merchantApi = {
  profile: () => apiFetch<MerchantState>("/merchant/profile"),
  onboard: (body: TerminalDetails & { shop_city?: string; merchant_lang?: string }) =>
    apiFetch<MerchantState>("/merchant/onboard", json(body)),
  registerTerminal: () => apiFetch<MerchantState>("/merchant/terminal/register", { method: "POST" }),
  reset: () => apiFetch<MerchantState>("/merchant/profile", { method: "DELETE" }),

  inventory: (lang?: string) =>
    apiFetch<ShelfResponse>(`/merchant/inventory${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`),
  addProduct: (body: ProductInput) =>
    apiFetch<{ action: "created" | "restocked"; item: InventoryItem }>("/merchant/inventory", json(body)),
  updateProduct: (sku: string, body: Partial<ProductInput>) =>
    apiFetch<{ item: InventoryItem }>(`/merchant/inventory/${sku}`, { method: "PATCH", body: JSON.stringify(body) }),
  changeStock: (sku: string, delta: number) =>
    apiFetch<{ item: InventoryItem }>(`/merchant/inventory/${sku}/stock`, json({ delta })),
  deleteProduct: (sku: string) => apiFetch<{ ok: boolean }>(`/merchant/inventory/${sku}`, { method: "DELETE" }),

  /** Speech (or typed text) in any Indian language -> product drafts. */
  understandVoice: (input: { audio?: Blob; text?: string }) => {
    const form = new FormData();
    if (input.audio) form.append("audio", input.audio, "speech.wav");
    if (input.text) form.append("text", input.text);
    return apiFetch<{ transcript: string; lang: string | null; text_en: string; drafts: ProductDraft[] }>(
      "/merchant/inventory/voice",
      { method: "POST", body: form },
    );
  },
  /** A product photo (+ barcode, if the phone saw one) -> draft, via Sarvam's vision model. */
  understandScan: (input: { image?: Blob; barcode?: string | null }) => {
    const form = new FormData();
    if (input.image) form.append("image", input.image, "product.jpg");
    if (input.barcode) form.append("barcode", input.barcode);
    return apiFetch<{ drafts: ProductDraft[]; barcode_product: { name: string; quantity: string } | null; image: string }>(
      "/merchant/inventory/scan",
      { method: "POST", body: form },
    );
  },
  /** Polling this keeps the counter camera on. Pass the last scan id seen to get newer ones. */
  camera: (after: number | null) =>
    apiFetch<CounterCameraStatus>(`/merchant/camera${after === null ? "" : `?after=${after}`}`),
  cameraScan: () => apiFetch<CounterCameraStatus>("/merchant/camera/scan", { method: "POST" }),
  cameraRelearn: () => apiFetch<CounterCameraStatus>("/merchant/camera/relearn", { method: "POST" }),
  uploadPhoto: (image: Blob) => {
    const form = new FormData();
    form.append("image", image, "product.jpg");
    return apiFetch<{ image: string }>("/merchant/uploads", { method: "POST", body: form });
  },
};

/** A product's photo URL: the merchant's upload (served by the backend) or a database photo. */
export function imageUrl(image: string | null | undefined): string | null {
  if (!image) return null;
  return image.startsWith("/") ? `${API_URL}${image}` : image;
}

/** The counter camera's latest picture. `n` only makes each request unique. */
export const cameraFrameUrl = (n: number) => `${API_URL}/merchant/camera/frame?n=${n}`;

export function audioUrl(sessionId: string, messageId: number, lang: string) {
  return `${API_URL}/sessions/${sessionId}/audio/${messageId}?lang=${encodeURIComponent(lang)}`;
}

/** One customer turn. The backend streams NDJSON events: steps, tool calls, replies, audio. */
export async function streamTurn(
  sessionId: string,
  input: { audio?: Blob; text?: string },
  onEvent: (event: TurnEvent) => void,
): Promise<void> {
  const form = new FormData();
  if (input.audio) form.append("audio", input.audio, "speech.wav");
  if (input.text) form.append("text", input.text);
  const res = await fetch(`${API_URL}/sessions/${sessionId}/turn`, {
    method: "POST",
    body: form,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Turn failed (${res.status}): ${await res.text()}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as TurnEvent);
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer) as TurnEvent);
}
