"""Sarvam AI client: speech-to-text, translation, text-to-speech, language ID."""

import asyncio
import base64
import io
import logging
import re
import wave

import httpx

from app.core import http
from app.core.config import get_settings

log = logging.getLogger(__name__)

TTS_LANGS = {"bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}


class SarvamError(RuntimeError):
    pass


def enabled() -> bool:
    return get_settings().sarvam_enabled


def _headers() -> dict[str, str]:
    return {"api-subscription-key": get_settings().sarvam_api_key}


def _url(path: str) -> str:
    return f"{get_settings().sarvam_base_url.rstrip('/')}{path}"


async def _post(client: httpx.AsyncClient, path: str, **kwargs) -> dict:
    res = await client.post(_url(path), headers=_headers(), **kwargs)
    if res.status_code >= 400:
        raise SarvamError(f"{path} -> {res.status_code}: {res.text[:300]}")
    return res.json()


async def transcribe(
    audio: bytes,
    filename: str = "audio.wav",
    content_type: str = "audio/wav",
    language_code: str | None = None,
    mode: str = "transcribe",
) -> tuple[str, str | None]:
    """Returns (transcript, detected language code). mode='translate' returns English."""
    if not enabled():
        raise SarvamError("Sarvam API key not configured")
    s = get_settings()
    data = {"model": s.sarvam_stt_model, "language_code": language_code or "unknown", "mode": mode}
    files = {"file": (filename, audio, content_type)}
    async with http.pooled() as client:
        body = await _post(client, "/speech-to-text", data=data, files=files)
    return (body.get("transcript") or "").strip(), body.get("language_code")


async def translate(text: str, source: str | None, target: str) -> str:
    text = (text or "").strip()
    if not text or (source and source == target):
        return text
    if not enabled():
        return text
    s = get_settings()
    chunks = _chunk(text, 900)  # mayura caps input at 1000 chars
    out = []
    async with http.pooled() as client:
        for chunk in chunks:
            # sarvam-translate gives the most natural native text but needs a known source;
            # mayura can auto-detect the source language.
            model = s.sarvam_translate_model if source and source != "auto" else "mayura:v1"
            payload = {
                "input": chunk,
                "source_language_code": source or "auto",
                "target_language_code": target,
                "model": model,
            }
            if model.startswith("mayura"):
                payload["mode"] = "formal"
            try:
                body = await _post(client, "/translate", json=payload)
            except SarvamError:
                payload.pop("mode", None)  # retry with defaults
                body = await _post(client, "/translate", json=payload)
            out.append(body.get("translated_text") or chunk)
    return " ".join(out).strip()


async def translate_detect(text: str, target: str = "en-IN") -> tuple[str, str | None]:
    """Translate from an unknown language; returns (translation, detected source language).

    One call instead of language-ID + translate. Handles romanised input ("rendu kilo thakkali").
    """
    text = (text or "").strip()
    if not text or not enabled():
        return text, None
    payload = {"input": text[:1000], "source_language_code": "auto", "target_language_code": target,
               "model": "mayura:v1", "mode": "formal"}
    async with http.pooled() as client:
        body = await _post(client, "/translate", json=payload)
    return (body.get("translated_text") or text).strip(), body.get("source_language_code")


async def detect_language(text: str) -> str | None:
    if not enabled() or not text.strip():
        return None
    async with http.pooled() as client:
        body = await _post(client, "/text-lid", json={"input": text[:1000]})
    return body.get("language_code")


async def vision(prompt: str, image: bytes, mime: str = "image/jpeg", system: str | None = None) -> str:
    """Ask Sarvam's image-capable chat model about a photo. Returns the model's text reply."""
    if not enabled():
        raise SarvamError("Sarvam API key not configured")
    s = get_settings()
    data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
    messages = [{"role": "system", "content": system}] if system else []
    messages.append({"role": "user", "content": [
        {"type": "text", "text": prompt},
        {"type": "image_url", "image_url": {"url": data_url}},
    ]})
    payload = {"model": s.sarvam_vision_model, "messages": messages, "temperature": 0.1, "max_tokens": 900}
    async with http.pooled() as client:
        body = await _post(client, "/v2/chat/completions", json=payload)
    choices = body.get("choices") or []
    content = (choices[0].get("message") or {}).get("content") if choices else None
    if not content:
        raise SarvamError("vision model returned no answer")
    return content


_SENTENCE_END = re.compile(r"(?<=[.!?।॥])\s+")


async def speak(text: str, lang: str) -> bytes | None:
    """Text to speech. Returns WAV bytes, or None if unavailable.

    Sentences are synthesised in parallel and stitched together, so a two-sentence
    reply costs about as long as its longest sentence.
    """
    text = (text or "").strip()
    if not text or not enabled() or lang not in TTS_LANGS:
        return None
    parts = [p for p in _SENTENCE_END.split(text) if p.strip()]
    if len(parts) <= 1:
        return await _speak_one(text, lang)
    clips = await asyncio.gather(*(_speak_one(p, lang) for p in parts))
    clips = [c for c in clips if c]
    try:
        return _join_wavs(clips) if clips else None
    except (wave.Error, EOFError) as exc:  # unexpected format: fall back to one request
        log.info("could not join wav clips (%s); synthesising in one go", exc)
        return await _speak_one(text, lang)


async def open_speech_stream(text: str, lang: str) -> httpx.Response | None:
    """Start Sarvam's streaming TTS and return the open response (MP3 chunks arrive as they are made).

    The caller must read it with aiter_bytes() and then aclose() it. Returns None when TTS is unavailable.
    """
    text = (text or "").strip()
    if not text or not enabled() or lang not in TTS_LANGS:
        return None
    s = get_settings()
    payload = {
        "text": text[:3400],
        "language_code": lang,
        "speaker": s.sarvam_tts_speaker,
        "model": s.sarvam_tts_model,
        "pace": s.sarvam_tts_pace,
        "output_audio_codec": "mp3",
        "output_audio_bitrate": "64k",  # speech: small chunks reach the browser sooner
    }
    c = http.client()
    req = c.build_request("POST", _url("/text-to-speech/stream"), headers=_headers(), json=payload)
    res = await c.send(req, stream=True)
    if res.status_code >= 400:
        body = await res.aread()
        await res.aclose()
        raise SarvamError(f"/text-to-speech/stream -> {res.status_code}: {body[:300]!r}")
    return res


def _join_wavs(clips: list[bytes]) -> bytes:
    if len(clips) == 1:
        return clips[0]
    out = io.BytesIO()
    with wave.open(io.BytesIO(clips[0])) as first:
        params = first.getparams()
    with wave.open(out, "wb") as w:
        w.setparams(params)
        for clip in clips:
            with wave.open(io.BytesIO(clip)) as r:
                if (r.getnchannels(), r.getsampwidth(), r.getframerate()) != params[:3]:
                    raise wave.Error("mismatched wav formats")
                w.writeframes(r.readframes(r.getnframes()))
    return out.getvalue()


async def _speak_one(text: str, lang: str) -> bytes | None:
    s = get_settings()
    payload = {
        "text": text[:2400],
        "language_code": lang,
        "speaker": s.sarvam_tts_speaker,
        "model": s.sarvam_tts_model,
        "pace": s.sarvam_tts_pace,
    }
    async with http.pooled() as client:
        try:
            body = await _post(client, "/text-to-speech", json=payload)
        except SarvamError as exc:
            # Older API revisions call the field target_language_code
            log.info("TTS retry with target_language_code: %s", exc)
            payload["target_language_code"] = payload.pop("language_code")
            body = await _post(client, "/text-to-speech", json=payload)
    audios = body.get("audios") or []
    if not audios:
        return None
    return base64.b64decode("".join(audios[:1]))


def _chunk(text: str, size: int) -> list[str]:
    if len(text) <= size:
        return [text]
    parts, cur = [], ""
    for sentence in text.replace("\n", " ").split(". "):
        piece = sentence if sentence.endswith(".") else sentence + ". "
        if len(cur) + len(piece) > size and cur:
            parts.append(cur.strip())
            cur = ""
        cur += piece
    if cur.strip():
        parts.append(cur.strip())
    return parts
