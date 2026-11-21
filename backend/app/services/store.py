"""In-memory sessions: one session = one sale at the counter."""

import asyncio
import time
import uuid
from dataclasses import dataclass, field
from typing import Literal

from app.core.languages import LANGUAGES
from app.services import catalog, merchant

Stage = Literal["shopping", "merchant", "payment", "paid", "cancelled"]
LineStatus = Literal["pending", "packed", "out_of_stock"]


@dataclass
class CartLine:
    sku: str
    quantity: float
    status: LineStatus = "pending"


@dataclass
class Message:
    id: int
    role: str  # customer | agent | merchant
    to: str  # customer | merchant | both
    lang: str
    text: str
    text_en: str = ""
    translations: dict[str, str] = field(default_factory=dict)
    audio: dict[str, bytes] = field(default_factory=dict)
    # speech being synthesised right now, per language (see services/speech.py); not serialised
    speech: dict = field(default_factory=dict, repr=False)
    kind: str = "speech"  # speech | notice
    ts: float = field(default_factory=time.time)

    def text_in(self, lang: str | None) -> str:
        if lang and lang == self.lang:
            return self.text
        if lang and lang in self.translations:
            return self.translations[lang]
        return self.text

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "role": self.role,
            "to": self.to,
            "lang": self.lang,
            "text": self.text,
            "text_en": self.text_en,
            "translations": self.translations,
            "audio_langs": sorted(set(self.audio) | set(self.speech)),
            "kind": self.kind,
            "ts": self.ts,
        }


@dataclass
class Payment:
    order_id: str  # our Cashfree order_id (also used for demo-mode payments)
    amount: float
    url: str  # tappable pay link: UPI intent / Cashfree sandbox simulator / demo pay page
    status: str = "ACTIVE"  # Cashfree order_status: ACTIVE | PAID | EXPIRED | TERMINATED ...
    qr: str | None = None  # data:image/png;base64 QR from Cashfree
    mock: bool = False
    cf_order_id: str | None = None
    cf_payment_id: str | None = None  # the QR's payment attempt
    source: str = "demo"  # terminal | upi_qr | demo
    sandbox: bool = False
    created_at: float = field(default_factory=time.time)
    last_checked: float = 0.0
    error: str | None = None

    def to_dict(self) -> dict:
        return {
            "order_id": self.order_id,
            "cf_order_id": self.cf_order_id,
            "source": self.source,
            "sandbox": self.sandbox,
            "amount": self.amount,
            "url": self.url,
            "status": self.status,
            "qr": self.qr,
            "mock": self.mock,
            "created_at": self.created_at,
            "error": self.error,
        }


@dataclass
class Session:
    id: str
    customer_lang: str | None
    merchant_lang: str
    lang_locked: bool = False
    stage: Stage = "shopping"
    cart: dict[str, CartLine] = field(default_factory=dict)
    unavailable: list[dict] = field(default_factory=list)
    history: list[dict] = field(default_factory=list)  # LLM conversation
    messages: list[Message] = field(default_factory=list)
    payment: Payment | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    _seq: int = 0

    # ------------------------------------------------------------ basket
    @property
    def lang(self) -> str:
        return self.customer_lang or "en-IN"

    def billable_lines(self) -> list[CartLine]:
        return [line for line in self.cart.values() if line.status != "out_of_stock"]

    @property
    def total(self) -> float:
        total = 0.0
        for line in self.billable_lines():
            item = catalog.get(line.sku)
            if item:
                total += item.price * line.quantity
        return round(total, 2)

    def basket_summary_en(self) -> str:
        if not self.cart:
            return "empty"
        parts = []
        for line in self.cart.values():
            item = catalog.get(line.sku)
            if not item:
                continue
            flag = " (shopkeeper says OUT OF STOCK, removed from bill)" if line.status == "out_of_stock" else ""
            parts.append(
                f"{item.sku} {item.name} x {catalog.fmt_number(line.quantity)} {item.unit}"
                f" = ₹{catalog.fmt_number(round(item.price * line.quantity, 2))}{flag}"
            )
        return "; ".join(parts) + f". Total ₹{catalog.fmt_number(self.total)}"

    # ------------------------------------------------------------ messages
    def add_message(self, **kwargs) -> Message:
        self._seq += 1
        msg = Message(id=self._seq, **kwargs)
        self.messages.append(msg)
        self.touch()
        return msg

    def find_message(self, mid: int) -> Message | None:
        return next((m for m in self.messages if m.id == mid), None)

    def touch(self) -> None:
        self.updated_at = time.time()

    # ------------------------------------------------------------ views
    def line_dict(self, line: CartLine) -> dict | None:
        item = catalog.get(line.sku)
        if not item:
            return None
        return {
            "sku": item.sku,
            "name": item.name,
            "name_customer": catalog.item_name(item, self.lang),
            "name_merchant": catalog.item_name(item, self.merchant_lang),
            "emoji": item.emoji,
            "image": item.image,
            "category": item.category,
            "unit": item.unit,
            "pack": item.pack,
            "price": item.price,
            "quantity": line.quantity,
            "qty_customer": catalog.qty_label(line.quantity, item.unit, self.lang),
            "qty_merchant": catalog.qty_label(line.quantity, item.unit, self.merchant_lang),
            "qty_en": catalog.qty_label(line.quantity, item.unit, "en-IN"),
            "line_total": round(item.price * line.quantity, 2),
            "status": line.status,
        }

    def to_dict(self, after: int = 0) -> dict:
        lines = [d for d in (self.line_dict(line) for line in self.cart.values()) if d]
        return {
            "id": self.id,
            "stage": self.stage,
            "customer_lang": self.customer_lang,
            "merchant_lang": self.merchant_lang,
            "lang_locked": self.lang_locked,
            "items": lines,
            "item_count": len([d for d in lines if d["status"] != "out_of_stock"]),
            "unavailable": self.unavailable,
            "total": self.total,
            "payment": self.payment.to_dict() if self.payment else None,
            "messages": [m.to_dict() for m in self.messages if m.id > after],
            "last_message_id": self._seq,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    def summary(self) -> dict:
        return {
            "id": self.id,
            "stage": self.stage,
            "customer_lang": self.customer_lang,
            "merchant_lang": self.merchant_lang,
            "item_count": len(self.billable_lines()),
            "total": self.total,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


_SESSIONS: dict[str, Session] = {}


def create(customer_lang: str | None, merchant_lang: str | None) -> Session:
    mlang = merchant_lang if merchant_lang in LANGUAGES else merchant.merchant_lang()
    clang = customer_lang if customer_lang in LANGUAGES else None
    session = Session(id=uuid.uuid4().hex[:12], customer_lang=clang, merchant_lang=mlang, lang_locked=bool(clang))
    _SESSIONS[session.id] = session
    return session


def get(session_id: str) -> Session | None:
    return _SESSIONS.get(session_id)


def all_sessions() -> list[Session]:
    return sorted(_SESSIONS.values(), key=lambda s: s.updated_at, reverse=True)


def find_by_order(order_id: str) -> Session | None:
    return next((s for s in _SESSIONS.values() if s.payment and s.payment.order_id == order_id), None)


# Keep references to fire-and-forget tasks so they are not garbage-collected
_background: set[asyncio.Task] = set()


def spawn(coro) -> None:
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)
