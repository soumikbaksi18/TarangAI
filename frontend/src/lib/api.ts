import type {
  InventoryItem,
  Language,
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
