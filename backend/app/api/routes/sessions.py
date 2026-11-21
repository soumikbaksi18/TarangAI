import asyncio
import json
import logging
import time

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from app.core.languages import LANGUAGES
from app.schemas.session import CreateSession, TextTurn, UpdateLine, UpdateSession
from app.services import agent, cashfree, catalog, orders, sarvam, sarvam_live, store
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


def _media_type(data: bytes) -> str:
    return "audio/wav" if data[:4] == b"RIFF" else "audio/mpeg"


@router.get("/{session_id}/audio/{message_id}")
async def get_audio(session_id: str, message_id: int, lang: str | None = None) -> Response:
    msg = _get(session_id).find_message(message_id)
    if not msg:
        raise HTTPException(404, "No audio")
    code = lang or next(iter({**msg.speech, **msg.audio}), None)
    data = msg.audio.get(code) if code else None
    if data:  # finished: replay from memory
        return Response(content=data, media_type=_media_type(data), headers={"Cache-Control": "max-age=3600"})
    stream = msg.speech.get(code) if code else None
    if not stream:
        raise HTTPException(404, "No audio in that language")
    # Still being synthesised (it started when the reply was written): send what's buffered, then follow it
    await stream.ready.wait()
    return StreamingResponse(stream.chunks(), media_type=stream.media_type, headers={"Cache-Control": "no-store"})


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


# ---------------------------------------------------------------- realtime voice (WebSocket)

@router.websocket("/{session_id}/listen")
async def listen(ws: WebSocket, session_id: str) -> None:
    """Live customer turn: the browser streams 16 kHz PCM16 frames (binary messages) while the customer talks.

    We relay them to Sarvam's realtime STT (one stream in the customer's script, one in English), forward
    partial transcripts as live captions, and when Sarvam's VAD closes the utterance we run the agent and
    send the same events as POST /turn, then {"type": "turn_end"}. A text message {"type": "stop"} means the
    customer tapped stop: we pad with silence so the VAD finalises immediately.
    """
    await ws.accept()
    session = store.get(session_id)
    if not session or not sarvam.enabled():
        await ws.send_json({"type": "error", "message": "Live voice isn't available. Tap to speak instead."})
        await ws.close()
        return

    known = session.customer_lang if session.lang_locked else None
    try:
        streams = await asyncio.gather(
            sarvam_live.connect(known, "transcribe"),
            *([sarvam_live.connect(known, "translate")] if known != "en-IN" else []),
        )
    except Exception as exc:
        log.warning("realtime STT connect failed: %s", exc)
        await ws.send_json({"type": "error", "message": "Live voice couldn't connect. Tap to speak instead."})
        await ws.close()
        return
    native_ws, en_ws = streams[0], (streams[1] if len(streams) > 1 else None)

    native: dict = {}
    english: dict[int, str] = {}
    got_native, got_english = asyncio.Event(), asyncio.Event()
    speech_end: list[float] = []

    async def read_native() -> None:
        async for raw in native_ws:
            m = json.loads(raw)
            ev = m.get("event")
            if ev == "transcript.partial" and m.get("text"):
                await ws.send_json({"type": "partial", "text": m["text"]})
            elif ev == "vad.speech_start":
                await ws.send_json({"type": "speech_start"})
            elif ev == "vad.speech_end":
                speech_end.append(time.perf_counter())
                await ws.send_json({"type": "speech_end"})
            elif ev == "transcript.final" and (m.get("text") or "").strip():
                native.update(text=m["text"], idx=m.get("utterance_idx", 0), lang=m.get("language"))
                got_native.set()
                return
            elif ev == "error" and m.get("is_fatal"):
                raise RuntimeError(m.get("message") or "realtime STT error")

    async def read_english() -> None:
        async for raw in en_ws:
            m = json.loads(raw)
            if m.get("event") == "transcript.final" and (m.get("text") or "").strip():
                english[m.get("utterance_idx", 0)] = m["text"]
                got_english.set()

    async def pump() -> None:
        # browser → Sarvam; stops forwarding once the utterance is final
        while not got_native.is_set():
            msg = await ws.receive()
            if msg["type"] == "websocket.disconnect":
                raise WebSocketDisconnect()
            if msg.get("bytes"):
                frames = [sarvam_live.audio_frame(msg["bytes"])]
            elif msg.get("text") and json.loads(msg["text"]).get("type") == "stop":
                frames = [sarvam_live.audio_frame(sarvam_live.silence(100)) for _ in range(7)]
            else:
                continue
            for frame in frames:
                await asyncio.gather(*(s.send(frame) for s in streams))

    tasks = [asyncio.create_task(read_native()), asyncio.create_task(pump())]
    if en_ws:
        tasks.append(asyncio.create_task(read_english()))
    try:
        waiter = asyncio.create_task(got_native.wait())
        done, _ = await asyncio.wait([waiter, *tasks[:2]], timeout=30, return_when=asyncio.FIRST_COMPLETED)
        if not got_native.is_set():
            failed = next((t for t in done if t is not waiter and t.exception()), None)
            if failed and isinstance(failed.exception(), WebSocketDisconnect):
                return
            await ws.send_json({"type": "error", "message": "I didn't catch anything. Please speak again."})
            return
        await ws.send_json({"type": "heard"})  # browser can stop the mic now
        if en_ws and native["idx"] not in english:
            try:  # the English stream finishes at about the same moment; don't wait long
                await asyncio.wait_for(got_english.wait(), 0.6)
            except asyncio.TimeoutError:
                pass
        stt_ms = round((time.perf_counter() - speech_end[0]) * 1000) if speech_end else None
        detected = sarvam_live.app_lang(native.get("lang")) or known
        text_en = native["text"] if known == "en-IN" else english.get(native["idx"], "")
        for t in tasks:
            t.cancel()
        await asyncio.gather(*(s.close() for s in streams), return_exceptions=True)

        async for event in agent.customer_turn(session, heard=(native["text"], text_en, detected), stt_ms=stt_ms):
            await ws.send_json(event)
        await ws.send_json({"type": "turn_end"})
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        log.exception("live turn failed")
        try:
            await ws.send_json({"type": "error", "message": f"Something went wrong: {exc}"})
        except Exception:
            pass
    finally:
        for t in tasks:
            t.cancel()
        await asyncio.gather(*(s.close() for s in streams), return_exceptions=True)
        try:
            await ws.close()
        except Exception:
            pass
