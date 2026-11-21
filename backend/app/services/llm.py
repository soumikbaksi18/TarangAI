"""Sarvam chat completions (OpenAI-compatible, V2 endpoint) with tool calling.

Used by the counter agent, product extraction and alias generation. Runs on the same
SARVAM_API_KEY as speech and translation, so there is no separate LLM key.
"""

import httpx

from app.core import http
from app.core.config import get_settings
from app.services import sarvam


class LLMError(RuntimeError):
    pass


def enabled() -> bool:
    return sarvam.enabled()


async def chat(
    messages: list[dict], tools: list[dict] | None = None, temperature: float = 0.3, json_mode: bool = False
) -> dict:
    """Returns the assistant message dict (content and/or tool_calls)."""
    s = get_settings()
    if not enabled():
        raise LLMError("SARVAM_API_KEY not configured")
    payload: dict = {"model": s.sarvam_llm_model, "messages": messages, "temperature": temperature}
    # the conversations model never reasons and doesn't take the parameter
    if s.sarvam_llm_reasoning_effort and not s.sarvam_llm_model.endswith("-conversations"):
        # sarvam-105b thinks before it answers; "none" skips that for fast counter replies
        payload["reasoning_effort"] = s.sarvam_llm_reasoning_effort
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    if json_mode:  # the prompt must mention JSON and show the shape
        payload["response_format"] = {"type": "json_object"}
    try:
        async with http.pooled() as client:
            res = await client.post(sarvam._url("/v2/chat/completions"), headers=sarvam._headers(), json=payload)
    except httpx.HTTPError as exc:
        raise LLMError(f"Sarvam chat request failed: {exc}") from exc
    if res.status_code >= 400:
        raise LLMError(f"Sarvam chat {res.status_code}: {res.text[:300]}")
    choices = res.json().get("choices") or []
    if not choices:
        raise LLMError("Sarvam chat returned no choices")
    msg = dict(choices[0]["message"])
    msg["content"] = (msg.get("content") or "").strip()  # replies can start with a stray newline
    if not msg.get("tool_calls"):
        msg.pop("tool_calls", None)
    return msg
