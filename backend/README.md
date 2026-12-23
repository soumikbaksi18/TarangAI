# TarangAI Backend (FastAPI)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in Sarvam and Cashfree keys
fastapi dev app/main.py   # http://localhost:8000, docs at /docs
pytest                    # runs offline: no keys needed
```

Every integration degrades gracefully, so the app runs with any subset of keys:

| Key missing | What happens |
| --- | --- |
| `SARVAM_API_KEY` | No voice: type instead. Replies stay in English, and a rule-based agent parses items and quantities instead of the LLM (Sarvam-105B). |
| `CASHFREE_*` | Payments run in demo mode with a "Simulate UPI payment" button. With sandbox keys the QR is a real Cashfree QR and the button uses Cashfree's payment simulator. `CASHFREE_TERMINAL_ID` is optional. |

## Layout

- `app/data/inventory.py`: the shop's shelf. One record per item, with names in Hindi, Tamil, Kannada, Telugu, Bengali and Marathi plus romanised spellings. Other languages are translated by Sarvam at runtime and cached.
- `app/services/agent.py`: the counter agent. It hears (Sarvam STT), understands (Sarvam translate), thinks (Sarvam-105B with tools: `search_inventory`, `add_to_basket`, `set_quantity`, `remove_from_basket`, `mark_unavailable`, `checkout`, which sends the order to the shopkeeper and raises the Cashfree UPI QR) and speaks (Sarvam translate + TTS). Each step is streamed to the UI as NDJSON.
- `app/services/orders.py`: shopkeeper hand-off, out-of-stock handling, checkout (Cashfree order + dynamic UPI QR), and payment confirmation. Every announcement is spoken to each side in their own language.
- `app/services/camera.py` and `placement.py`: the optional RTSP counter camera (`COUNTER_CAMERA_URL`). A thread keeps the newest frame and reconnects; when a product is put down it is cropped and sent through the same scan as a phone photo.
- `app/services/catalog.py`: fuzzy search across every name of every item, plus localised names and units.
- `app/services/{sarvam,llm,cashfree}.py`: thin API clients.
- `app/services/store.py`: in-memory sessions (one session = one sale).

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/status` | Shop info and which integrations are live |
| `GET` | `/inventory?lang=ta-IN` | Catalogue with localised names |
| `POST` | `/sessions` | Start a sale (`customer_lang` null = auto-detect) |
| `GET` | `/sessions/{id}?after=N` | Sale state + messages after id N (polls Cashfree while awaiting payment) |
| `POST` | `/sessions/{id}/turn` | Customer speaks (`audio` WAV) or types (`text`): NDJSON event stream |
| `POST` | `/sessions/{id}/send-to-merchant` | Hand the basket to the shopkeeper |
| `PATCH` | `/sessions/{id}/items/{sku}` | Shopkeeper marks an item `packed` / `out_of_stock` |
| `POST` | `/sessions/{id}/merchant/say` | Shopkeeper speaks; relayed to the customer in their language |
| `POST` | `/sessions/{id}/checkout` | Create a Cashfree order and UPI QR for the exact total |
| `POST` | `/sessions/{id}/payment/simulate` | Demo mode only: mark paid |
| `GET` | `/sessions/{id}/audio/{message_id}?lang=` | Spoken audio (WAV) for a message |
| `POST` | `/payments/webhook` | Cashfree payment webhook, `PAYMENT_SUCCESS_WEBHOOK` (signature verified) |
