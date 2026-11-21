import pytest
from fastapi.testclient import TestClient

from app.core import db
from app.core.config import get_settings
from app.data import inventory
from app.data.inventory import INVENTORY
from app.main import app
from app.services import catalog, merchant

client = TestClient(app)

TERMINAL = {
    "terminal_id": "test123",
    "terminal_name": "Test Store",
    "terminal_email": "store@gmail.com",
    "terminal_meta": {"terminal_operator": "Harsh Agarwal"},
    "terminal_type": "STOREFRONT",
    "terminal_phone_no": "9876543210",
    "terminal_note": "POS Vertical",
    "terminal_address": "Bangalore",
}


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    s = get_settings()
    for key in ("sarvam_api_key", "deepseek_api_key", "cashfree_app_id", "cashfree_secret_key"):
        monkeypatch.setattr(s, key, "")
    before = {sku: (item.stock, item.price) for sku, item in INVENTORY.items()}
    merchant.reset()
    yield
    merchant.reset()
    for sku in [s for s in INVENTORY if s not in before]:
        client.delete(f"/merchant/inventory/{sku}")
    for sku, (stock, price) in before.items():
        if sku in INVENTORY:
            INVENTORY[sku].stock, INVENTORY[sku].price = stock, price


def test_onboard_saves_profile_and_names_the_shop():
    res = client.post("/merchant/onboard", json={**TERMINAL, "merchant_lang": "hi-IN"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["onboarded"] is True
    assert body["profile"]["terminal"] == TERMINAL
    assert body["profile"]["shop_city"] == "Bangalore"
    assert body["profile"]["cashfree"]["status"] == "demo"  # no Cashfree keys in tests

    status = client.get("/status").json()
    assert status["shop"]["name"] == "Test Store"
    assert status["shop"]["merchant_lang"] == "hi-IN"
    # a new sale uses the merchant's language
    assert client.post("/sessions", json={"greet": False}).json()["merchant_lang"] == "hi-IN"


@pytest.mark.parametrize(
    "patch, error",
    [
        ({"terminal_email": "nope"}, "email"),
        ({"terminal_phone_no": "12345"}, "mobile"),
        ({"terminal_type": "KIOSK"}, "STOREFRONT"),
        ({"terminal_id": "a b"}, "Terminal ID"),
        ({"terminal_meta": {"terminal_operator": ""}}, "operator"),
    ],
)
def test_onboard_validates(patch, error):
    res = client.post("/merchant/onboard", json={**TERMINAL, **patch})
    assert res.status_code == 422
    assert error in res.json()["detail"]
    assert not merchant.onboarded()


def test_phone_is_normalised():
    res = client.post("/merchant/onboard", json={**TERMINAL, "terminal_phone_no": "+91 98765-43210"})
    assert res.json()["profile"]["terminal"]["terminal_phone_no"] == "9876543210"


def test_registered_terminal_is_used_for_payments(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "cashfree_app_id", "id")
    monkeypatch.setattr(s, "cashfree_secret_key", "secret")
    calls = []

    async def fake_create(terminal):
        calls.append(terminal)
        return {"cf_terminal_id": 99123, "terminal_status": "ACTIVE", "terminal_id": terminal["terminal_id"]}

    monkeypatch.setattr("app.services.cashfree.create_terminal", fake_create)
    body = client.post("/merchant/onboard", json=TERMINAL).json()
    assert calls == [TERMINAL]
    assert body["profile"]["cashfree"]["cf_terminal_id"] == 99123
    assert merchant.cf_terminal_id() == 99123
    # editing the profile with the same terminal does not register it again
    client.post("/merchant/onboard", json={**TERMINAL, "terminal_address": "Indiranagar, Bengaluru"})
    assert len(calls) == 1
    assert merchant.shop_city() == "Bengaluru"


def test_failed_registration_keeps_profile_and_can_retry(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "cashfree_app_id", "id")
    monkeypatch.setattr(s, "cashfree_secret_key", "secret")
    from app.services import cashfree

    async def boom(_):
        raise cashfree.CashfreeError("POST /terminal failed 400: terminal_email : invalid email provided")

    async def not_found(_):
        raise cashfree.CashfreeError("GET /terminal failed 404: not found")

    monkeypatch.setattr(cashfree, "create_terminal", boom)
    monkeypatch.setattr(cashfree, "get_terminal", not_found)
    body = client.post("/merchant/onboard", json=TERMINAL).json()
    assert body["onboarded"] is True
    assert body["profile"]["cashfree"]["status"] == "failed"
    assert "invalid email" in body["profile"]["cashfree"]["error"]

    async def ok(terminal):
        return {"cf_terminal_id": 5, "terminal_status": "ACTIVE"}

    monkeypatch.setattr(cashfree, "create_terminal", ok)
    body = client.post("/merchant/terminal/register").json()
    assert body["profile"]["cashfree"]["cf_terminal_id"] == 5


def test_added_product_is_saved_and_sold_at_the_counter():
    res = client.post("/merchant/inventory", json={
        "name": "Tarang Test Crackers", "category": "Snacks", "unit": "packet", "price": 30, "stock": 24,
        "pack": "150 g", "aliases": ["zestocrack"],
    })
    assert res.status_code == 200, res.text
    item = res.json()["item"]
    assert res.json()["action"] == "created"
    assert item["sku"].startswith("SNK")
    assert item["stock"] == 24

    # persisted
    assert any(r["sku"] == item["sku"] for r in db.load_items())
    # visible to the counter catalogue and the agent's search
    assert any(i["sku"] == item["sku"] for i in client.get("/inventory").json()["items"])
    assert catalog.search("zestocrack")[0][0].sku == item["sku"]
    assert item["sku"] in catalog.catalogue_for_prompt()

    # a customer buys two, and the stock drop survives a reload from disk
    sid = client.post("/sessions", json={"greet": False}).json()["id"]
    client.post(f"/sessions/{sid}/text", json={"text": "2 zestocrack"})
    client.post(f"/sessions/{sid}/checkout")
    client.post(f"/sessions/{sid}/payment/simulate")
    inventory.load()
    assert INVENTORY[item["sku"]].stock == 22


def test_restock_edit_and_delete():
    sku = "VEG001"
    start = INVENTORY[sku].stock
    res = client.post("/merchant/inventory", json={"name": "Tomato", "unit": "kg", "price": 45, "stock": 10, "restock_sku": sku})
    assert res.json()["action"] == "restocked"
    assert res.json()["item"]["stock"] == start + 10
    assert res.json()["item"]["price"] == 45

    assert client.post(f"/merchant/inventory/{sku}/stock", json={"delta": -3}).json()["item"]["stock"] == start + 7
    assert client.patch(f"/merchant/inventory/{sku}", json={"price": 42}).json()["item"]["price"] == 42

    new = client.post("/merchant/inventory", json={"name": "Paper Plates", "unit": "packet", "price": 60, "category": "party"}).json()["item"]
    assert new["category"] == "Party" and new["sku"].startswith("PAR")
    assert "Party" in client.get("/merchant/inventory").json()["categories"]
    assert client.delete(f"/merchant/inventory/{new['sku']}").status_code == 200
    assert new["sku"] not in INVENTORY
    assert client.delete(f"/merchant/inventory/{new['sku']}").status_code == 404


def test_product_validation():
    assert client.post("/merchant/inventory", json={"name": " ", "unit": "kg", "price": 1}).status_code == 422
    assert client.post("/merchant/inventory", json={"name": "X", "unit": "crate", "price": 1}).status_code == 422


def test_typed_product_without_ai_gives_an_editable_draft():
    res = client.post("/merchant/inventory/voice", data={"text": "tomato"})
    assert res.status_code == 200
    draft = res.json()["drafts"][0]
    assert draft["name"] == "Tomato"
    assert draft["match"]["sku"] == "VEG001"


def test_photo_upload_is_served():
    png = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
           b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")
    res = client.post("/merchant/uploads", files={"image": ("p.png", png, "image/png")})
    assert res.status_code == 200
    url = res.json()["image"]
    assert client.get(url).content == png
    assert client.post("/merchant/uploads", files={"image": ("p.txt", b"hi", "text/plain")}).status_code == 415
