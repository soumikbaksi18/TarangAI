# TarangAI Backend — Design

How the backend is put together, drawn as diagrams. Companion to the
[README](README.md) (setup, key handling, API). All diagrams are plain text so they
render anywhere, including terminals.

---

## 1. System context

Two humans talk to one app in two different languages; the backend is the bridge.

```
   Customer — any Indian language, voice or typing       Shopkeeper — their own language
        │                                                          │
        │ speaks / types                                           │ taps: pack · mark out-of-stock ·
        │                                                          │ pay · manage the shelf
        ▼                                                          ▼
   ┌────────────────────────────────────────────────────────────────────┐
   │                    Next.js web UI · localhost:3000                  │
   │     counter screen (Start a sale) · merchant app · pay page ·      │
   │     inventory list                                                 │
   └───────────────────────────┬──────────────────▲─────────────────────┘
              audio / text      │                  │  NDJSON event stream
              (multipart)       ▼                  │  (step · customer_message ·
   ┌──────────────────────────────┴────────────────┴───────────────────┐
   │                 TarangAI backend · FastAPI · :8000                │
   │   /sessions (the counter)   ·   /merchant (the shelf)             │
   │   /payments/webhook  ·  /status · /languages · /inventory          │
   │   /uploads (product photos, static)                                │
   └──────────┬──────────────────────┬──────────────────────┬───────────┘
              │                      │                      │
              ▼                      ▼                      ▼
   ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────────┐
   │     Sarvam AI   │   │     DeepSeek    │   │     Cashfree PG     │
   │  speech-to-text │   │  chat + tool    │   │  orders · UPI QR    │
   │  translate      │   │  calling        │   │  terminals · sandbox│
   │  text-to-speech │   │  (the agent's   │   │  payment simulate   │
   │  vision (photos)│   │   "brain")      │   └─────────────────────┘
   └─────────────────┘   └─────────────────┘
              │
              ▼
   ┌─────────────────┐
   │ Open Food Facts │   free product database, looked up by barcode
   └─────────────────┘   (from product_ai, for scan-to-draft)
```

Every external integration degrades gracefully: no Sarvam key → typing works, replies
stay English; no DeepSeek key → a rule-based agent parses items and quantities; no
Cashfree keys → payments run in demo mode with a simulate button.

---

## 2. Module map

```
 app/
 ├─ main.py .................... FastAPI app · CORS · /uploads static mount
 ├─ api/router.py .............. mounts the five route modules below
 ├─ api/routes/
 │   ├─ health.py .............. GET /health
 │   ├─ meta.py ................ GET /status · /languages · /inventory
 │   ├─ sessions.py ............ the counter: create session · voice/text turn
 │   │                          (NDJSON stream) · line edits · send-to-merchant ·
 │   │                          merchant/say · checkout · simulate payment · reset
 │   ├─ payments.py ............. POST /payments/webhook (Cashfree, HMAC-verified)
 │   └─ merchant.py ............ onboarding · inventory CRUD · voice/scan → drafts
 ├─ services/
 │   ├─ agent.py ................ the counter agent: LLM with tools, rule fallback
 │   ├─ orders.py ............... basket ops · hand-off · checkout · mark_paid
 │   ├─ store.py ................ in-memory Session / CartLine / Message / Payment
 │   ├─ shelf.py ................ merchant's writes to the shelf (create/update/
 │   │                          restock/remove) + name enrichment via Sarvam/LLM
 │   ├─ product_ai.py ........... merchant speech / photo / barcode → product drafts
 │   ├─ catalog.py .............. fuzzy search over every name of every item +
 │   │                          runtime translation cache (_translated_names)
 │   ├─ merchant.py ............. onboarding state, Cashfree terminal registration
 │   ├─ serialize.py ............ item_dict — the JSON shape shared with the UI
 │   └─ sarvam.py · llm.py · cashfree.py ......... thin HTTP clients
 ├─ core/
 │   ├─ config.py ............... pydantic Settings from .env, *_enabled flags
 │   ├─ db.py ................... SQLite (WAL): `merchant` + `items` tables,
 │   │                          one connection behind a threading.RLock
 │   └─ languages.py ............ the 11 languages, greetings, UI labels
 └─ data/inventory.py ........... Item dataclass · seed catalogue (_RAW) · the live
                                 INVENTORY dict, loaded from SQLite at import
```

---

## 3. One voice turn (the heart of the app)

`agent.customer_turn` runs inside the session's `asyncio.Lock`; every event below is
streamed to the UI as one NDJSON line.

```
  UI            agent (customer_turn)      Sarvam           DeepSeek     orders / cart
   │                 │                       │                 │                │
   │ POST /turn (audio | text)               │                 │                │
   │ holds session.lock for the whole turn   │                 │                │
   │────────────────▶│                       │                 │                │
   │                 │ STT: native + English (2 parallel calls)                 │
   │                 │──────────────────────▶│                 │                │
   │ step: hearing → understanding           │                 │                │
   │ customer_message (native + English)     │                 │                │
   │◀────────────────│                       │                 │                │
   │                 │ typed input: translate + detect in one call              │
   │                 │────────────────────────────────────────▶│                │
   │                 │ chat(system prompt + catalogue + tools) │                │
   │                 │ ◀ tool_calls: search_inventory · add_to_basket · set_quantity ·
   │                 │   remove_from_basket · mark_unavailable · send_to_shopkeeper
   │ tool events     │                       │                 │                │
   │                 │ basket ops (add_item / remove_item / …)
   │                 │─────────────────────────────────────────────────────────▶│
   │                 │ … up to 5 tool rounds … cart + total updates             │
   │                  ◀───────── final English reply ──────────│                │
   │                 │ translate EN → customer language        │                │
   │                 │──────────────────────▶│                 │                │
   │                 │ TTS per sentence, parallel, stitched WAV                 │
   │ agent_message + audio (WAV)             │                                  │
   │◀────────────────│                       │                                  │
   │                 │ handoff? → send_to_merchant: announces to BOTH
   │                 │ sides, each in their language (fire-and-forget)
   │ done            │                       │                 │                │
   │◀────────────────│                       │                 │                │
   │                 │                       │                 │                │
```

If DeepSeek is unavailable (no key, or the call fails), the same turn is handled by the
**rule-based agent** in `agent.py`: regex chunks the sentence, parses quantities
("aadha kilo" → 0.5), fuzzy-matches each name against the catalogue, and calls the same
basket ops. Remove verbs ("remove / cancel / hatao / …") take the item out.

---

## 4. Sale lifecycle (session stages)

```
                 send_to_shopkeeper ("that's all",        checkout ("Ask to pay":
                 tool, or Send button)                    Cashfree order + UPI QR)
 ┌──────────┐ ─────────────────────────────▶ ┌──────────┐ ─────────────────────▶ ┌─────────┐
 │ shopping │                                │ merchant │                       │ payment │──PAID──▶ ┌──────┐
 └──────────┘                                └──────────┘                       └─────────┘          │ paid │
   │    ▲                                        ▲                                                          └──────┘
   │    │                                        │
   │    │   basket editable in shopping AND merchant stages:
   │    │     · voice ("remove the milk")            PAID arrives one of three ways:
   │    │     · +/- stepper on the order card         · Cashfree webhook (HMAC-verified;
   │    │     · remove: − button at min qty → PATCH      needs https PUBLIC_BACKEND_URL)
   │    │       quantity 0                              · GET poll (refresh_payment)
   │    │                                               · sandbox "simulate" button
   │    │   shopkeeper marks a line out_of_stock →
   │    │   the line leaves the bill; the customer       mark_paid: stage → "paid",
   │    │   is told aloud                                  stock -= sold quantities,
   │    │                                                  spoken thanks to both sides
   │    └── payment / paid stages reject basket edits
   │       (LOCKED_STAGES)
   │
   │  cancel
   ▼
 ┌───────────┐
 │ cancelled │
 └───────────┘
```

---

## 5. Storage: what survives a restart

```
 persists across restarts              in memory only (lost on restart)
 (SQLite WAL: data/tarang.db)
 ┌────────────────────────────────┐  ┌────────────────────────────────────────┐
 │ merchant — one row, the shop's │  │ INVENTORY {sku: Item}                  │
 │ profile as JSON                │◀── sync, on every ──▶│   written by shelf.*, read by          │
 │                                │      write         │   catalog / agent on every turn        │
 │ items — one row per SKU        │  │                                        │
 │   names · aliases as JSON      │  │ _SESSIONS {id: Session}                │
 └────────────────────────────────┘  │   cart · messages (WAV audio) ·        │
                                     │   LLM history · payment state          │
                                     │                                        │
                                     │ _translated_names {(sku, lang)}        │
                                     │   Sarvam translations for languages    │
                                     │   without hand-written names           │
                                     │ _terminal_unavailable (cashfree)       │
                                     └────────────────────────────────────────┘
        ▲
        │  seeded from _RAW (inventory.py) the first
        │  time the items table is empty

 data/uploads/ — merchant product photos (static files)
```

Design intent: the shelf is the only thing that must survive restarts, so every change
is double-written (SQLite + the live dict) and the counter reads the live dict.
Sessions are ephemeral — one session is one sale at the counter.

---

## 6. Payment flow (Cashfree)

```
  UI / orders.checkout                Cashfree                    customer's phone
      │                                │                              │
      │  POST /orders                  │  order (+ terminal payload   │
      │───────────────────────────────▶│   if a terminal is on file)  │
      │                                │                              │
      │  terminal QR (POST /terminal/transactions);                  │
      │  if it failed once, remember and go straight to Order Pay:    │
      │  POST /orders/sessions (UPI "qrcode" + best-effort "link")    │
      │◀── QR (data URI) + pay link ───│                              │
      │                                │                              │
      │  [payment stage: the QR is on the counter screen]            │
      │                                │◀───── scan & pay ───────────│
      │                                │                              │
      │  payment is confirmed one of three ways:                     │
      │   · POST /payments/webhook — HMAC signature verified when     │
      │     Cashfree keys are set (needs https PUBLIC_BACKEND_URL)    │
      │   · GET /sessions/{id} → refresh_payment → GET /orders/{id}   │
      │   · sandbox: simulate button → Cashfree /simulate → poll      │
      │                                │                              │
      │  mark_paid → stage "paid", stock -= sold quantities,          │
      │  spoken thanks to customer AND shopkeeper                     │
```

Sandbox vs demo: with Cashfree keys the QR is a real Cashfree QR and the button uses
Cashfree's simulator; without keys everything is mock and the button settles instantly.
Money settles to the merchant account owning the API keys.
