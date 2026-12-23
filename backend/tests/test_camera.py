"""The counter camera, without a camera: drawn pictures and a fake capture."""

import time

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services import camera, product_ai
from app.services.placement import PlacementDetector

RED, BLUE = (40, 40, 200), (200, 90, 30)


def counter(*products, light=0):
    """A grey counter with sensor noise and (x, y, w, h, colour) products on it."""
    img = np.full((360, 640, 3), 150, np.int16)
    for x, y, w, h, colour in products:
        img[y : y + h, x : x + w] = colour
    img += np.random.default_rng().integers(-6, 7, img.shape, dtype=np.int16) + light
    return np.clip(img, 0, 255).astype(np.uint8)


PACK = (200, 120, 120, 90, RED)
OTHER = (420, 140, 100, 100, BLUE)


class Clock:
    """Feeds a detector 7 pictures a second and collects what it reports."""

    def __init__(self, detector):
        self.detector, self.now = detector, 0.0

    def show(self, *products, seconds=2.0, light=0, busy=False):
        boxes = []
        for _ in range(int(seconds / 0.15)):
            self.now += 0.15
            box = self.detector.update(counter(*products, light=light), self.now, busy)
            if box:
                boxes.append(box)
        return boxes


@pytest.fixture
def shop():
    clock = Clock(PlacementDetector())
    assert clock.show() == []  # learns the empty counter
    return clock


def test_a_product_is_reported_once_with_its_box(shop):
    (box,) = shop.show(PACK, seconds=5)
    x, y, w, h = box
    assert x <= 200 and y <= 120 and x + w >= 320 and y + h >= 210  # contains the pack
    assert w < 200 and h < 170  # and not much else


def test_taking_it_away_is_not_a_product(shop):
    assert len(shop.show(PACK)) == 1
    assert shop.show() == []
    assert len(shop.show(PACK)) == 1  # the same pack put down again counts


def test_second_product_is_boxed_on_its_own(shop):
    shop.show(PACK)
    (box,) = shop.show(PACK, OTHER)
    assert box[0] > 320


def test_swapping_products_is_a_new_product(shop):
    shop.show(PACK)
    assert len(shop.show((*PACK[:4], (30, 220, 230)))) == 1


def test_movement_does_not_trigger(shop):
    for x in range(0, 400, 40):
        assert shop.show((x, 100, 150, 200, RED), seconds=0.3) == []


def test_light_changes_do_not_trigger(shop):
    assert shop.show(light=40) == []
    assert shop.show(light=-30) == []


def test_product_put_down_during_a_scan_is_reported_after_it(shop):
    assert shop.show(PACK, busy=True) == []
    assert len(shop.show(PACK)) == 1


def test_reads_a_barcode():
    digits = "8901030865275"
    left = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
    parity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]
    flip = str.maketrans("01", "10")
    digits = digits[:12] + str(-sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(digits[:12])) % 10)
    bits = "101"
    for d, p in zip(digits[1:7], parity[int(digits[0])]):
        bits += left[int(d)] if p == "L" else left[int(d)].translate(flip)[::-1]
    bits += "01010" + "".join(left[int(d)].translate(flip) for d in digits[7:]) + "101"
    row = np.repeat(np.array([0 if b == "1" else 255 for b in bits], np.uint8), 4)
    img = cv2.copyMakeBorder(np.tile(row, (160, 1)), 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=255)
    assert camera.read_barcode(cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)) == digits  # hard edges, read after smoothing
    assert camera.read_barcode(counter(PACK)) is None


# ---------------------------------------------------------------- the camera and its API

class FakeCapture:
    """Shows `scene["products"]`; drops when told to."""

    def __init__(self, scene):
        self.scene = scene
        scene["opened"] += 1
        self.ok = scene["reachable"]

    def isOpened(self):
        return self.ok

    def read(self):
        time.sleep(0.01)
        if self.scene.pop("drop", False):
            return False, None
        return True, counter(*self.scene["products"])

    def release(self):
        self.scene["released"] += 1


@pytest.fixture
def scene(monkeypatch):
    scene = {"products": [], "opened": 0, "released": 0, "reachable": True, "photos": []}

    async def scan(data, mime, barcode):
        scene["photos"].append(cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR))
        if scene.get("fail"):
            raise RuntimeError("vision is down")
        return {"drafts": [{"name": "Red Pack"}], "barcode_product": None, "image": "/uploads/x.jpg"}

    monkeypatch.setattr(get_settings(), "counter_camera_url", "rtsp://admin:hunter2@cam/1")
    monkeypatch.setattr(camera, "CHECK_SECONDS", 0.02)
    cam = camera.CounterCamera(
        "rtsp://admin:hunter2@cam/1", scan, PlacementDetector(settle_seconds=0.15),
        opener=lambda _: FakeCapture(scene), idle_seconds=0.6, first_retry=0.05,
    )
    monkeypatch.setattr(camera, "_camera", cam)
    yield scene
    cam.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def poll(client, until, after=0, timeout=5):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        body = client.get("/merchant/camera", params={"after": after}).json()
        if until(body):
            return body
        time.sleep(0.03)
    raise AssertionError(f"timed out, last status: {body}")


def ready(s):
    return s["state"] == "live" and s["stage"] == "waiting"


def test_off_without_a_url(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "counter_camera_url", "")
    assert client.get("/merchant/profile").json()["integrations"]["camera"] is False
    assert client.get("/merchant/camera").status_code == 404


def test_product_on_the_counter_becomes_a_draft(client, scene):
    poll(client, ready)
    scene["products"] = [PACK]
    body = poll(client, lambda s: s["scans"])
    (scan,) = body["scans"]
    assert scan["drafts"] == [{"name": "Red Pack"}] and scan["error"] is None
    assert scene["photos"][0].shape[1] < 220  # the pack was cut out of the 640 px picture
    assert client.get("/merchant/camera", params={"after": body["last_id"]}).json()["scans"] == []
    assert client.get("/merchant/camera").json()["scans"] == []  # a newly opened screen starts fresh


def test_preview_and_scan_now(client, scene):
    poll(client, ready)
    frame = client.get("/merchant/camera/frame")
    assert frame.headers["content-type"] == "image/jpeg" and frame.content[:2] == b"\xff\xd8"
    assert client.post("/merchant/camera/scan").status_code == 200
    assert poll(client, lambda s: s["scans"])["scans"][0]["drafts"]


def test_failed_scan_is_reported_and_the_camera_carries_on(client, scene):
    poll(client, ready)
    scene["fail"] = True
    scene["products"] = [PACK]
    first = poll(client, lambda s: s["scans"])
    assert first["scans"][0]["error"]
    scene["fail"] = False
    scene["products"] = [PACK, OTHER]
    assert poll(client, lambda s: s["scans"], after=first["last_id"])["scans"][0]["drafts"]


def test_reconnects_after_a_drop(client, scene):
    poll(client, ready)
    scene["drop"] = True
    poll(client, lambda s: scene["opened"] == 2 and ready(s))
    scene["products"] = [PACK]
    assert poll(client, lambda s: s["scans"])


def test_unreachable_camera_is_offline_then_recovers(client, scene):
    scene["reachable"] = False
    poll(client, lambda s: s["state"] == "offline")
    assert client.get("/merchant/camera/frame").status_code == 503
    assert client.post("/merchant/camera/scan").status_code == 409
    scene["reachable"] = True
    poll(client, ready)


def test_camera_is_released_when_nobody_is_looking_and_reopens(client, scene):
    poll(client, ready)
    time.sleep(1.0)
    assert scene["released"] == scene["opened"] == 1
    scene["products"] = [PACK]
    time.sleep(0.3)
    assert scene["photos"] == []
    poll(client, lambda s: s["scans"])  # put down during the break: picked up on return


def test_camera_password_is_never_shown(client, scene, caplog):
    caplog.set_level("DEBUG")
    scene["reachable"] = False
    body = poll(client, lambda s: s["state"] == "offline")
    assert "hunter2" not in str(body) + client.get("/merchant/profile").text + caplog.text


def test_scan_saves_the_photo(monkeypatch):
    import asyncio

    async def drafts(*_):
        return [{"name": "Pack"}]

    monkeypatch.setattr(product_ai, "drafts_from_photo", drafts)
    res = asyncio.run(product_ai.scan(b"jpeg", "image/jpeg", None))
    assert res["image"].startswith("/uploads/") and res["drafts"][0]["image"] == res["image"]
