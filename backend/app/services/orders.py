"""Order lifecycle: basket edits, shopkeeper hand-off, checkout, payment confirmation."""

import asyncio
import logging
import time

from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.services import cashfree, catalog, sarvam, shelf, speech
from app.services.store import CartLine, Message, Payment, Session

log = logging.getLogger(__name__)

LOCKED_STAGES = ("payment", "paid", "cancelled")


# ---------------------------------------------------------------- basket ops

def _round_qty(qty: float, unit: str) -> float:
    if catalog.is_fractional(unit):
        return max(round(qty * 20) / 20, 0.05)  # 50 g / 50 ml steps
    return float(max(round(qty), 1))


def add_item(session: Session, sku: str, quantity: float) -> dict:
    if session.stage in LOCKED_STAGES:
        return {"ok": False, "error": "The bill is already created; the basket can't change now."}
    item = catalog.get(sku)
    if not item:
        return {"ok": False, "error": f"Unknown SKU {sku}. Use search_inventory."}
    if not item.in_stock:
        return {"ok": False, "error": f"{item.name} is OUT OF STOCK."}
    if quantity <= 0:
        return {"ok": False, "error": "Quantity must be positive."}
    line = session.cart.get(item.sku)
    current = line.quantity if line and line.status != "out_of_stock" else 0.0
    wanted = _round_qty(current + quantity, item.unit)
    note = ""
    if wanted > item.stock:
        wanted = item.stock
        note = f"Only {catalog.fmt_number(item.stock)} {item.unit} in stock, so quantity capped."
    session.cart[item.sku] = CartLine(sku=item.sku, quantity=wanted)
    session.unavailable = [u for u in session.unavailable if u.get("sku") != item.sku]
    session.touch()
    return {"ok": True, "item": item.name, "quantity": wanted, "unit": item.unit,
            "line_total": round(item.price * wanted, 2), "basket_total": session.total, "note": note}


def set_quantity(session: Session, sku: str, quantity: float) -> dict:
    if session.stage in LOCKED_STAGES:
        return {"ok": False, "error": "The bill is already created; the basket can't change now."}
    item = catalog.get(sku)
    if not item:
        return {"ok": False, "error": f"Unknown SKU {sku}."}
    if quantity <= 0:
        return remove_item(session, sku)
    session.cart.pop(item.sku, None)
    return add_item(session, item.sku, quantity)


def remove_item(session: Session, sku: str) -> dict:
    if session.stage in LOCKED_STAGES:
        return {"ok": False, "error": "The bill is already created; the basket can't change now."}
    item = catalog.get(sku)
    if not item or item.sku not in session.cart:
        return {"ok": False, "error": f"{sku} is not in the basket."}
    session.cart.pop(item.sku)
    session.touch()
    return {"ok": True, "removed": item.name, "basket_total": session.total}


def mark_unavailable(session: Session, name_en: str, name_said: str = "", sku: str = "", reason: str = "not_sold") -> dict:
    item = catalog.get(sku) if sku else None
    entry = {
        "query": name_en,
        "said": name_said or name_en,
        "sku": item.sku if item else None,
        "emoji": item.emoji if item else "❔",
        "name_customer": catalog.item_name(item, session.lang) if item else (name_said or name_en),
        "reason": "out_of_stock" if (item and not item.in_stock) or reason == "out_of_stock" else "not_sold",
    }
    key = (entry["sku"] or entry["query"].lower())
    session.unavailable = [u for u in session.unavailable if (u.get("sku") or u["query"].lower()) != key]
    session.unavailable.append(entry)
    session.touch()
    return {"ok": True, "noted": entry["query"], "reason": entry["reason"]}


# ---------------------------------------------------------------- speaking

async def _render(text_en: str, lang: str, suffix: str = "") -> str:
    """Translate English into `lang` (+ an already-localised suffix). Speech starts in announce()."""
    try:
        text = await sarvam.translate(text_en, "en-IN", lang) if lang != "en-IN" else text_en
    except Exception as exc:
        log.warning("translate failed (%s): %s", lang, exc)
        text = text_en
    if suffix:
        text = f"{text} {suffix}".strip()
    return text


async def announce(
    session: Session,
    text_en: str,
    to: str,
    suffix: dict[str, str] | None = None,
    kind: str = "notice",
) -> Message:
    """Say something (written in English) to the customer, the shopkeeper, or both — each in their language."""
    suffix = suffix or {}
    targets: list[tuple[str, str]] = []
    if to in ("customer", "both"):
        targets.append(("customer", session.lang))
    if to in ("merchant", "both"):
        targets.append(("merchant", session.merchant_lang))
    results = await asyncio.gather(*(_render(text_en, lang, suffix.get(who, "")) for who, lang in targets))
    translations = {lang: text for (_, lang), text in zip(targets, results)}
    primary_lang = targets[0][1]
    msg = session.add_message(
        role="agent", to=to, lang=primary_lang, text=translations[primary_lang], text_en=text_en,
        translations=translations, kind=kind,
    )
    for lang, text in translations.items():
        speech.start(msg, lang, text)  # streams to whoever plays it first
    return msg


def _order_list_in(session: Session, lang: str) -> str:
    parts = []
    for line in session.billable_lines():
        item = catalog.get(line.sku)
        if item:
            parts.append(f"{catalog.item_name(item, lang)} {catalog.qty_label(line.quantity, item.unit, lang)}")
    return ", ".join(parts)


async def translate_for_merchant(session: Session, msg: Message) -> None:
    lang = session.merchant_lang
    if lang == msg.lang or lang in msg.translations:
        return
    try:
        msg.translations[lang] = await sarvam.translate(msg.text_en or msg.text, "en-IN" if msg.text_en else msg.lang, lang)
    except Exception as exc:
        log.info("merchant translation failed: %s", exc)


# ---------------------------------------------------------------- hand-off

async def send_to_merchant(session: Session, notify_customer: bool = True) -> dict:
    if not session.billable_lines():
        return {"ok": False, "error": "The basket is empty."}
    if session.stage in LOCKED_STAGES:
        return {"ok": False, "error": f"Order is already in stage {session.stage}."}
    session.stage = "merchant"
    session.touch()
    count = len(session.billable_lines())
    total = catalog.fmt_number(session.total)
    await catalog.ensure_language(session.merchant_lang)
    await announce(
        session,
        f"New order: {count} items, total ₹{total}. Please pack:",
        to="merchant",
        suffix={"merchant": _order_list_in(session, session.merchant_lang)},
    )
    if notify_customer:
        await announce(
            session,
            f"I have sent your list to the shopkeeper. Your total is ₹{total}. They are packing it now.",
            to="customer",
        )
    return {"ok": True, "stage": session.stage, "total": session.total}


async def merchant_update_item(session: Session, sku: str, status: str | None, quantity: float | None) -> dict:
    item = catalog.get(sku)
    line = session.cart.get(item.sku) if item else None
    if not item or not line:
        return {"ok": False, "error": "Item not in this order."}
    if session.stage in ("payment", "paid"):
        return {"ok": False, "error": "Payment already requested."}
    if quantity is not None and quantity > 0:
        line.quantity = _round_qty(quantity, item.unit)
    if status in ("pending", "packed", "out_of_stock"):
        previous = line.status
        line.status = status  # type: ignore[assignment]
        if status == "out_of_stock" and previous != "out_of_stock":
            item.stock = 0
            shelf.persist_stock(item)
            await announce(
                session,
                f"Sorry, the shopkeeper says {item.name} is out of stock, so I removed it. "
                f"Your new total is ₹{catalog.fmt_number(session.total)}.",
                to="customer",
            )
            session.history.append({"role": "user", "content": f"[System: shopkeeper marked {item.name} OUT OF STOCK and it was removed from the bill.]"})
    session.touch()
    return {"ok": True}


async def merchant_say(session: Session, text: str, lang: str, text_en: str | None = None) -> Message:
    """Relay the shopkeeper's words to the customer in the customer's language."""
    async def english() -> str:
        if text_en is not None:
            return text_en
        try:
            return await sarvam.translate(text, lang, "en-IN") if lang != "en-IN" else text
        except Exception:
            return text

    async def for_customer() -> str | None:
        try:
            return await sarvam.translate(text, lang, session.lang) if session.lang != lang else text
        except Exception:
            return None

    # both translations at once (they used to run one after the other)
    text_en, to_customer = await asyncio.gather(english(), for_customer())
    to_customer = to_customer or text_en
    session.history.append({"role": "user", "content": f"[The shopkeeper told the customer: \"{text_en}\"]"})
    msg = session.add_message(
        role="merchant", to="customer", lang=lang, text=text, text_en=text_en,
        translations={session.lang: to_customer},
    )
    speech.start(msg, session.lang, to_customer)
    return msg


# ---------------------------------------------------------------- payment

async def checkout(session: Session, announce_customer: bool = True) -> dict:
    """Create the Cashfree UPI QR for the bill. announce_customer=False when the agent's own reply already told them."""
    s = get_settings()
    if session.stage in ("payment", "paid") and session.payment:
        return {"ok": True, "payment": session.payment.to_dict()}
    if not session.billable_lines() or session.total <= 0:
        return {"ok": False, "error": "Nothing to bill."}
    amount = session.total
    order_id = f"tp_{session.id}_{int(time.time())}"
    pay_page = f"{s.frontend_url.rstrip('/')}/pay/{session.id}"
    if cashfree.enabled():
        note = "TarangAI: " + ", ".join(
            f"{catalog.get(line.sku).name} x{catalog.fmt_number(line.quantity)}" for line in session.billable_lines()
        )
        notify = f"{s.public_backend_url.rstrip('/')}/payments/webhook" if s.public_backend_url else None
        try:
            qr = await cashfree.create_qr_payment(
                order_id=order_id, amount=amount, note=note, phone=s.cashfree_default_phone,
                return_url=pay_page, notify_url=notify,
            )
        except cashfree.CashfreeError as exc:
            log.error("cashfree QR creation failed: %s", exc)
            return {"ok": False, "error": str(exc)}
        log.info("cashfree %s QR for order %s (cf %s), ₹%s", qr.source, qr.order_id, qr.cf_order_id, amount)
        session.payment = Payment(
            order_id=qr.order_id, amount=amount, url=qr.pay_url or pay_page, qr=qr.qr,
            cf_order_id=qr.cf_order_id, cf_payment_id=qr.cf_payment_id, source=qr.source,
            sandbox=s.cashfree_sandbox,
        )
    else:
        session.payment = Payment(order_id=order_id, amount=amount, url=pay_page, mock=True)
    session.stage = "payment"
    session.touch()
    total = catalog.fmt_number(amount)
    notices = [announce(session, f"Payment request of ₹{total} sent to the customer.", to="merchant")]
    if announce_customer:
        notices.append(announce(session, f"Your total is ₹{total}. Please scan the QR code on the screen to pay.",
                                to="customer"))
    await asyncio.gather(*notices)
    return {"ok": True, "payment": session.payment.to_dict()}


async def mark_paid(session: Session) -> None:
    if session.stage == "paid":
        return
    session.stage = "paid"
    if session.payment:
        session.payment.status = "PAID"
    for line in session.billable_lines():
        item = catalog.get(line.sku)
        if item:
            item.stock = max(0.0, item.stock - line.quantity)
            shelf.persist_stock(item)
    session.touch()
    total = catalog.fmt_number(session.payment.amount if session.payment else session.total)
    await announce(session, f"Payment of ₹{total} received. Thank you!", to="both")


async def refresh_payment(session: Session, min_interval: float = 3.0) -> None:
    """Poll Cashfree for the order's status (the webhook does the same job when it can reach us)."""
    p = session.payment
    if session.stage != "payment" or not p or p.mock:
        return
    if time.time() - p.last_checked < min_interval:
        return
    p.last_checked = time.time()
    try:
        order = await cashfree.get_order(p.order_id)
    except cashfree.CashfreeError as exc:
        p.error = str(exc)
        return
    p.error = None
    p.status = order.get("order_status", p.status)
    if p.status == "PAID":
        async with session.lock:
            await mark_paid(session)


def merchant_lang_name(session: Session) -> str:
    return LANGUAGES[session.merchant_lang].name
