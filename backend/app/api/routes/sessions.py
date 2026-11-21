import asyncio
import json
import logging

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.core.languages import LANGUAGES
from app.schemas.session import CreateSession, TextTurn, UpdateLine, UpdateSession
from app.services import agent, cashfree, catalog, orders, sarvam, store
from app.services.store import Session

log = logging.getLogger(__name__)
router = APIRouter(prefix="/sessions", tags=["sessions"])


def _get(session_id: str) -> Session:
    session = store.get(session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    return session


def _ndjson(gen):
    async def stream():
        try:
            async for event in gen:
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except Exception as exc:  # surface failures to the UI instead of a dropped stream
            log.exception("turn failed")
            yield json.dumps({"type": "error", "message": f"Something went wrong: {exc}"}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache"})


@router.post("")
async def create_session(body: CreateSession) -> dict:
    session = store.create(body.customer_lang, body.merchant_lang)
    await catalog.ensure_language(session.customer_lang)
    if body.greet:
        await agent.greet(session)
    return session.to_dict()


@router.get("")
def list_sessions(limit: int = 20) -> list[dict]:
    return [s.summary() for s in store.all_sessions()[:limit]]


@router.get("/{session_id}")
async def get_session(session_id: str, after: int = 0) -> dict:
    session = _get(session_id)
    await orders.refresh_payment(session)
    return session.to_dict(after=after)


@router.patch("/{session_id}")
async def update_session(session_id: str, body: UpdateSession) -> dict:
    session = _get(session_id)
    if body.customer_lang == "auto":
        session.lang_locked = False
    elif body.customer_lang in LANGUAGES:
        session.customer_lang = body.customer_lang
        session.lang_locked = True
        await catalog.ensure_language(body.customer_lang)
    if body.merchant_lang in LANGUAGES:
        session.merchant_lang = body.merchant_lang
        await catalog.ensure_language(body.merchant_lang)
    session.touch()
    return session.to_dict()


@router.get("/{session_id}/audio/{message_id}")
def get_audio(session_id: str, message_id: int, lang: str | None = None) -> Response:
    msg = _get(session_id).find_message(message_id)
    if not msg or not msg.audio:
        raise HTTPException(404, "No audio")
    wav = msg.audio.get(lang) if lang else next(iter(msg.audio.values()))
    if not wav:
        raise HTTPException(404, "No audio in that language")
    return Response(content=wav, media_type="audio/wav", headers={"Cache-Control": "max-age=3600"})


# ---------------------------------------------------------------- customer

@router.post("/{session_id}/turn")
async def customer_voice_turn(
    session_id: str,
    audio: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
):
    session = _get(session_id)
    data = await audio.read() if audio else None
    if not data and not (text and text.strip()):
        raise HTTPException(400, "Send audio or text")
    return _ndjson(agent.customer_turn(
        session,
        audio=data,
        filename=(audio.filename if audio else None) or "audio.wav",
        content_type=(audio.content_type if audio else None) or "audio/wav",
        text=text,
    ))


@router.post("/{session_id}/text")
async def customer_text_turn(session_id: str, body: TextTurn):
    return _ndjson(agent.customer_turn(_get(session_id), text=body.text))


@router.post("/{session_id}/send-to-merchant")
async def send_to_merchant(session_id: str) -> dict:
    session = _get(session_id)
    async with session.lock:
        res = await orders.send_to_merchant(session)
    if not res.get("ok"):
        raise HTTPException(400, res.get("error"))
    return session.to_dict()


# ---------------------------------------------------------------- shopkeeper

@router.patch("/{session_id}/items/{sku}")
async def update_line(session_id: str, sku: str, body: UpdateLine) -> dict:
    session = _get(session_id)
    async with session.lock:
        res = await orders.merchant_update_item(session, sku, body.status, body.quantity)
    if not res.get("ok"):
        raise HTTPException(400, res.get("error"))
    return session.to_dict()


@router.post("/{session_id}/merchant/say")
async def merchant_say(
    session_id: str,
    audio: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
) -> dict:
    session = _get(session_id)
    text_en = None
    lang = session.merchant_lang
    if audio:
        if not sarvam.enabled():
            raise HTTPException(400, "Voice needs a SARVAM_API_KEY. Type instead.")
        data = await audio.read()
        try:
            text, detected = await sarvam.transcribe(data, audio.filename or "audio.wav", audio.content_type or "audio/wav", session.merchant_lang)
        except sarvam.SarvamError as exc:
            raise HTTPException(502, f"Could not transcribe: {exc}")
        lang = detected if detected in LANGUAGES else session.merchant_lang
    if not text or not text.strip():
        raise HTTPException(400, "Nothing to say")
    async with session.lock:
        msg = await orders.merchant_say(session, text.strip(), lang, text_en)
    return {"message": msg.to_dict(), "session": session.to_dict()}


@router.post("/{session_id}/checkout")
async def checkout(session_id: str) -> dict:
    session = _get(session_id)
    async with session.lock:
        res = await orders.checkout(session)
    if not res.get("ok"):
        raise HTTPException(400, res.get("error"))
    return session.to_dict()


@router.post("/{session_id}/payment/simulate")
async def simulate_payment(session_id: str) -> dict:
    session = _get(session_id)
    if not session.payment:
        raise HTTPException(400, "No payment requested yet")
    p = session.payment
    if not p.mock:
        # Real Cashfree order: in the sandbox, ask Cashfree to mark the QR payment SUCCESS,
        # then pick the result up the same way a real scan would (order status -> PAID).
        if not p.sandbox or not p.cf_payment_id:
            raise HTTPException(400, "Live Cashfree payment: scan the QR to pay")
        try:
            await cashfree.simulate_success(p.cf_payment_id)
        except cashfree.CashfreeError as exc:
            raise HTTPException(502, str(exc)) from exc
        for _ in range(5):
            await orders.refresh_payment(session, min_interval=0)
            if session.stage == "paid":
                break
            await asyncio.sleep(1)
        return session.to_dict()
    async with session.lock:
        await orders.mark_paid(session)
    return session.to_dict()


@router.post("/{session_id}/reset")
async def cancel(session_id: str) -> dict:
    session = _get(session_id)
    if session.stage != "paid":
        session.stage = "cancelled"
        session.touch()
    return session.summary()
