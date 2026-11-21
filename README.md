# TarangAI

Customers speak their language. Shopkeepers sell in theirs. TarangAI translates, bills and collects in between.

A voice agent behind the counter of a kirana shop:

1. **Listen**: the customer speaks in any Indian language (or types, even romanised: "rendu kilo thakkali"). Sarvam speech-to-text transcribes it and detects the language.
2. **Think**: a DeepSeek agent with tools finds each item in the shop's inventory, by any of its names, and fills the basket live on screen. Items the shop doesn't sell, or has run out of, are flagged and the agent suggests an alternative.
3. **Speak**: the agent answers in the customer's language with Sarvam translation and text-to-speech.
4. **Hand off**: when the customer says "that's all", the order goes to the shopkeeper in *their* language, read aloud. The shopkeeper ticks items packed or out of stock, and can talk back. Their words reach the customer translated.
5. **Collect**: the shopkeeper requests payment, and Cashfree creates an order for the exact total plus a dynamic UPI QR (on the Cashfree terminal if `CASHFREE_TERMINAL_ID` is set, otherwise a Cashfree UPI QR). The money settles straight to the merchant's Cashfree account. When it's paid, both sides hear "payment received" in their own language.

## Run it

```bash
# backend (terminal 1)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # add SARVAM_API_KEY, DEEPSEEK_API_KEY, CASHFREE_APP_ID/SECRET_KEY
fastapi dev app/main.py     # http://localhost:8000

# frontend (terminal 2)
cd frontend
npm install
npm run dev                 # http://localhost:3000
```

Screens:

- **`/` Counter**: the customer-facing screen with the orb, push-to-talk, live basket and payment QR. In "One screen" mode the shopkeeper's panel and announcements are on this screen too.
- **`/merchant` Shopkeeper**: the order in the shopkeeper's language, with pack and out-of-stock buttons, "Request payment" and talk-back. Switch the counter to "Two screens" and open this on another device.
- **`/inventory`**: the catalogue in any language.
- **`/pay/{id}`**: the page the customer's phone opens from the QR (and Cashfree's return URL).

Running on other ports? Set `NEXT_PUBLIC_API_URL` for the frontend, and `CORS_ORIGINS` / `FRONTEND_URL` for the backend.

## Demo script

1. Start a sale with the customer on **Auto-detect** and the shopkeeper on **ಕನ್ನಡ**.
2. Say, in Tamil: *"இரண்டு கிலோ தக்காளி, ஒரு பாக்கெட் பால், ஒரு மாம்பழம் வேணும்"*. Tomato and milk land in the basket in Tamil. Mango is out of stock, and the agent offers apples or oranges.
3. Say *"அவ்வளவுதான்"* ("that's all"). The shopkeeper hears the order in Kannada.
4. Shopkeeper: tick the items, press **Request payment**, and scan the QR (or **Simulate UPI payment** in demo mode).
