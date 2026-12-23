<div align="center">

# TarangAI

**Customers speak their language. Shopkeepers sell in theirs. TarangAI translates, bills and collects in between.**

A voice-first counter for India's kirana shops: the customer orders out loud in any of 11 Indian languages,
the shopkeeper packs in their own language, and the customer pays by UPI with a QR code, all without touching a screen.

<br />

<a href="https://www.sarvam.ai"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brands/sarvam-white.svg" />
  <img src="frontend/public/brands/sarvam.svg" alt="Sarvam AI" height="34" />
</picture></a>
&nbsp;&nbsp;&nbsp;&nbsp;
<a href="https://www.cashfree.com"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brands/cashfree-white.svg" />
  <img src="frontend/public/brands/cashfree.svg" alt="Cashfree Payments" height="34" />
</picture></a>

<sub>Voice, language and AI by <b>Sarvam AI</b> · Payments by <b>Cashfree</b></sub>

🏆 **2nd Place, Cashfree × Sarvam AI Buildathon** · [▶ Watch the demo](https://x.com/DsouzaJovian/status/2124176594784899157)

</div>

---

## Contents

- [The problem](#the-problem)
- [A sale, end to end](#a-sale-end-to-end)
- [Built on Sarvam AI](#built-on-sarvam-ai)
- [Built on Cashfree Payments](#built-on-cashfree-payments)
- [Features](#features)
- [Languages](#languages)
- [Architecture](#architecture)
- [Run it locally](#run-it-locally)
- [Demo script](#demo-script)
- [API reference](#api-reference)
- [Tests](#tests)

## The problem

In a mixed-language Indian city, the customer at the counter often doesn't speak the shopkeeper's language.
Orders get misheard, items get missed, and the bill is worked out by hand. TarangAI sits between them
as a voice assistant. It hears the customer in their language, fills the basket against the shop's real
stock, reads the order to the shopkeeper in *their* language, and raises a UPI QR for the exact total.
The money settles straight into the merchant's Cashfree account.

## A sale, end to end

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer (Tamil)
    participant T as TarangAI counter
    participant S as Sarvam AI
    participant CF as Cashfree
    actor K as Shopkeeper (Kannada)

    C->>T: "இரண்டு கிலோ தக்காளி, ஒரு பாக்கெட் பால்"
    T->>S: Speech-to-text (Saaras) + language ID
    T->>S: Sarvam-105B agent with tools
    Note over T: Basket fills live: tomato 2 kg, milk 1
    T->>S: Reply in Tamil, spoken with Bulbul TTS
    T-->>C: 🔊 "Added 2 kg tomato and 1 milk, ₹110. Anything else?"
    Note over T: Mic reopens by itself (hands-free)
    C->>T: "அவ்வளவுதான்" ("that's all")
    T->>S: Translate the order into Kannada + TTS
    T-->>K: 🔊 "New order: 2 items, ₹110. Please pack: ಟೊಮ್ಯಾಟೊ 2 ಕೆಜಿ, ಹಾಲು 1"
    T->>CF: Create order + dynamic UPI QR for ₹110
    T-->>C: QR on screen + payment link
    C->>CF: Pays with any UPI app
    CF-->>T: Webhook / status poll → PAID
    T-->>C: 🔊 "Payment received" (Tamil)
    T-->>K: 🔊 "Payment received" (Kannada)
```

1. **Listen.** The customer taps once and speaks in any Indian language, or types, even in romanised form ("rendu kilo thakkali").
2. **Think.** A Sarvam-105B agent with tools matches each item to the shop's inventory by any of its names, in any language, and fills the basket live on screen. Items the shop doesn't sell, or has run out of, are flagged, and the agent suggests an alternative.
3. **Speak.** The agent replies in the language the customer just used, out loud. Then the mic opens again on its own for the next item.
4. **Hand off.** When the customer says they're done, the order goes to the shopkeeper in the shopkeeper's language and is read aloud.
5. **Collect.** In the same breath, Cashfree creates an order for the exact total and a dynamic UPI QR. Both sides hear "payment received" in their own language when it's paid, and the stock is reduced.

## Built on Sarvam AI

Every word heard, understood, translated, written or spoken in TarangAI goes through Sarvam AI, using one `SARVAM_API_KEY`.

| Capability | Sarvam model / API | Where TarangAI uses it |
| --- | --- | --- |
| **Speech-to-text** | `saaras:v4` · `POST /speech-to-text` | Every customer turn is transcribed in its own language **and** translated to English in parallel (`mode=transcribe` + `mode=translate`), so the agent sees both. It also detects the spoken language. |
| **Agent brain (LLM)** | `sarvam-105b` · `POST /v2/chat/completions` with tool calling | The counter agent. It calls tools to search inventory, add or change items, mark items unavailable and check out, then writes the reply in the customer's language and script. It runs with `reasoning_effort: none` for fast replies. |
| **Structured extraction** | `sarvam-105b` · JSON mode | The merchant speaks or types *"ಐದು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಕಿಲೋಗೆ ನಲವತ್ತು"* and gets product drafts with name, unit, price, stock and category. Several products can go in one sentence. |
| **Romanised aliases** | `sarvam-105b` · JSON mode | Every new product gets spellings customers actually say ("tamatar", "thakkali", "tamate"), so it can be ordered by voice straight away. |
| **Vision** | `gemma4` on `POST /v2/chat/completions` | The merchant photographs a pack or loose produce, and the model reads the brand, name, pack size and MRP off curved, stylised packaging. |
| **Translation** | `sarvam-translate:v1` (known source) · `mayura:v1` (auto-detect) · `POST /translate` | Agent replies go to the customer's language, orders to the shopkeeper's, and shopkeeper talk-back to the customer. Product names are translated into 6 core languages, and every message gets an English copy for the record. |
| **Language ID** | `mayura:v1` auto-detect · `POST /text-lid` | Typed input (including romanised Hindi, Tamil and others) is identified and translated in a single call. |
| **Text-to-speech** | `bulbul:v3`, voice `priya` · `POST /text-to-speech` | Every reply and announcement is spoken in the listener's language. Long replies are synthesised in parallel chunks and stitched into one WAV. |

**How the language logic works:**
- **Same language back.** The reply always comes back in the language the customer just spoke. If the model answers in English or another language, TarangAI detects it and translates before speaking.
- **Mid-conversation switching.** Switch from Kannada to Hindi to English and the agent follows. Native script, a romanised sentence or a full English sentence counts as a switch.
- **Short words don't flip the language.** One- or two-word Latin input ("OK", "Maggi", "bas") keeps the current language, because guessing the language of a single word is unreliable.
- **Two languages at once.** The customer and the shopkeeper each hear everything in their own language. The conversation history panel shows both.

## Built on Cashfree Payments

Every rupee goes through Cashfree Payment Gateway and settles directly to the merchant account that owns the API keys. TarangAI never holds money.

| Capability | Cashfree API | What it does in TarangAI |
| --- | --- | --- |
| **Merchant onboarding** | `POST /terminal` (Create Terminal) · `GET /terminal/{phone}` | In the merchant app, the shopkeeper enters store name, address, operator, mobile, email, terminal type and note. TarangAI registers the shop's counter as a **Cashfree terminal** and reuses an existing terminal for the same phone number. If Cashfree rejects the details, the profile is still saved and the merchant can retry from the Shop tab. |
| **Orders** | `POST /orders` | Each sale becomes a Cashfree order for the **exact basket total**, with the items in the order note and the `/pay/{id}` page as the return URL. |
| **Dynamic UPI QR on the terminal** | `POST /terminal/transactions` (`QR_CODE`) | When the shop has a terminal (`CASHFREE_TERMINAL_ID` or onboarding), the QR is raised on it. |
| **UPI QR + payment link (fallback)** | `POST /orders/sessions` (UPI channels `qrcode` and `link`) | Without a terminal, or if it fails, TarangAI creates a plain Cashfree UPI QR plus a UPI intent link, so the customer can scan or tap. |
| **Payment status** | `GET /orders/{order_id}` | While the QR is up, the counter polls the order (at most every 3 s) until `order_status == PAID`. |
| **Webhooks** | `PAYMENT_SUCCESS_WEBHOOK` at `POST /payments/webhook` | With a public HTTPS backend (`PUBLIC_BACKEND_URL`), Cashfree pushes the result. Every webhook is **signature-verified** (HMAC-SHA256 over `x-webhook-timestamp` + body) before a sale is marked paid. |
| **Sandbox simulator** | `POST /simulate` | In the sandbox, **Simulate payment** marks the real Cashfree payment as `SUCCESS`, exactly as if a customer had paid. Good for demos without a phone. |

**What happens around the payment:**
- **Voice checkout.** No button needed. When the customer says "that's all", "bill please", or asks for the QR or a payment link in any language, the agent sends the order to the shopkeeper and creates the Cashfree QR in the same turn. The shopkeeper's **Ask to pay** button still works as a manual path.
- **One payment per sale.** Asking for the QR again shows the same payment. It never creates a duplicate.
- **Stock is updated only when paid.** Inventory goes down only on confirmed payment.
- **Spoken confirmation.** "Payment received" is spoken to the customer and to the shopkeeper, each in their own language.
- **Graceful failure.** If Cashfree can't create the QR, the customer is told politely, and the shopkeeper is asked to press **Ask to pay**.
- **Demo mode.** Without Cashfree keys, payments run against a mock with a simulate button, so the full flow still works offline.

## Features

### 🗣️ Counter (`/app`)

What the customer sees. It defaults to a 1024×600 counter display on desktop.

- **Hands-free conversation.** Tap once and keep talking. After each reply the mic reopens on its own, and it closes when the customer pauses. It stops at payment, on **Pause mic**, or after 12 s of silence, and it never records the speaker's own audio.
- **Any language, auto-detected,** with replies in the same language and script. You can also lock a language from the picker.
- **A live basket** that fills as the customer speaks, with item names in the customer's language.
- **Out of stock or not sold?** It's flagged on screen, and the agent offers a close alternative from the shelf.
- **Price questions.** "How much are onions?" is answered from the catalogue.
- **Voice checkout** straight to the Cashfree UPI QR, plus an "Open payment link" button.
- **Type instead,** with one-tap suggestion chips for shy customers or noisy shops.
- **One or two screens.** Run the shopkeeper panel on the same screen, or on a second device.

### 🧑‍🍳 Shopkeeper screen (`/app/merchant`)

- The order arrives in the shopkeeper's language and is **read aloud**.
- Tick each item **packed** or **out of stock**. Out of stock removes the item from the bill and tells the customer in their language.
- **Talk back.** The shopkeeper speaks in their language and the customer hears it translated.
- **Request payment** raises the Cashfree QR manually.

### 📱 Merchant app (`/shop`)

A phone app for the shop owner. On a laptop it opens in a phone frame.

- **Onboarding** registers the shop as a Cashfree terminal (see above).
- **Inventory.** Search in any language, filter by shelf, low or out of stock, change stock with − / +, and edit or delete products.
- **Add products three ways.** Each result is a draft to check before saving:
  - **Scan.** Photograph a pack and Sarvam Vision reads it. A barcode the phone detects is looked up on [Open Food Facts](https://world.openfoodfacts.org).
  - **Speak.** "Five kilos of tomato, forty a kilo" in any language. Sarvam transcribes, and Sarvam-105B extracts the products.
  - **Type.** Free text in any language, or a blank form.
- **Counter camera (RTSP).** With a camera over the counter, put a product down and it is scanned: no phone needed. See [below](#counter-camera-rtsp).
- **No duplicates.** A product already on the shelf is restocked rather than added twice.
- **Ready for voice orders straight away.** New products get names in 6 languages (Sarvam Translate) and romanised spellings (Sarvam-105B).

### 📷 Counter camera (RTSP)

Point any RTSP (CCTV / IP) camera at the counter and set `COUNTER_CAMERA_URL` in `backend/.env`. **Add → Scan** in the merchant app then shows the live counter:

```
RTSP camera ─► reader thread ─► placement detection ─► crop ─► barcode + Sarvam Vision ─► draft to check
 (H.264/265)   newest frame,     OpenCV, compares with          (same path as a phone photo)
               reconnects        the empty counter
```

- **Notices products by itself.** Each picture is compared with the empty counter. It waits for the picture to be still, so a hand reaching in doesn't trigger a scan, and it ignores products being taken away.
- **Never lags.** Only the newest frame is kept, so a slow scan can't delay the video.
- **Survives outages.** If the camera or network drops, it reconnects with a growing wait.
- **Only on while the scan screen is open.** The camera is released about 15 seconds after the screen closes.

The camera must stay fixed, and products go down one at a time with the label facing it. To try it without an RTSP camera, set `COUNTER_CAMERA_URL=0` to use the computer's webcam.

> **Security:** the backend has no login, so anyone who can reach it can open the camera picture while the camera is on. Keep it on the shop's own network, and don't set a camera while the backend is exposed through a public tunnel.

### 🖥️ Kiosk hardware

The counter runs on a **Raspberry Pi 5 with a 7" 1024×600 touchscreen**. It includes a built-in **Wi-Fi settings** screen (Menu → Device → Wi-Fi) with an on-screen keyboard, and a 3D-printable stand (`frontend/public/models/*.stl`). See [kiosk/README.md](kiosk/README.md).

### 🌐 Landing page (`/`)

Product, hardware (with an interactive 3D model of the stand), languages, merchants and security sections.

## Languages

Customers and shopkeepers can each use any of these 11, independently:

| | | | |
| --- | --- | --- | --- |
| English | हिन्दी Hindi | தமிழ் Tamil | ಕನ್ನಡ Kannada |
| తెలుగు Telugu | বাংলা Bengali | मराठी Marathi | ગુજરાતી Gujarati |
| മലയാളം Malayalam | ਪੰਜਾਬੀ Punjabi | ଓଡ଼ିଆ Odia | |

The shelf ships with names in Hindi, Tamil, Kannada, Telugu, Bengali and Marathi, plus romanised spellings. Other languages are translated by Sarvam at runtime and cached.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Next.js 16 frontend"]
        CT["/app Counter<br/>hands-free mic, live basket, QR"]
        MS["/app/merchant<br/>Shopkeeper"]
        SH["/shop<br/>Merchant app"]
        PY["/pay/{id}"]
    end

    subgraph API["FastAPI backend"]
        AG["agent.py<br/>Sarvam-105B + tools"]
        OR["orders.py<br/>hand-off, checkout, paid"]
        PA["product_ai.py<br/>voice / photo → products"]
        CA["catalog.py<br/>multilingual fuzzy search"]
        DB[("SQLite<br/>profile + inventory")]
    end

    SV["Sarvam AI<br/>Saaras STT · Sarvam-105B · Vision<br/>Translate · Mayura · Bulbul TTS"]
    CF["Cashfree PG<br/>Terminal · Orders · UPI QR<br/>Status · Webhooks · Simulator"]

    CT -- "audio / text (NDJSON stream)" --> AG
    MS --> OR
    SH --> PA
    AG --> CA --> DB
    AG --> OR
    PA --> DB
    AG <--> SV
    PA <--> SV
    CAM["RTSP counter camera"] -- "frames" --> PA
    OR <--> SV
    OR <--> CF
    CF -- "webhook" --> OR
    PY --> CF
```

```
TarangAI/
├── backend/                 FastAPI
│   ├── app/services/
│   │   ├── agent.py         the counter agent: hear → understand → think (tools) → speak
│   │   ├── orders.py        shopkeeper hand-off, out-of-stock, checkout, payment confirmation
│   │   ├── sarvam.py        Sarvam client: STT, translate, language ID, vision, TTS
│   │   ├── llm.py           Sarvam-105B chat completions with tool calling
│   │   ├── cashfree.py      Cashfree client: terminal, orders, UPI QR, status, simulator, webhooks
│   │   ├── merchant.py      merchant profile + Cashfree terminal onboarding
│   │   ├── product_ai.py    voice / text / photo → product drafts
│   │   ├── camera.py        RTSP counter camera: read, reconnect, scan what is put down
│   │   ├── placement.py     notices a product being put on the counter (OpenCV)
│   │   ├── photos.py        product photos on disk
│   │   ├── catalog.py       fuzzy search across every name of every item
│   │   └── shelf.py         inventory persistence + multilingual names
│   └── tests/               offline test suite (pytest)
├── frontend/                Next.js 16 + React 19 + Tailwind 4
│   └── src/app/             / landing · /app counter · /app/merchant · /shop · /pay/[id]
└── kiosk/                   Raspberry Pi launcher + setup guide
```

## Run it locally

**Requirements:** Python 3.12+ and Node 20+.

```bash
# backend (terminal 1)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # add SARVAM_API_KEY and CASHFREE_APP_ID / CASHFREE_SECRET_KEY
fastapi dev app/main.py     # http://localhost:8000  (API docs at /docs)

# frontend (terminal 2)
cd frontend
npm install
npm run dev                 # http://localhost:3000
```

Open **http://localhost:3000/app** for the counter and **http://localhost:3000/shop** for the merchant app.

### Configuration (`backend/.env`)

| Variable | Needed for | Default |
| --- | --- | --- |
| `SARVAM_API_KEY` | Voice, translation, TTS, vision and the agent's brain | none |
| `SARVAM_LLM_MODEL` | The agent and product extraction | `sarvam-105b` |
| `SARVAM_LLM_REASONING_EFFORT` | `none` (fastest) · `low` · `medium` · `high` | `none` |
| `SARVAM_VISION_MODEL` | Product photo recognition | `gemma4` |
| `SARVAM_TTS_SPEAKER` | The spoken voice | `priya` |
| `COUNTER_CAMERA_URL` | Counter camera: `rtsp://user:password@ip:554/path`, or `0` for a webcam (optional) | none (off) |
| `COUNTER_CAMERA_MIN_AREA` | Smallest product to notice, as a share of the picture | `0.01` |
| `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` | Real Cashfree orders and UPI QR | none (demo mode) |
| `CASHFREE_ENV` | `sandbox` or `production` | `sandbox` |
| `CASHFREE_TERMINAL_ID` | Raise QRs on a Cashfree terminal (optional; onboarding can create one) | none |
| `PUBLIC_BACKEND_URL` | HTTPS URL for Cashfree webhooks, e.g. an ngrok tunnel (optional; otherwise status is polled) | none |
| `FRONTEND_URL` / `CORS_ORIGINS` | Running the frontend elsewhere | `http://localhost:3000` |

For the frontend, set `NEXT_PUBLIC_API_URL` if the backend isn't on `http://localhost:8000`.

**Every integration degrades gracefully:**
- **Without Sarvam:** you type instead of speaking, and a rule-based agent handles orders in English.
- **Without Cashfree:** payments run in demo mode with a simulate button.

The test suite runs with no keys at all.

## Demo script

1. Open `/app`. Set **Customer: Auto** and **Shopkeeper: ಕನ್ನಡ**, then tap **Start a sale** (the only tap you'll need).
2. Say in Tamil: *"இரண்டு கிலோ தக்காளி, ஒரு பாக்கெட் பால் வேணும்"*. Tomato and milk land in the basket, and the agent answers in Tamil.
3. Without touching anything, say: *"ஒரு மாம்பழம்"* (a mango). It's out of stock, and the agent offers an alternative.
4. Switch language mid-order, for example in Hindi: *"आधा किलो प्याज़ भी दो"*. The reply comes back in Hindi.
5. Say *"bas, itna hi"* ("that's all"). The shopkeeper hears the order in Kannada, and the **Cashfree UPI QR** for the exact total appears.
6. Scan the QR with any UPI app (sandbox), or press **Simulate payment**. Both sides hear "payment received" in their own language.

Merchant side: open `/shop`, onboard the store (this creates the Cashfree terminal), then **Add → Scan** a biscuit packet or **Add → Speak** *"ಐದು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಕಿಲೋಗೆ ನಲವತ್ತು"*. The new product can be ordered by voice at the counter straight away.

## API reference

<details>
<summary>Backend endpoints (FastAPI, interactive docs at <code>/docs</code>)</summary>

**Sales (the counter)**

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/status` | Shop info and which integrations are live (Sarvam, LLM model, Cashfree env and terminal) |
| `GET` | `/languages` | Supported languages with UI labels |
| `GET` | `/inventory?lang=ta-IN` | Catalogue with localised names |
| `POST` | `/sessions` | Start a sale (`customer_lang: null` = auto-detect) |
| `GET` | `/sessions/{id}?after=N` | Sale state + messages after id N (polls Cashfree while awaiting payment) |
| `PATCH` | `/sessions/{id}` | Change the customer / shopkeeper language |
| `POST` | `/sessions/{id}/turn` | Customer speaks (WAV): NDJSON stream of `step`, `tool`, `agent_message`, `audio`, `done` |
| `POST` | `/sessions/{id}/text` | Customer types: same NDJSON stream |
| `POST` | `/sessions/{id}/send-to-merchant` | Hand the basket to the shopkeeper |
| `PATCH` | `/sessions/{id}/items/{sku}` | Shopkeeper marks an item `packed` / `out_of_stock`, or changes its quantity |
| `POST` | `/sessions/{id}/merchant/say` | Shopkeeper speaks; relayed to the customer in their language |
| `POST` | `/sessions/{id}/checkout` | Create the Cashfree order + UPI QR for the exact total |
| `POST` | `/sessions/{id}/payment/simulate` | Sandbox / demo: mark paid (uses Cashfree's simulator in the sandbox) |
| `POST` | `/sessions/{id}/reset` | Cancel the sale |
| `GET` | `/sessions/{id}/audio/{message_id}?lang=` | Spoken audio (WAV) for a message |
| `POST` | `/payments/webhook` | Cashfree payment webhook (signature-verified) |

**Merchant app**

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` / `DELETE` | `/merchant/profile` | Read or reset the merchant profile |
| `POST` | `/merchant/onboard` | Save store details and register the Cashfree terminal |
| `POST` | `/merchant/terminal/register` | Retry Cashfree terminal registration |
| `GET` / `POST` | `/merchant/inventory` | List or add products |
| `PATCH` / `DELETE` | `/merchant/inventory/{sku}` | Edit or delete a product |
| `POST` | `/merchant/inventory/{sku}/stock` | Change stock |
| `POST` | `/merchant/inventory/voice` | Speech or text → product drafts (Sarvam STT + Sarvam-105B) |
| `POST` | `/merchant/inventory/scan` | Photo and/or barcode → product draft (Sarvam Vision + Open Food Facts) |
| `GET` | `/merchant/camera?after=N` | Counter camera state + scans after id N (polling keeps the camera on) |
| `GET` | `/merchant/camera/frame` | The camera's latest picture (JPEG) |
| `POST` | `/merchant/camera/scan` | Scan what is on the counter now |
| `POST` | `/merchant/camera/relearn` | The counter is empty: learn it again |
| `POST` | `/merchant/uploads` | Upload a product photo |

</details>

## Tests

```bash
cd backend && pytest        # offline: rule-based agent, mock payments, no keys needed
cd frontend && npm test     # unit tests (kiosk Wi-Fi parsing)
```

---

<div align="center">
<sub>Built with <a href="https://www.sarvam.ai">Sarvam AI</a> and <a href="https://www.cashfree.com">Cashfree Payments</a> for the kirana shops of India.</sub>
</div>
