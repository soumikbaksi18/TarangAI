"""Speech for replies, started the moment the text exists.

`start(msg, lang, text)` kicks off Sarvam's streaming TTS straight away and buffers the MP3 as it arrives.
The browser's GET .../audio request (sent as soon as it hears about the reply) gets everything buffered so
far and then follows the rest live, so playback starts as early as the first chunk allows. The finished
audio stays on the message for replays. If streaming fails, it falls back to one-shot synthesis (WAV).
"""

import asyncio
import logging
from collections.abc import AsyncIterator

from app.services import sarvam

log = logging.getLogger(__name__)


class SpeechStream:
    def __init__(self, msg, lang: str, text: str) -> None:
        self.msg, self.lang, self.text = msg, lang, text
        self.buf = bytearray()
        self.media_type = "audio/mpeg"
        self.ready = asyncio.Event()  # media type known (stream opened, or fell back)
        self.done = False
        self.failed = False
        self._changed = asyncio.Condition()
        self.task = asyncio.create_task(self._run())

    async def _notify(self) -> None:
        async with self._changed:
            self._changed.notify_all()

    async def _run(self) -> None:
        upstream = None
        try:
            upstream = await sarvam.open_speech_stream(self.text, self.lang)
        except Exception as exc:
            log.warning("streaming TTS failed, falling back: %s", exc)
        try:
            if upstream is None:
                self.media_type = "audio/wav"
                self.ready.set()
                wav = await sarvam.speak(self.text, self.lang)
                if wav:
                    self.buf.extend(wav)
                else:
                    self.failed = True
            else:
                self.ready.set()
                async for chunk in upstream.aiter_bytes():
                    self.buf.extend(chunk)
                    await self._notify()
        except Exception as exc:
            log.warning("TTS failed: %s", exc)
            self.failed = True
        finally:
            if upstream is not None:
                await upstream.aclose()
            self.ready.set()
            self.done = True
            if self.buf and not self.failed:
                self.msg.audio[self.lang] = bytes(self.buf)  # replays come from memory
            self.msg.speech.pop(self.lang, None)
            await self._notify()

    async def chunks(self) -> AsyncIterator[bytes]:
        """Everything buffered so far, then new chunks as they arrive, until synthesis ends."""
        sent = 0
        while True:
            async with self._changed:
                await self._changed.wait_for(lambda: len(self.buf) > sent or self.done)
                data = bytes(self.buf[sent:])
            sent += len(data)
            if data:
                yield data
            elif self.done:
                return


def start(msg, lang: str, text: str) -> bool:
    """Begin synthesising `text` for `msg` in `lang`. Returns False when speech isn't available."""
    if not (text or "").strip() or not sarvam.enabled() or lang not in sarvam.TTS_LANGS:
        return False
    if lang not in msg.speech and lang not in msg.audio:
        msg.speech[lang] = SpeechStream(msg, lang, text)
    return True
