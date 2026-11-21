"""Cashfree QR flow with the HTTP layer faked: terminal QR, fallback to UPI QR, status poll, webhook."""

import base64
import hashlib
import hmac
import json
import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.data.inventory import INVENTORY
from app.main import app
from app.services import cashfree, store

QR = "data:image/png;base64,AAAA"


class FakeCashfree:
    def __init__(self, terminal_ok: bool):
        self.terminal_ok = terminal_ok
        self.calls: list[tuple[str, str, dict | None]] = []
        self.order_status = "ACTIVE"
        self.order: dict | None = None

    async def __call__(self, method, path, *, json=None, auth=True, timeout=20):
        self.calls.append((method, path, json))
        if (method, path) == ("POST", "/orders"):
            self.order = json
            return {"order_id": json["order_id"], "cf_order_id": 555, "payment_session_id": "sess_x", "order_status": "ACTIVE"}
        if path == "/terminal/transactions":
            if not self.terminal_ok:
                raise cashfree.CashfreeError("POST /terminal/transactions failed 400: error processing payment")
            return {"cf_payment_id": 901, "qrcode": QR, "payment_url": "https://pay.example/t"}
        if path == "/orders/sessions":
            channel = json["payment_method"]["upi"]["channel"]
            payload = {"qrcode": QR} if channel == "qrcode" else {"default": "upi://pay?pa=x"}
            return {"cf_payment_id": 902 if channel == "qrcode" else 903, "data": {"payload": payload}}
        if method == "GET" and path.startswith("/orders/"):
            return {"order_status": self.order_status}
        if path == "/simulate":
            self.order_status = "PAID"
            return {"entity_simulation": {"payment_status": "SUCCESS"}}
        raise AssertionError(f"unexpected call {method} {path}")


@pytest.fixture
def live(monkeypatch):
    s = get_settings()
    for key in ("sarvam_api_key", "deepseek_api_key", "public_backend_url"):
        monkeypatch.setattr(s, key, "")
    monkeypatch.setattr(s, "cashfree_app_id", "TEST_APP")
    monkeypatch.setattr(s, "cashfree_secret_key", "test_secret")
    monkeypatch.setattr(s, "cashfree_env", "sandbox")
    monkeypatch.setattr(s, "cashfree_terminal_id", "73028")
    monkeypatch.setattr(cashfree, "_terminal_unavailable", None)
    stock = {sku: item.stock for sku, item in INVENTORY.items()}
    yield s
    for sku, value in stock.items():
        INVENTORY[sku].stock = value


def _billed_session(client: TestClient) -> str:
    sid = client.post("/sessions", json={"customer_lang": "en-IN", "greet": False}).json()["id"]
    client.post(f"/sessions/{sid}/text", json={"text": "2 kg rice"})
    assert client.post(f"/sessions/{sid}/send-to-merchant").status_code == 200
    return sid


def test_terminal_qr_used_when_available(live, monkeypatch):
    fake = FakeCashfree(terminal_ok=True)
    monkeypatch.setattr(cashfree, "_call", fake)
    client = TestClient(app)
    sid = _billed_session(client)

    p = client.post(f"/sessions/{sid}/checkout").json()["payment"]
    assert p["source"] == "terminal" and p["qr"] == QR and p["url"] == "https://pay.example/t"
    assert fake.order["terminal"] == {"cf_terminal_id": 73028, "terminal_type": "SPOS"}
    assert fake.order["order_amount"] == p["amount"] > 0
    assert not any(path == "/orders/sessions" for _, path, _ in fake.calls)


def test_falls_back_to_upi_qr_and_stops_retrying_terminal(live, monkeypatch):
    fake = FakeCashfree(terminal_ok=False)
    monkeypatch.setattr(cashfree, "_call", fake)
    client = TestClient(app)

    p = client.post(f"/sessions/{_billed_session(client)}/checkout").json()["payment"]
    assert p["source"] == "upi_qr" and p["qr"] == QR and p["url"] == "upi://pay?pa=x"

    fake.calls.clear()
    p = client.post(f"/sessions/{_billed_session(client)}/checkout").json()["payment"]
    assert p["source"] == "upi_qr"
    assert "terminal" not in fake.order
    assert not any(path == "/terminal/transactions" for _, path, _ in fake.calls)


def test_poll_marks_paid_and_sandbox_simulate(live, monkeypatch):
    fake = FakeCashfree(terminal_ok=False)
    monkeypatch.setattr(cashfree, "_call", fake)
    client = TestClient(app)
    sid = _billed_session(client)
    client.post(f"/sessions/{sid}/checkout")
    assert client.get(f"/sessions/{sid}").json()["stage"] == "payment"

    state = client.post(f"/sessions/{sid}/payment/simulate").json()
    assert state["stage"] == "paid" and state["payment"]["status"] == "PAID"
    sim = next(body for _, path, body in fake.calls if path == "/simulate")
    assert sim["entity_id"] == "902"  # the QR's payment attempt


def test_simulate_refused_in_production(live, monkeypatch):
    monkeypatch.setattr(cashfree, "_call", FakeCashfree(terminal_ok=False))
    client = TestClient(app)
    sid = _billed_session(client)
    client.post(f"/sessions/{sid}/checkout")
    live.cashfree_env = "production"
    store.get(sid).payment.sandbox = False
    assert client.post(f"/sessions/{sid}/payment/simulate").status_code == 400


def test_success_webhook_marks_paid(live, monkeypatch):
    monkeypatch.setattr(cashfree, "_call", FakeCashfree(terminal_ok=False))
    client = TestClient(app)
    sid = _billed_session(client)
    order_id = client.post(f"/sessions/{sid}/checkout").json()["payment"]["order_id"]

    body = json.dumps({
        "type": "PAYMENT_SUCCESS_WEBHOOK",
        "data": {"order": {"order_id": order_id}, "payment": {"cf_payment_id": 902, "payment_status": "SUCCESS"}},
    }).encode()
    ts = str(int(time.time()))
    sig = base64.b64encode(hmac.new(b"test_secret", ts.encode() + body, hashlib.sha256).digest()).decode()

    bad = client.post("/payments/webhook", content=body, headers={"x-webhook-timestamp": ts, "x-webhook-signature": "nope"})
    assert bad.status_code == 401
    ok = client.post("/payments/webhook", content=body, headers={"x-webhook-timestamp": ts, "x-webhook-signature": sig})
    assert ok.status_code == 200
    assert client.get(f"/sessions/{sid}").json()["stage"] == "paid"
