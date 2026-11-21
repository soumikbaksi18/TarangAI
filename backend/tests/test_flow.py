import json

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.data.inventory import INVENTORY
from app.main import app
from app.services import catalog


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    """Run without any external service: rule-based agent, no TTS, mock payments."""
    s = get_settings()
    for key in ("sarvam_api_key", "deepseek_api_key", "cashfree_app_id", "cashfree_secret_key"):
        monkeypatch.setattr(s, key, "")
    stock = {sku: item.stock for sku, item in INVENTORY.items()}
    yield
    for sku, value in stock.items():
        INVENTORY[sku].stock = value


@pytest.mark.parametrize(
    "query, sku",
    [
        ("thakkali", "VEG001"),
        ("tamatar", "VEG001"),
        ("ಈರುಳ್ಳಿ", "VEG002"),
        ("aloo", "VEG003"),
        ("toor dal", "STP004"),
        ("coke", "BEV001"),
        ("பால்", "DRY001"),
        ("maggi", "SNK007"),
    ],
)
def test_search_finds_items_by_any_name(query, sku):
    hits = catalog.search(query)
    assert hits and hits[0][0].sku == sku


def test_unknown_item_has_no_strong_match():
    assert not catalog.search("iphone", min_score=0.72)


def test_qty_labels():
    assert catalog.qty_label(0.5, "kg", "en-IN") == "500 g"
    assert catalog.qty_label(2, "kg", "kn-IN") == "2 ಕೆಜಿ"


def _turn(client, sid, text):
    res = client.post(f"/sessions/{sid}/text", json={"text": text})
    assert res.status_code == 200
    events = [json.loads(line) for line in res.text.splitlines() if line.strip()]
    assert events[-1]["type"] == "done", events
    return events


def test_full_sale():
    client = TestClient(app)
    session = client.post("/sessions", json={"customer_lang": "ta-IN", "merchant_lang": "kn-IN"}).json()
    sid = session["id"]
    assert session["messages"][0]["role"] == "agent"  # greeting

    events = _turn(client, sid, "2 kg tomato and 1 milk")
    state = events[-1]["session"]
    skus = {i["sku"]: i for i in state["items"]}
    assert skus["VEG001"]["quantity"] == 2
    assert skus["DRY001"]["quantity"] == 1
    assert skus["VEG001"]["name_customer"] == "தக்காளி"
    assert skus["VEG001"]["name_merchant"] == "ಟೊಮ್ಯಾಟೊ"
    assert state["total"] == 110

    state = _turn(client, sid, "one mango")[-1]["session"]
    assert any(u["sku"] == "FRT004" and u["reason"] == "out_of_stock" for u in state["unavailable"])

    # The shopkeeper can still drop an item before the customer finishes
    state = client.patch(f"/sessions/{sid}/items/DRY001", json={"status": "out_of_stock"}).json()
    assert state["total"] == 80

    # "That's all" sends the list to the shopkeeper and raises the payment QR in one go
    state = _turn(client, sid, "that's all")[-1]["session"]
    assert state["stage"] == "payment" and state["payment"]["mock"] and state["payment"]["amount"] == 80
    merchant_msgs = [m for m in client.get(f"/sessions/{sid}").json()["messages"] if m["to"] == "merchant"]
    assert any("ಟೊಮ್ಯಾಟೊ" in m["translations"]["kn-IN"] for m in merchant_msgs)

    # Asking again doesn't create a second payment
    order_id = state["payment"]["order_id"]
    state = _turn(client, sid, "send me the payment link")[-1]["session"]
    assert state["stage"] == "payment" and state["payment"]["order_id"] == order_id

    state = client.post(f"/sessions/{sid}/payment/simulate").json()
    assert state["stage"] == "paid"
    assert INVENTORY["VEG001"].stock == 16


def test_asking_for_qr_after_handoff_creates_payment():
    client = TestClient(app)
    sid = client.post("/sessions", json={"customer_lang": "en-IN", "merchant_lang": "en-IN"}).json()["id"]
    _turn(client, sid, "2 kg tomato")
    state = client.post(f"/sessions/{sid}/send-to-merchant").json()
    assert state["stage"] == "merchant"

    state = _turn(client, sid, "can you give me the QR code to pay")[-1]["session"]
    assert state["stage"] == "payment" and state["payment"]["amount"] == 80


def test_merchant_say_relays_to_customer():
    client = TestClient(app)
    sid = client.post("/sessions", json={"greet": False}).json()["id"]
    res = client.post(f"/sessions/{sid}/merchant/say", data={"text": "Fresh tomatoes today"}).json()
    assert res["message"]["role"] == "merchant" and res["message"]["to"] == "customer"


def test_inventory_endpoint():
    data = TestClient(app).get("/inventory", params={"lang": "hi-IN"}).json()
    tomato = next(i for i in data["items"] if i["sku"] == "VEG001")
    assert tomato["local_name"] == "टमाटर"
