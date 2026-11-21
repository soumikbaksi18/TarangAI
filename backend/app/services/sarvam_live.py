"""Sarvam realtime speech-to-text over WebSocket (saaras:v4).

Audio is streamed while the customer is still talking; Sarvam's voice-activity detection decides when they
have finished and sends the final transcript ~0.1–0.3 s after that, so the agent can start right away
instead of waiting for an upload and a whole-clip transcription.

Docs: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws
"""

import base64
import json
from urllib.parse import urlencode

import websockets

from app.core.config import get_settings

SAMPLE_RATE = 16000
# End of turn after this much quiet. Sarvam's default is 1000 ms; 500 ms is snappy but still lets people
# breathe between items. Raise it if customers get cut off mid-order.
SILENCE_MS = 500
# Our language codes vs. the realtime endpoint's: Odia is "or-IN" there.
_TO_RT = {"od-IN": "or-IN"}
_FROM_RT = {v: k for k, v in _TO_RT.items()}


def rt_lang(code: str | None) -> str:
    return _TO_RT.get(code, code) if code else "auto"


def app_lang(code: str | None) -> str | None:
    return _FROM_RT.get(code, code) if code else None


async def connect(lang: str | None, mode: str = "transcribe", silence_ms: int = SILENCE_MS):
    """Open a realtime STT stream. mode: 'transcribe' (native script) or 'translate' (English)."""
    s = get_settings()
    params = {
        "language_code": rt_lang(lang),
        "model": "saaras:v4",
        "mode": mode,
        "stream_type": "balanced",
        "endpointing": "vad",
        "encoding": "linear16",
        "sample_rate": str(SAMPLE_RATE),
        "silence_duration_ms": str(silence_ms),
    }
    base = s.sarvam_base_url.rstrip("/").replace("https://", "wss://").replace("http://", "ws://")
    return await websockets.connect(
        f"{base}/speech-to-text-realtime/ws?{urlencode(params)}",
        additional_headers={"Api-Subscription-Key": s.sarvam_api_key},
        open_timeout=10,
        max_size=None,
    )


def audio_frame(pcm16: bytes) -> str:
    """One audio_input message: 16 kHz mono 16-bit PCM, base64 in JSON."""
    return json.dumps({"event": "audio_input", "audio": base64.b64encode(pcm16).decode()})


def silence(ms: int) -> bytes:
    return bytes(SAMPLE_RATE * 2 * ms // 1000)
