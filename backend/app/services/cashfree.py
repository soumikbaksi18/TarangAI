"""Cashfree PG: orders, dynamic UPI QR (terminal or Order Pay), status, sandbox simulation, webhooks.

Flow for a counter sale:
  1. create_order()           POST /orders               -> cf_order_id, payment_session_id
  2. a scannable QR, either
     terminal_qr()            POST /terminal/transactions (payment_method=QR_CODE, needs CASHFREE_TERMINAL_ID)
     or upi_qr()              POST /orders/sessions       (upi channel "qrcode")
  3. get_order()              GET  /orders/{order_id}     -> order_status == "PAID"
     (or the PAYMENT_SUCCESS_WEBHOOK if PUBLIC_BACKEND_URL is set)
Money from either QR settles to the merchant account that owns the API keys.
"""

import base64
import hashlib
import hmac
import logging
from dataclasses import dataclass

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)


class CashfreeError(RuntimeError):
    pass


@dataclass
class QrPayment:
    order_id: str
    cf_order_id: str
    qr: str  # data:image/png;base64,...
    cf_payment_id: str | None
    source: str  # "terminal" | "upi_qr"
    pay_url: str | None = None  # UPI intent (prod) / Cashfree simulator page (sandbox)


# Set after the first terminal failure so later checkouts don't pay for a doomed round-trip.
_terminal_unavailable: str | None = None


def enabled() -> bool:
    return get_settings().cashfree_enabled


def _headers(auth: bool = True) -> dict[str, str]:
    s = get_settings()
    h = {"x-api-version": s.cashfree_api_version, "Content-Type": "application/json"}
    if auth:
        h["x-client-id"] = s.cashfree_app_id
        h["x-client-secret"] = s.cashfree_secret_key
    return h


async def _call(method: str, path: str, *, json: dict | None = None, auth: bool = True, timeout: float = 20) -> dict | list:
    url = f"{get_settings().cashfree_base_url}{path}"
    async with httpx.AsyncClient(timeout=timeout) as client:
        res = await client.request(method, url, headers=_headers(auth), json=json)
    if res.status_code >= 400:
        try:
            msg = res.json().get("message") or res.text
        except ValueError:
            msg = res.text
        raise CashfreeError(f"{method} {path} failed {res.status_code}: {str(msg)[:300]}")
    return res.json()


# ---------------------------------------------------------------- orders

async def create_order(
    order_id: str,
    amount: float,
    note: str,
    phone: str,
    return_url: str | None = None,
    notify_url: str | None = None,
    terminal_id: int | None = None,
) -> dict:
    meta: dict = {}
    if return_url:
        meta["return_url"] = return_url
    if notify_url and notify_url.startswith("https://"):
        meta["notify_url"] = notify_url
    payload: dict = {
        "order_id": order_id,
        "order_amount": round(amount, 2),
        "order_currency": "INR",
        # TODO: customer_id should be unique based on docs, use uuid if we face errors.
        "customer_details": {"customer_id": "counter_customer", "customer_phone": phone},
        "order_note": note[:200],
    }
    if meta:
        payload["order_meta"] = meta
    if terminal_id:
        payload["terminal"] = {"cf_terminal_id": terminal_id, "terminal_type": "SPOS"}
    return await _call("POST", "/orders", json=payload, timeout=30)  # type: ignore[return-value]


async def get_order(order_id: str) -> dict:
    return await _call("GET", f"/orders/{order_id}")  # type: ignore[return-value]


# ---------------------------------------------------------------- terminals (merchant onboarding)

async def create_terminal(terminal: dict) -> dict:
    """Register the shop's counter as a Cashfree terminal. Returns cf_terminal_id, terminal_status, ..."""
    return await _call("POST", "/terminal", json=terminal, timeout=30)  # type: ignore[return-value]


async def get_terminal(phone: str) -> dict:
    """Look up a terminal by the phone number it was registered with."""
    return await _call("GET", f"/terminal/{phone}")  # type: ignore[return-value]


def reset_terminal_state() -> None:
    """Forget an earlier terminal failure (a newly registered terminal deserves a fresh try)."""
    global _terminal_unavailable
    _terminal_unavailable = None


# ---------------------------------------------------------------- QR

async def terminal_qr(cf_order_id: str, terminal_id: int) -> dict:
    """Dynamic QR on a Cashfree terminal. Response: cf_payment_id, qrcode (data URI), payment_url, timeout."""
    return await _call("POST", "/terminal/transactions", json={
        "cf_order_id": cf_order_id,
        "cf_terminal_id": terminal_id,
        "payment_method": "QR_CODE",
        "add_invoice": False,
    }, timeout=30)  # type: ignore[return-value]


async def _order_pay_upi(payment_session_id: str, channel: str) -> dict:
    # Order Pay is authorised by the payment_session_id alone, not the API keys.
    return await _call("POST", "/orders/sessions", auth=False, json={
        "payment_session_id": payment_session_id,
        "payment_method": {"upi": {"channel": channel}},
    })  # type: ignore[return-value]


async def create_qr_payment(
    order_id: str,
    amount: float,
    note: str,
    phone: str,
    return_url: str | None = None,
    notify_url: str | None = None,
) -> QrPayment:
    """Create a Cashfree order and a scannable UPI QR for it (terminal first, Order Pay as fallback)."""
    global _terminal_unavailable
    from app.services import merchant  # local import: merchant imports this module

    terminal_id = merchant.cf_terminal_id()
    use_terminal = bool(terminal_id) and _terminal_unavailable is None

    order = await create_order(order_id, amount, note, phone, return_url, notify_url,
                               terminal_id=terminal_id if use_terminal else None)
    cf_order_id = str(order["cf_order_id"])
    session_id = order["payment_session_id"]

    if use_terminal:
        try:
            txn = await terminal_qr(cf_order_id, terminal_id)  # type: ignore[arg-type]
            if txn.get("qrcode"):
                return QrPayment(order_id=order["order_id"], cf_order_id=cf_order_id, qr=txn["qrcode"],
                                 cf_payment_id=str(txn.get("cf_payment_id") or "") or None,
                                 source="terminal", pay_url=txn.get("payment_url"))
            raise CashfreeError("terminal transaction returned no qrcode")
        except CashfreeError as exc:
            _terminal_unavailable = str(exc)
            log.warning("Cashfree terminal %s QR unavailable, using UPI QR instead: %s", terminal_id, exc)

    qr_res = await _order_pay_upi(session_id, "qrcode")
    qr = (qr_res.get("data") or {}).get("payload", {}).get("qrcode")
    if not qr:
        raise CashfreeError("Cashfree returned no QR code")
    pay_url = None
    try:  # a tappable link for the customer's phone; the QR alone is enough, so this is best-effort
        link_res = await _order_pay_upi(session_id, "link")
        pay_url = ((link_res.get("data") or {}).get("payload") or {}).get("default")
    except CashfreeError as exc:
        log.info("UPI intent link unavailable: %s", exc)
    return QrPayment(order_id=order["order_id"], cf_order_id=cf_order_id, qr=qr,
                     cf_payment_id=str(qr_res.get("cf_payment_id") or "") or None,
                     source="upi_qr", pay_url=pay_url)


def terminal_status() -> dict:
    from app.services import merchant

    return {"terminal_id": merchant.cf_terminal_id(), "terminal_error": _terminal_unavailable}


# ---------------------------------------------------------------- sandbox

async def simulate_success(cf_payment_id: str) -> dict:
    """Sandbox only: mark a payment attempt as SUCCESS, exactly as if the customer had paid."""
    if not get_settings().cashfree_sandbox:
        raise CashfreeError("Payment simulation is only available in the Cashfree sandbox")
    return await _call("POST", "/simulate", json={
        "entity": "PAYMENTS",
        "entity_id": cf_payment_id,
        "entity_simulation": {"payment_status": "SUCCESS"},
    })  # type: ignore[return-value]


# ---------------------------------------------------------------- webhooks

def verify_signature(raw_body: bytes, timestamp: str, signature: str) -> bool:
    secret = get_settings().cashfree_secret_key.encode()
    signed = timestamp.encode() + raw_body
    expected = base64.b64encode(hmac.new(secret, signed, hashlib.sha256).digest()).decode()
    return hmac.compare_digest(expected, signature or "")
