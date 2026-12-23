export type Stage = "shopping" | "merchant" | "payment" | "paid" | "cancelled";
export type LineStatus = "pending" | "packed" | "out_of_stock";

export interface Language {
  code: string;
  name: string;
  native: string;
  greeting: string;
  labels: Record<string, string>;
}

export interface Line {
  sku: string;
  name: string;
  name_customer: string;
  name_merchant: string;
  emoji: string;
  image?: string;
  category: string;
  unit: string;
  pack: string;
  price: number;
  quantity: number;
  qty_customer: string;
  qty_merchant: string;
  qty_en: string;
  line_total: number;
  status: LineStatus;
}

export interface Unavailable {
  query: string;
  said: string;
  sku: string | null;
  emoji: string;
  name_customer: string;
  reason: "not_sold" | "out_of_stock";
}

export interface Message {
  id: number;
  role: "customer" | "agent" | "merchant";
  to: "customer" | "merchant" | "both";
  lang: string;
  text: string;
  text_en: string;
  translations: Record<string, string>;
  audio_langs: string[];
  kind: string;
  ts: number;
}

export interface Payment {
  order_id: string;
  cf_order_id: string | null;
  /** terminal = Cashfree terminal QR, upi_qr = Cashfree Order Pay UPI QR, demo = no Cashfree keys */
  source: "terminal" | "upi_qr" | "demo";
  sandbox: boolean;
  amount: number;
  url: string;
  status: string;
  qr: string | null;
  mock: boolean;
  created_at: number;
  error: string | null;
}

export interface SessionState {
  id: string;
  stage: Stage;
  customer_lang: string | null;
  merchant_lang: string;
  lang_locked: boolean;
  items: Line[];
  item_count: number;
  unavailable: Unavailable[];
  total: number;
  payment: Payment | null;
  messages: Message[];
  last_message_id: number;
  created_at: number;
  updated_at: number;
}

export interface SessionSummary {
  id: string;
  stage: Stage;
  customer_lang: string | null;
  merchant_lang: string;
  item_count: number;
  total: number;
  created_at: number;
  updated_at: number;
}

export interface Status {
  shop: { name: string; city: string; merchant_lang: string; onboarded?: boolean };
  integrations: { sarvam: boolean; llm: boolean; llm_model?: string; cashfree: boolean; cashfree_env: string };
}

export interface InventoryItem {
  sku: string;
  name: string;
  local_name: string;
  names: Record<string, string>;
  aliases: string[];
  emoji: string;
  category: string;
  unit: string;
  unit_local: string;
  pack: string;
  price: number;
  stock: number;
  in_stock: boolean;
  /** "/uploads/…" (served by the backend) or an absolute URL; "" = built-in photo or emoji */
  image: string;
  barcode: string;
}

// ------------------------------------------------------------------ merchant app

/** Cashfree's Create Terminal payload, as the merchant fills it in. */
export interface TerminalDetails {
  terminal_id: string;
  terminal_name: string;
  terminal_email: string;
  terminal_meta: { terminal_operator: string };
  terminal_type: "STOREFRONT" | "AGENT";
  terminal_phone_no: string;
  terminal_note: string;
  terminal_address: string;
}

export interface MerchantProfile {
  terminal: TerminalDetails;
  shop_city: string;
  merchant_lang: string;
  cashfree: {
    status?: "registered" | "linked" | "failed" | "demo";
    cf_terminal_id?: number | string | null;
    terminal_status?: string | null;
    error?: string | null;
  };
  onboarded_at: number;
}

export interface MerchantState {
  onboarded: boolean;
  profile: MerchantProfile | null;
  cashfree: { enabled: boolean; env: string; terminal: { terminal_id: number | null; terminal_error: string | null } };
  integrations: { sarvam: boolean; llm: boolean; camera?: boolean };
}

/** The RTSP camera over the counter, as the scan screen polls it. */
export interface CounterCameraStatus {
  state: "connecting" | "live" | "offline";
  stage: "learning" | "waiting" | "moving" | "identifying";
  last_id: number;
  scans: { id: number; drafts: ProductDraft[]; image: string; error: string | null }[];
}

export interface ProductDraft {
  name: string;
  pack: string;
  category: string;
  unit: string;
  price: number | null;
  stock: number | null;
  emoji: string;
  aliases: string[];
  source: "voice" | "scan" | "manual";
  image?: string;
  barcode?: string;
  /** Already on the shelf: saving restocks it instead of adding a duplicate */
  match: { sku: string; name: string; pack: string; unit: string; price: number; stock: number } | null;
}

export interface ProductInput {
  name: string;
  category: string;
  unit: string;
  price: number;
  stock: number;
  pack?: string;
  emoji?: string;
  aliases?: string[];
  image?: string;
  barcode?: string;
  restock_sku?: string | null;
}

export type TurnEvent =
  | { type: "step"; step: "hearing" | "understanding" | "thinking" | "speaking" }
  | { type: "customer_message"; message: Message; session: SessionState }
  | { type: "tool"; name: string; args: Record<string, unknown>; result: Record<string, unknown>; session: SessionState }
  | { type: "agent_message"; message: Message }
  | { type: "audio"; message_id: number; lang: string }
  | { type: "error"; message: string }
  | { type: "done"; session: SessionState };
