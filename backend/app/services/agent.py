"""The counter agent: hears the customer, works the basket with tools, answers in their language."""

import asyncio
import json
import logging
import re
import time
from collections.abc import AsyncIterator

from app.core.languages import LANGUAGES, language_name
from app.services import catalog, llm, merchant, orders, sarvam, speech
from app.services.store import Session, spawn

log = logging.getLogger(__name__)

MAX_TOOL_ROUNDS = 5

TOOLS = [
    {"type": "function", "function": {
        "name": "search_inventory",
        "description": "Fuzzy-search the shop's inventory by any name (English, Hindi, Tamil, Kannada, romanised, brand). Use when unsure which SKU the customer means.",
        "parameters": {"type": "object", "properties": {
            "query": {"type": "string", "description": "What the customer called the item"}},
            "required": ["query"]}}},
    {"type": "function", "function": {
        "name": "add_to_basket",
        "description": "Add an item to the basket (adds to any quantity already there).",
        "parameters": {"type": "object", "properties": {
            "sku": {"type": "string"},
            "quantity": {"type": "number", "description": "In the item's unit (kg items: 0.5 = 500 g)"}},
            "required": ["sku", "quantity"]}}},
    {"type": "function", "function": {
        "name": "set_quantity",
        "description": "Change an item's quantity in the basket to an exact amount. 0 removes it.",
        "parameters": {"type": "object", "properties": {
            "sku": {"type": "string"}, "quantity": {"type": "number"}},
            "required": ["sku", "quantity"]}}},
    {"type": "function", "function": {
        "name": "remove_from_basket",
        "description": "Remove an item from the basket.",
        "parameters": {"type": "object", "properties": {"sku": {"type": "string"}}, "required": ["sku"]}}},
    {"type": "function", "function": {
        "name": "mark_unavailable",
        "description": "Record that something the customer asked for is not sold here or is out of stock, so it shows on screen.",
        "parameters": {"type": "object", "properties": {
            "item_name_english": {"type": "string"},
            "item_name_as_said": {"type": "string", "description": "The item's name exactly as the customer said it, in their language/script"},
            "sku": {"type": "string", "description": "SKU if the item exists but is out of stock"},
            "reason": {"type": "string", "enum": ["not_sold", "out_of_stock"]}},
            "required": ["item_name_english", "reason"]}}},
    {"type": "function", "function": {
        "name": "checkout",
        "description": "The customer is done shopping, or asks for the bill, a payment QR code or a payment link. "
                       "Sends the order to the shopkeeper to pack and creates the UPI payment QR for the total on screen.",
        "parameters": {"type": "object", "properties": {}}}},
]


def _system_prompt(session: Session) -> str:
    stage_note = {
        "shopping": "The customer is choosing items.",
        "merchant": "The list has been sent to the shopkeeper, who is packing it. The customer may still add or change items; changes show up for the shopkeeper.",
        "payment": "The bill is created and the payment QR is on screen. The basket can no longer change. "
                   "If they ask for the QR or payment link again, tell them to scan the QR on the screen with any UPI app.",
        "paid": "The customer has paid. Thank them.",
    }.get(session.stage, "")
    return f"""You are TarangAI, the voice assistant behind the counter of {merchant.shop_name()}, a kirana (grocery) shop in {merchant.shop_city()}, India.
The customer speaks {language_name(session.customer_lang)}. The shopkeeper speaks {language_name(session.merchant_lang)}. You bridge them: you take the customer's order, and the shopkeeper gets the list in their own language.

Each customer message comes with an English translation. Speech recognition and translation can be imperfect, so use the catalogue's other names ("aka") to work out what they mean, e.g. "thakkali" is tomato, "pyaaz" is onion, "akki" is rice.

Rules:
- Change the basket only through tools, and never say something was added unless the tool returned ok.
- Use SKUs from the catalogue below. If you are unsure what they mean, call search_inventory, or ask one short question (e.g. which dal).
- Quantities are in the item's unit. Convert: "500 grams" of a per-kg item = 0.5, "half kilo" = 0.5, "quarter kilo" = 0.25. Bananas and eggs are per dozen. If no quantity is said, use 1.
- Handle several items in one message; call several tools at once.
- If something is not in the catalogue, or is OUT OF STOCK, call mark_unavailable and politely say it is not available; suggest a close alternative from the catalogue if there is one. Never invent items or prices.
- When the customer says they are done ("that's all", "bas", "nothing else", "bill please", "pack it") or asks to pay, for the QR code or for a payment link, call checkout. Then tell them their total and that the payment QR is on the screen to scan with any UPI app. Never say you cannot give a QR or payment link.
- Answer price questions from the catalogue.
- Your reply is spoken aloud to the customer. Write it in {language_name(session.customer_lang)}, in that language's own script (the language the customer is speaking now), never in another language. Keep it short, warm and simple: at most 2 short sentences, no lists, no markdown, no emojis, no SKUs. Write amounts like ₹80. Say what changed and ask if they need anything else.

Current stage: {stage_note}

Catalogue (SKU | name | price | stock | other names):
{catalog.catalogue_for_prompt()}"""


# ---------------------------------------------------------------- tool execution

async def _run_tool(session: Session, name: str, args: dict) -> dict:
    try:
        if name == "search_inventory":
            hits = catalog.search(str(args.get("query", "")))
            return {"results": [
                {"sku": it.sku, "name": it.name, "price": it.price, "unit": it.unit,
                 "in_stock": it.in_stock, "stock": it.stock, "match": score} for it, score in hits
            ] or "no match"}
        if name == "add_to_basket":
            return orders.add_item(session, str(args.get("sku", "")), float(args.get("quantity") or 1))
        if name == "set_quantity":
            return orders.set_quantity(session, str(args.get("sku", "")), float(args.get("quantity") or 0))
        if name == "remove_from_basket":
            return orders.remove_item(session, str(args.get("sku", "")))
        if name == "mark_unavailable":
            return orders.mark_unavailable(
                session, str(args.get("item_name_english", "")), str(args.get("item_name_as_said", "")),
                str(args.get("sku", "") or ""), str(args.get("reason", "not_sold")),
            )
        if name == "checkout":
            if session.stage in ("payment", "paid") and session.payment:
                return {"ok": True, "already_created": True, "total": session.payment.amount,
                        "note": "The payment QR is already on screen." if session.stage == "payment" else "Already paid."}
            if not session.billable_lines():
                return {"ok": False, "error": "The basket is empty; ask what they want first."}
            # The order is sent and the Cashfree QR created right after the reply (see customer_turn).
            return {"ok": True, "will_checkout": True, "total": session.total}
    except (TypeError, ValueError) as exc:
        return {"ok": False, "error": f"Bad arguments: {exc}"}
    return {"ok": False, "error": f"Unknown tool {name}"}


async def _llm_agent(session: Session, user_content: str) -> AsyncIterator[dict]:
    session.history.append({"role": "user", "content": user_content})
    for round_no in range(MAX_TOOL_ROUNDS + 1):
        messages = [{"role": "system", "content": _system_prompt(session)}, *session.history[-40:]]
        # never start the window on a dangling tool message
        while len(messages) > 1 and messages[1].get("role") == "tool":
            messages.pop(1)
        use_tools = round_no < MAX_TOOL_ROUNDS
        msg = await llm.chat(messages, tools=TOOLS if use_tools else None)
        tool_calls = msg.get("tool_calls") or []
        entry = {"role": "assistant", "content": msg.get("content") or ""}
        if tool_calls:
            entry["tool_calls"] = tool_calls
        session.history.append(entry)
        if not tool_calls:
            yield {"type": "reply", "text": (msg.get("content") or "").strip()}
            return
        for call in tool_calls:
            fn = call.get("function", {})
            name = fn.get("name", "")
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            result = await _run_tool(session, name, args)
            session.history.append({"role": "tool", "tool_call_id": call.get("id"), "content": json.dumps(result, ensure_ascii=False)})
            yield {"type": "tool", "name": name, "args": args, "result": result}
    yield {"type": "reply", "text": "Done. Anything else?"}


# ---------------------------------------------------------------- rule-based fallback

_NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "half": 0.5, "quarter": 0.25, "ek": 1, "do": 2, "teen": 3,
    "char": 4, "paanch": 5, "aadha": 0.5, "adha": 0.5,
}
_DONE = re.compile(r"\b(that'?s all|that is all|done|finish|nothing else|no more|bas|bill|checkout|pack it|pay|payment|qr|upi|link)\b", re.I)
_REMOVE = re.compile(r"\b(remove|cancel|don'?t want|do not want|no need|delete|hatao)\b", re.I)
_UNIT_WORDS = re.compile(r"\b(kgs?|kilos?|kilograms?|grams?|gms?|g|litres?|liters?|l|packets?|packs?|pieces?|pcs?|bottles?|dozens?|bunch(es)?|of|please|give|me|i|want|need|and|also|some|the|add)\b", re.I)


def _parse_chunk(chunk: str) -> tuple[float | None, bool, str]:
    grams = bool(re.search(r"\b\d+\s*(g|gm|gms|grams?)\b", chunk, re.I))
    qty = None
    m = re.search(r"(\d+(?:\.\d+)?)", chunk)
    if m:
        qty = float(m.group(1))
    else:
        for word in re.findall(r"[a-z]+", chunk.lower()):
            if word in _NUMBER_WORDS:
                qty = _NUMBER_WORDS[word] * (qty or 1) if word in ("half", "quarter") and qty else _NUMBER_WORDS[word]
                break
    rest = re.sub(r"\d+(\.\d+)?", " ", chunk)
    rest = re.sub(r"\b(" + "|".join(_NUMBER_WORDS) + r")\b", " ", rest, flags=re.I)
    rest = _UNIT_WORDS.sub(" ", rest)
    return qty, grams, re.sub(r"\s+", " ", rest).strip()


async def _rule_agent(session: Session, text_en: str, native: str) -> AsyncIterator[dict]:
    text = text_en or native
    if _DONE.search(text) and session.billable_lines():
        yield {"type": "tool", "name": "checkout", "args": {}, "result": {"ok": True, "will_checkout": True}}
        yield {"type": "reply", "text": f"Your total is ₹{catalog.fmt_number(session.total)}. Please scan the QR code on the screen to pay."}
        return
    removing = bool(_REMOVE.search(text))
    added, missing, removed = [], [], []
    for chunk in re.split(r",| and | aur |&| also | plus |\n", text, flags=re.I):
        qty, grams, name = _parse_chunk(chunk)
        if len(name) < 2:
            continue
        hits = catalog.search(name, limit=1, min_score=0.72)
        if not hits:
            missing.append(name)
            res = orders.mark_unavailable(session, name, name)
            yield {"type": "tool", "name": "mark_unavailable", "args": {"item_name_english": name}, "result": res}
            continue
        item = hits[0][0]
        if removing:
            res = orders.remove_item(session, item.sku)
            yield {"type": "tool", "name": "remove_from_basket", "args": {"sku": item.sku}, "result": res}
            if res.get("ok"):
                removed.append(item.name)
            continue
        if not item.in_stock:
            res = orders.mark_unavailable(session, item.name, sku=item.sku, reason="out_of_stock")
            yield {"type": "tool", "name": "mark_unavailable", "args": {"sku": item.sku}, "result": res}
            missing.append(item.name)
            continue
        q = qty or 1
        if grams and item.unit == "kg":
            q = q / 1000
        res = orders.add_item(session, item.sku, q)
        yield {"type": "tool", "name": "add_to_basket", "args": {"sku": item.sku, "quantity": q}, "result": res}
        if res.get("ok"):
            added.append(f"{catalog.qty_label(res['quantity'], item.unit, 'en-IN')} {item.name}")
    parts = []
    if added:
        parts.append(f"Added {', '.join(added)}.")
    if removed:
        parts.append(f"Removed {', '.join(removed)}.")
    if missing:
        parts.append(f"Sorry, {', '.join(missing)} is not available.")
    if session.cart and (added or removed):
        parts.append(f"Total ₹{catalog.fmt_number(session.total)}. Anything else?")
    if not parts:
        parts.append("Please tell me what you would like to buy, for example two kilos of tomatoes.")
    yield {"type": "reply", "text": " ".join(parts)}


# ---------------------------------------------------------------- reply language

_INDIC = re.compile(r"[ऀ-෿]")  # Devanagari … Malayalam/Sinhala: every Indian script we speak
_LATIN = re.compile(r"[A-Za-z]")


def _looks_english(text: str) -> bool:
    indic, latin = len(_INDIC.findall(text)), len(_LATIN.findall(text))
    return indic <= 0.2 * (indic + latin)


# Unicode block per language, to tell instantly (no API call) whether a reply is already in the right script
_SCRIPT = {
    "hi-IN": (0x0900, 0x097F), "mr-IN": (0x0900, 0x097F), "bn-IN": (0x0980, 0x09FF), "pa-IN": (0x0A00, 0x0A7F),
    "gu-IN": (0x0A80, 0x0AFF), "od-IN": (0x0B00, 0x0B7F), "ta-IN": (0x0B80, 0x0BFF), "te-IN": (0x0C00, 0x0C7F),
    "kn-IN": (0x0C80, 0x0CFF), "ml-IN": (0x0D00, 0x0D7F),
}


def _in_script(text: str, lang: str) -> bool:
    lo_hi = _SCRIPT.get(lang)
    if not lo_hi:
        return False
    indic = [ch for ch in text if 0x0900 <= ord(ch) <= 0x0DFF]
    if not indic or len(indic) < len(_LATIN.findall(text)):
        return False
    return sum(lo_hi[0] <= ord(ch) <= lo_hi[1] for ch in indic) / len(indic) > 0.85


async def _localise_reply(text: str, target: str) -> tuple[str, str]:
    """The agent's reply → (what the customer hears in `target`, an English copy for the records).

    The model is asked to answer in the customer's language but may still answer in English
    (or the rule-based agent did), so check which language it is in before translating.
    """
    if _in_script(text, target):
        # Already in the customer's language: speak it now; the English copy is filled in afterwards
        return text, ""
    try:
        if _looks_english(text):
            return (await sarvam.translate(text, "en-IN", target) if target != "en-IN" else text), text
        english, source = await sarvam.translate_detect(text, "en-IN")
        source = source if source in LANGUAGES else None
        if target == "en-IN":
            return english, english
        if source == target or source is None:
            return text, english
        # Answered in a different Indian language than the customer is speaking
        return await sarvam.translate(text, source, target), english
    except Exception as exc:
        log.warning("reply translation failed: %s", exc)
        return text, text


# ---------------------------------------------------------------- the turn

def _update_language(session: Session, detected: str | None, said: str = "") -> None:
    """Reply in whatever language the customer used last.

    Language-ID on one or two words in Latin letters ("OK", "Maggi", "bas") is unreliable, so
    those don't switch the conversation. Native script ("ಟೊಮ್ಯಾಟೊ ಕೊಡಿ"), a romanised sentence
    ("ek aam bhi dena") or a full English sentence do.
    """
    if session.lang_locked or detected not in LANGUAGES:
        return
    short_latin = _looks_english(said) and len(said.split()) < 3
    if session.customer_lang is None:
        session.customer_lang = "en-IN" if short_latin else detected
    elif not short_latin:
        session.customer_lang = detected


async def customer_turn(
    session: Session,
    audio: bytes | None = None,
    filename: str = "audio.wav",
    content_type: str = "audio/wav",
    text: str | None = None,
    heard: tuple[str, str, str | None] | None = None,
    stt_ms: int | None = None,
) -> AsyncIterator[dict]:
    """One exchange: customer speaks/types → agent acts → agent replies (streamed as events).

    `heard` = (native transcript, English, detected language) already produced by the realtime
    speech-to-text stream (see the /listen WebSocket); then no audio is uploaded or transcribed here.
    """
    async with session.lock:
        clock = time.perf_counter()
        timings: dict[str, int] = {}

        def lap(step: str) -> None:
            nonlocal clock
            now = time.perf_counter()
            timings[step] = round((now - clock) * 1000)
            clock = now

        native, text_en, detected = (text or "").strip(), "", None
        hint = session.customer_lang if session.lang_locked else None

        # 1. Listen
        if heard:
            native, text_en, detected = heard[0].strip(), (heard[1] or "").strip(), heard[2]
            if stt_ms is not None:
                timings["speech_to_text"] = stt_ms  # end of speech → final transcript, on the live stream
        elif audio:
            yield {"type": "step", "step": "hearing"}
            if not sarvam.enabled():
                yield {"type": "error", "message": "Voice needs a SARVAM_API_KEY in backend/.env. You can type instead."}
                return
            native_res, en_res = await asyncio.gather(
                sarvam.transcribe(audio, filename, content_type, hint, mode="transcribe"),
                sarvam.transcribe(audio, filename, content_type, hint, mode="translate"),
                return_exceptions=True,
            )
            if isinstance(native_res, BaseException):
                log.error("STT failed: %s", native_res)
                yield {"type": "error", "message": f"Could not hear that clearly ({native_res}). Please try again."}
                return
            native, detected = native_res
            if not isinstance(en_res, BaseException):
                text_en = en_res[0]
            lap("speech_to_text")
        elif native and sarvam.enabled() and not session.lang_locked:
            # Typed text: detect the language and translate to English in one call
            try:
                text_en, detected = await sarvam.translate_detect(native, "en-IN")
            except Exception as exc:
                log.info("translate/detect failed: %s", exc)

        if not native:
            yield {"type": "error", "message": "I didn't catch anything. Please speak again."}
            return

        _update_language(session, detected, native)
        await catalog.ensure_language(session.customer_lang)

        # 2. Understand
        yield {"type": "step", "step": "understanding"}
        if not text_en:
            try:
                text_en = await sarvam.translate(native, detected or session.customer_lang or None, "en-IN") \
                    if (detected or session.lang) != "en-IN" else native
            except Exception as exc:
                log.warning("translate to English failed: %s", exc)
                text_en = native
        lap("understand")
        cmsg = session.add_message(role="customer", to="both", lang=detected or session.lang, text=native, text_en=text_en)
        yield {"type": "customer_message", "message": cmsg.to_dict(), "session": session.to_dict(after=cmsg.id)}

        # 3. Think & act
        yield {"type": "step", "step": "thinking"}
        handoff = False
        reply_en = ""
        user_content = (
            f"Customer ({language_name(session.customer_lang)}) said: \"{native}\"\n"
            f"English translation: \"{text_en}\"\n"
            f"Basket before this message: {session.basket_summary_en()}"
            # repeated per turn: the model follows it more reliably here than in the system prompt alone
            + (f"\nReply in {language_name(session.customer_lang)}, in its own script."
               if session.lang != "en-IN" else "")
        )
        try:
            if not llm.enabled():
                raise llm.LLMError("no key")
            async for ev in _llm_agent(session, user_content):
                if ev["type"] == "reply":
                    reply_en = ev["text"]
                else:
                    handoff = handoff or (ev["name"] == "checkout" and ev["result"].get("will_checkout"))
                    yield {**ev, "session": session.to_dict(after=session._seq)}
        except llm.LLMError as exc:
            if llm.enabled():
                log.error("LLM failed, using rule-based agent: %s", exc)
            async for ev in _rule_agent(session, text_en, native):
                if ev["type"] == "reply":
                    reply_en = ev["text"]
                else:
                    handoff = handoff or (ev["name"] == "checkout" and ev["result"].get("will_checkout"))
                    yield {**ev, "session": session.to_dict(after=session._seq)}
        reply_en = reply_en or "Okay. Anything else?"
        lap("agent")

        # 4. Speak (text first, audio when ready)
        yield {"type": "step", "step": "speaking"}
        reply, reply_en = await _localise_reply(reply_en, session.lang)
        lap("translate_reply")
        amsg = session.add_message(role="agent", to="customer", lang=session.lang, text=reply, text_en=reply_en,
                                   translations={session.lang: reply}, kind="speech")
        # Synthesis starts now, before the browser even asks; its audio request then streams from Sarvam's
        # MP3 as it is generated (services/speech.py), so the first sound comes ~0.5 s after the text.
        speaking = speech.start(amsg, session.lang, reply)
        yield {"type": "agent_message", "message": amsg.to_dict()}
        if speaking:
            yield {"type": "audio", "message_id": amsg.id, "lang": session.lang}
        if not reply_en:
            spawn(_fill_english(amsg))

        # 5. Customer is done: hand the list to the shopkeeper and raise the Cashfree payment QR
        if handoff:
            if session.stage == "shopping":
                await orders.send_to_merchant(session, notify_customer=False)
            res = await orders.checkout(session, announce_customer=False)
            if not res.get("ok"):
                log.error("auto checkout failed for session %s: %s", session.id, res.get("error"))
                await orders.announce(
                    session,
                    "Sorry, I could not create the payment QR just now. The shopkeeper will set up your payment.",
                    to="customer",
                )
                await orders.announce(
                    session,
                    f"Could not create the payment QR automatically ({res.get('error')}). Please press Ask to pay.",
                    to="merchant",
                )

        # Let the shopkeeper follow the conversation in their own language too
        spawn(orders.translate_for_merchant(session, cmsg))
        spawn(orders.translate_for_merchant(session, amsg))
        timings["total"] = sum(timings.values())
        log.info("turn timings (ms): %s", timings)
        yield {"type": "done", "session": session.to_dict(after=cmsg.id - 1), "timings": timings}


async def _fill_english(msg) -> None:
    """English copy of a reply the model wrote natively, for the records (off the critical path)."""
    try:
        msg.text_en = await sarvam.translate(msg.text, msg.lang, "en-IN")
    except Exception as exc:
        log.info("english copy failed: %s", exc)


async def greet(session: Session) -> None:
    await orders.announce(
        session,
        f"Namaste! Welcome to {merchant.shop_name()}. Tell me what you would like to buy, in any language.",
        to="customer",
        kind="speech",
    )
