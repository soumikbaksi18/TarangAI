"""Turn what the merchant shows or says into product drafts for the shelf.

Three inputs, one output (a list of drafts the merchant confirms before saving):
  * voice  "ಐದು ಕಿಲೋ ಟೊಮ್ಯಾಟೊ, ಕಿಲೋಗೆ ನಲವತ್ತು"  -> Sarvam STT + translate -> Sarvam LLM -> drafts
  * scan   a photo of the pack -> Sarvam vision model (+ barcode -> Open Food Facts as a hint)
  * text   typed, in any language (same path as voice, minus the speech step)
Each draft says whether it matches a product already on the shelf (then saving restocks it).
"""

import json
import logging
import re

import httpx

from app.data.inventory import UNITS, categories
from app.services import catalog, llm, photos, sarvam

log = logging.getLogger(__name__)

OFF_URL = "https://world.openfoodfacts.org/api/v2/product/{code}.json"
OFF_FIELDS = "product_name,product_name_en,brands,quantity,image_front_url,image_url,categories_tags"


def _shelf_for_prompt() -> str:
    return "\n".join(f"{i.sku} | {i.name}{f' ({i.pack})' if i.pack else ''} | {i.unit} | ₹{catalog.fmt_number(i.price)}"
                     for i in catalog.INVENTORY.values())


def _system_prompt() -> str:
    return f"""You help an Indian kirana shopkeeper add products to their shop's inventory.
From what they said or from the text on a product's label, extract the products.

Return JSON: {{"products": [{{
  "name": "short English product name a customer would recognise, with brand for packaged goods, e.g. 'Maggi Masala Noodles', 'Tomato'",
  "pack": "pack size if any, e.g. '70 g', '1 L', '500 ml', else ''",
  "category": one of {json.dumps(categories())} (or a new short category if none fit),
  "unit": one of {json.dumps(UNITS)} (loose produce and grains by weight = "kg"; packaged goods = "packet", "bottle" or "piece"),
  "price": selling price in rupees per unit as a number (use the MRP on a label), or null if not said,
  "stock": how many units they have as a number, or null if not said,
  "emoji": one emoji for the product,
  "aliases": up to 8 lowercase words customers might say for it, in Latin letters (brand, short forms, romanised Hindi/Tamil/Kannada/Telugu names),
  "match_sku": the SKU from the shelf below if this is the same product already stocked (same item and pack size), else null
}}]}}

Rules: never invent a price or stock that was not said or printed. Convert spoken numbers ("forty", "ನಲವತ್ತು") to digits.
"5 kilo tomato, 40 rupees a kilo" -> unit kg, stock 5, price 40. "10 packets of Parle-G at 10 each" -> unit packet, stock 10, price 10.
If nothing is a product, return {{"products": []}}.

The shelf now (SKU | name | unit | price):
{_shelf_for_prompt()}"""


async def drafts_from_text(text_en: str, original: str | None = None, source: str = "voice") -> list[dict]:
    text_en = (text_en or "").strip()
    if not text_en:
        return []
    if not llm.enabled():
        return [_fallback_draft(text_en)]
    user = f"The shopkeeper said: {original}\nEnglish: {text_en}" if original and original != text_en else f"The shopkeeper said: {text_en}"
    return await _extract(user, source)


async def scan(data: bytes | None, mime: str, barcode: str | None) -> dict:
    """A product photo and/or barcode, from the phone or the counter camera -> drafts, with the photo saved."""
    off = await lookup_barcode(barcode) if barcode else None
    drafts = await drafts_from_photo(data, mime, barcode, off)
    image_url = photos.save(data, mime) if data and drafts else ""
    for d in drafts:
        if image_url:
            d["image"] = image_url  # the merchant's own photo beats a database photo
    return {"drafts": drafts, "barcode_product": off, "image": image_url}


async def drafts_from_photo(image: bytes | None, mime: str, barcode: str | None, off: dict | None) -> list[dict]:
    """A product photo (and/or its barcode) -> one draft.

    The photo goes to Sarvam's vision model, which reads the pack (name, brand, size, MRP) the way
    a person would; plain OCR can't read curved, stylised packaging. A barcode found in Open Food
    Facts is passed in as a strong hint. Without a photo or Sarvam, the barcode alone goes to the Sarvam LLM.
    """
    hint = ""
    if off:
        hint = f"\nIts barcode {barcode} is in a product database as: {json.dumps(off, ensure_ascii=False)}"
    elif barcode:
        hint = f"\nIts barcode is {barcode} (not in the product database)."
    drafts: list[dict] = []
    if image and sarvam.enabled():
        prompt = ("This photo was taken by the shopkeeper to add a product. Identify the main product in it "
                  "(read the brand, product name, pack size and MRP printed on it). For loose produce, name it."
                  f"{hint}\nReply with JSON only.")
        reply = await sarvam.vision(prompt, image, mime, system=_system_prompt())
        drafts = [d for d in (_normalise(p, "scan") for p in _parse_products(reply)) if d][:1]
    elif off or barcode:
        drafts = (await _extract("A product was scanned." + hint, "scan"))[:1] if llm.enabled() else (
            [_fallback_draft(off["name"], pack=off.get("quantity", ""))] if off else [])
    for d in drafts:
        if off and off.get("image"):
            d.setdefault("image", off["image"])
        if barcode:
            d["barcode"] = barcode
    return drafts


def _parse_products(reply: str) -> list[dict]:
    """The vision model answers in JSON, sometimes inside a ``` fence or with a sentence around it."""
    text = reply.strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    if fence:
        text = fence.group(1)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        log.info("vision reply had no JSON: %s", reply[:200])
        return []
    try:
        data = json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        log.info("vision reply was not valid JSON: %s", reply[:200])
        return []
    if isinstance(data, dict) and "products" in data:
        return [p for p in data["products"] if isinstance(p, dict)]
    return [data] if isinstance(data, dict) and data.get("name") else []


async def _extract(user: str, source: str) -> list[dict]:
    try:
        msg = await llm.chat(
            [{"role": "system", "content": _system_prompt()}, {"role": "user", "content": user}],
            temperature=0.1, json_mode=True,
        )
        data = json.loads(msg.get("content") or "{}")
    except (llm.LLMError, json.JSONDecodeError, httpx.HTTPError) as exc:
        log.warning("product extraction failed: %s", exc)
        raise
    return [d for d in (_normalise(p, source) for p in data.get("products") or []) if d]


def _num(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        return max(0.0, round(float(str(value).replace("₹", "").replace(",", "").strip()), 2))
    except ValueError:
        return None


def _normalise(p: dict, source: str) -> dict | None:
    name = re.sub(r"\s+", " ", str(p.get("name") or "")).strip()
    if not name:
        return None
    unit = p.get("unit") if p.get("unit") in UNITS else "piece"
    match = catalog.get(str(p.get("match_sku") or "")) if p.get("match_sku") else None
    draft = {
        "name": name,
        "pack": str(p.get("pack") or "").strip(),
        "category": str(p.get("category") or "Other").strip().title(),
        "unit": unit,
        "price": _num(p.get("price")),
        "stock": _num(p.get("stock")),
        "emoji": str(p.get("emoji") or "📦").strip()[:4],
        "aliases": list(dict.fromkeys(str(a).strip().lower() for a in (p.get("aliases") or []) if str(a).strip()))[:10],
        "source": source,
        "match": None,
    }
    if match:
        draft["match"] = {"sku": match.sku, "name": match.name, "pack": match.pack, "unit": match.unit,
                          "price": match.price, "stock": match.stock}
    return draft


def _fallback_draft(name: str, pack: str = "") -> dict:
    """Without the LLM (no Sarvam key): best-effort single draft the merchant completes by hand."""
    hit = catalog.search(name, limit=1, min_score=0.8)
    match = hit[0][0] if hit else None
    return {
        "name": name[:60].strip().title(), "pack": pack, "category": "Other", "unit": "piece",
        "price": None, "stock": None, "emoji": "📦", "aliases": [], "source": "manual",
        "match": {"sku": match.sku, "name": match.name, "pack": match.pack, "unit": match.unit,
                  "price": match.price, "stock": match.stock} if match else None,
    }


# ---------------------------------------------------------------- voice

async def transcribe(audio: bytes, content_type: str, lang_hint: str | None) -> tuple[str, str | None, str]:
    """Merchant speech -> (transcript, language, English). Uses Sarvam speech-to-text and translate."""
    if not sarvam.enabled():
        raise sarvam.SarvamError("Sarvam is not configured, so voice input is unavailable. Type instead.")
    transcript, lang = await sarvam.transcribe(audio, "speech.wav", content_type or "audio/wav", language_code=lang_hint)
    lang = lang or lang_hint
    if not transcript:
        return "", lang, ""
    english = transcript if (lang or "").startswith("en") else await sarvam.translate(transcript, lang, "en-IN")
    return transcript, lang, english


async def translate_typed(text: str) -> tuple[str, str | None]:
    """Typed input in any language or script -> (English, detected language)."""
    if not sarvam.enabled() or re.fullmatch(r"[\x00-\x7f₹]+", text):
        return text, "en-IN"
    english, lang = await sarvam.translate_detect(text, "en-IN")
    return english, lang


# ---------------------------------------------------------------- barcode

async def lookup_barcode(code: str) -> dict | None:
    """Open Food Facts: free product database with many Indian packaged goods."""
    code = re.sub(r"\D", "", code or "")
    if len(code) < 8:
        return None
    try:
        async with httpx.AsyncClient(timeout=8, headers={"User-Agent": "TarangAI/0.1 (kirana inventory app)"}) as client:
            res = await client.get(OFF_URL.format(code=code), params={"fields": OFF_FIELDS})
        if res.status_code != 200:
            return None
        body = res.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.info("Open Food Facts lookup failed for %s: %s", code, exc)
        return None
    p = body.get("product") or {}
    name = (p.get("product_name_en") or p.get("product_name") or "").strip()
    if body.get("status") != 1 or not name:
        return None
    return {
        "name": name,
        "brand": (p.get("brands") or "").split(",")[0].strip(),
        "quantity": (p.get("quantity") or "").strip(),
        "image": p.get("image_front_url") or p.get("image_url") or "",
        "categories": [c.split(":")[-1] for c in (p.get("categories_tags") or [])][:5],
    }
