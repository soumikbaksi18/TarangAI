"""DeepSeek chat completions (OpenAI-compatible) with tool calling."""

import httpx

from app.core.config import get_settings


class LLMError(RuntimeError):
    pass


def enabled() -> bool:
    return get_settings().deepseek_enabled


async def chat(
    messages: list[dict], tools: list[dict] | None = None, temperature: float = 0.3, json_mode: bool = False
) -> dict:
    """Returns the assistant message dict (content and/or tool_calls)."""
    s = get_settings()
    if not enabled():
        raise LLMError("DeepSeek API key not configured")
    payload: dict = {"model": s.deepseek_model, "messages": messages, "temperature": temperature}
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    if json_mode:  # the prompt must mention JSON and show the shape
        payload["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=60) as client:
        res = await client.post(
            f"{s.deepseek_base_url.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {s.deepseek_api_key}"},
            json=payload,
        )
    if res.status_code >= 400:
        raise LLMError(f"DeepSeek {res.status_code}: {res.text[:300]}")
    choices = res.json().get("choices") or []
    if not choices:
        raise LLMError("DeepSeek returned no choices")
    return choices[0]["message"]
