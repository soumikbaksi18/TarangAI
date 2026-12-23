"""The merchant app: onboarding (Cashfree terminal) and inventory management."""

import asyncio
import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.data.inventory import UNITS, categories
from app.services import camera, cashfree, catalog, llm, merchant, photos, product_ai, sarvam, shelf
from app.services.serialize import item_dict

log = logging.getLogger(__name__)

router = APIRouter(prefix="/merchant", tags=["merchant"])

MAX_IMAGE_BYTES = 8 * 1024 * 1024


# ---------------------------------------------------------------- onboarding

class TerminalMeta(BaseModel):
    terminal_operator: str = ""


class OnboardIn(BaseModel):
    # Cashfree Create Terminal payload
    terminal_id: str
    terminal_name: str
    terminal_email: str
    terminal_meta: TerminalMeta = Field(default_factory=TerminalMeta)
    terminal_type: str = "STOREFRONT"
    terminal_phone_no: str
    terminal_note: str = ""
    terminal_address: str
    # TarangAI extras
    shop_city: str | None = None
    merchant_lang: str | None = None


def _profile_response() -> dict:
    s = get_settings()
    return {
        "onboarded": merchant.onboarded(),
        "profile": merchant.public_profile(),
        "cashfree": {"enabled": cashfree.enabled(), "env": s.cashfree_env, "terminal": cashfree.terminal_status()},
        "integrations": {"sarvam": sarvam.enabled(), "llm": llm.enabled(), "camera": camera.enabled()},
    }


@router.get("/profile")
def get_profile() -> dict:
    return _profile_response()


@router.post("/onboard")
async def onboard(body: OnboardIn) -> dict:
    fields = body.model_dump(exclude={"shop_city", "merchant_lang"})
    try:
        await merchant.onboard(fields, body.shop_city, body.merchant_lang)
    except merchant.OnboardingError as exc:
        raise HTTPException(422, str(exc)) from exc
    return _profile_response()


@router.post("/terminal/register")
async def register_terminal() -> dict:
    try:
        await merchant.register_terminal()
    except merchant.OnboardingError as exc:
        raise HTTPException(409, str(exc)) from exc
    return _profile_response()


@router.delete("/profile")
def reset_profile() -> dict:
    merchant.reset()
    return _profile_response()


# ---------------------------------------------------------------- inventory

class ProductIn(BaseModel):
    name: str
    category: str = "Other"
    unit: str = "piece"
    price: float
    stock: float = 0
    pack: str = ""
    emoji: str = ""
    aliases: list[str] = Field(default_factory=list)
    names: dict[str, str] = Field(default_factory=dict)
    image: str = ""
    barcode: str = ""
    # Restock an existing product instead of creating a new one: add `stock` to it
    restock_sku: str | None = None


class ProductPatch(BaseModel):
    name: str | None = None
    category: str | None = None
    unit: str | None = None
    price: float | None = None
    stock: float | None = None
    pack: str | None = None
    emoji: str | None = None
    aliases: list[str] | None = None
    names: dict[str, str] | None = None
    image: str | None = None
    barcode: str | None = None


class StockDelta(BaseModel):
    delta: float


def _lang(lang: str | None) -> str:
    return lang if lang in LANGUAGES else merchant.merchant_lang()


@router.get("/inventory")
async def list_inventory(lang: str | None = None) -> dict:
    lang = _lang(lang)
    await catalog.ensure_language(lang)
    return {
        "categories": categories(),
        "units": UNITS,
        "lang": lang,
        "items": [item_dict(i, lang) for i in reversed(list(catalog.INVENTORY.values()))],
    }


@router.post("/inventory")
async def add_product(body: ProductIn, lang: str | None = None) -> dict:
    try:
        if body.restock_sku:
            item = catalog.get(body.restock_sku)
            if not item:
                raise shelf.ShelfError("The product to restock is no longer on the shelf.")
            fields = {"price": body.price}
            if body.image and not item.image:
                fields["image"] = body.image
            if body.barcode and not item.barcode:
                fields["barcode"] = body.barcode
            if body.aliases:
                fields["aliases"] = body.aliases
            await shelf.update(item.sku, fields)
            item = shelf.adjust_stock(item.sku, body.stock)
            action = "restocked"
        else:
            item = await shelf.create(body.model_dump(exclude={"restock_sku"}))
            action = "created"
    except shelf.ShelfError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {"action": action, "item": item_dict(item, _lang(lang))}


@router.patch("/inventory/{sku}")
async def edit_product(sku: str, body: ProductPatch, lang: str | None = None) -> dict:
    try:
        item = await shelf.update(sku, body.model_dump(exclude_none=True))
    except shelf.ShelfError as exc:
        raise HTTPException(404 if "No such" in str(exc) else 422, str(exc)) from exc
    return {"item": item_dict(item, _lang(lang))}


@router.post("/inventory/{sku}/stock")
def change_stock(sku: str, body: StockDelta, lang: str | None = None) -> dict:
    try:
        item = shelf.adjust_stock(sku, body.delta)
    except shelf.ShelfError as exc:
        raise HTTPException(404, str(exc)) from exc
    return {"item": item_dict(item, _lang(lang))}


@router.delete("/inventory/{sku}")
def delete_product(sku: str) -> dict:
    try:
        shelf.remove(sku)
    except shelf.ShelfError as exc:
        raise HTTPException(404, str(exc)) from exc
    return {"ok": True}


# ---------------------------------------------------------------- add product: voice, scan, photo

@router.post("/inventory/voice")
async def understand_voice(
    audio: UploadFile | None = File(None),
    text: str | None = Form(None),
    lang: str | None = Form(None),
) -> dict:
    """Speech (or typed text) in any Indian language -> product drafts."""
    hint = lang if lang in LANGUAGES else None
    try:
        if audio is not None:
            transcript, detected, english = await product_ai.transcribe(await audio.read(), audio.content_type or "audio/wav", hint)
        elif text and text.strip():
            transcript = text.strip()
            english, detected = await product_ai.translate_typed(transcript)
        else:
            raise HTTPException(422, "Say or type the product.")
        if not english:
            return {"transcript": transcript, "lang": detected, "text_en": "", "drafts": []}
        drafts = await product_ai.drafts_from_text(english, transcript)
    except sarvam.SarvamError as exc:
        raise HTTPException(502, f"Sarvam could not process that: {exc}") from exc
    except Exception as exc:  # LLM / network
        if isinstance(exc, HTTPException):
            raise
        log.exception("voice product extraction failed")
        raise HTTPException(502, "Could not understand the product. Try again or type it.") from exc
    return {"transcript": transcript, "lang": detected, "text_en": english, "drafts": drafts}


@router.post("/inventory/scan")
async def understand_scan(
    image: UploadFile | None = File(None),
    barcode: str | None = Form(None),
) -> dict:
    """A photo of a product (and the barcode, if the phone saw one) -> a draft for the shelf."""
    data, mime = (await _read_image(image)) if image is not None else (None, "image/jpeg")
    if not data and not barcode:
        raise HTTPException(422, "Send a photo or a barcode.")
    try:
        return await product_ai.scan(data, mime, barcode)
    except Exception as exc:
        log.exception("scan identification failed")
        raise HTTPException(502, "Could not identify the product. Try again or add it by voice.") from exc


@router.post("/uploads")
async def upload_photo(image: UploadFile = File(...)) -> dict:
    return {"image": await _store_image(image)}


async def _read_image(image: UploadFile) -> tuple[bytes, str]:
    mime = (image.content_type or "").lower()
    if mime not in photos.IMAGE_TYPES:
        raise HTTPException(415, "Send a JPEG, PNG or WebP photo.")
    data = await image.read()
    if not data:
        raise HTTPException(422, "The photo is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "The photo is too large (8 MB max).")
    return data, mime


async def _store_image(image: UploadFile) -> str:
    return photos.save(*(await _read_image(image)))


# ---------------------------------------------------------------- add product: counter camera (RTSP)

def _camera() -> camera.CounterCamera:
    if not camera.enabled():
        raise HTTPException(404, "No counter camera is set up. Add COUNTER_CAMERA_URL to the backend's .env.")
    return camera.get()


@router.get("/camera")
async def camera_status(after: int | None = None, cam: camera.CounterCamera = Depends(_camera)) -> dict:
    """Polled by the scan screen. Polling keeps the camera on; new scans since `after` are returned."""
    cam.watch(asyncio.get_running_loop())
    return cam.status(after)


@router.get("/camera/frame")
def camera_frame(cam: camera.CounterCamera = Depends(_camera)) -> Response:
    jpeg = cam.preview()
    if jpeg is None:
        raise HTTPException(503, "The counter camera has no picture yet.")
    return Response(jpeg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.post("/camera/scan")
async def camera_scan(cam: camera.CounterCamera = Depends(_camera)) -> dict:
    """Scan what is on the counter now, without waiting for something new to be put down."""
    cam.watch(asyncio.get_running_loop())
    try:
        cam.scan_now()
    except camera.CameraError as exc:
        raise HTTPException(409, str(exc)) from exc
    return cam.status()


@router.post("/camera/relearn")
def camera_relearn(cam: camera.CounterCamera = Depends(_camera)) -> dict:
    """The counter is empty now: use this as the picture to compare with."""
    cam.relearn()
    return cam.status()
