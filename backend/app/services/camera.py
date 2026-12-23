"""The counter camera: put a product down in front of an RTSP camera and it is scanned.

  RTSP camera -> reader thread -> placement.py (was a product put down?) -> crop
              -> barcode + Sarvam vision (product_ai.scan) -> drafts the merchant confirms

  * Always the newest picture. The thread reads constantly and never queues, so a slow scan can't make the
    video lag behind.
  * Reconnects. Cameras reboot and Wi-Fi drops, so it retries with a growing wait.
  * Only on while the merchant is looking. The scan screen's polling keeps the camera open; soon after it
    stops, the camera is released. Customers at the counter are not watched, and no scans are paid for.
"""

import asyncio
import logging
import os
import threading
import time
from collections import deque
from collections.abc import Awaitable, Callable

import cv2
import numpy as np

from app.core.config import get_settings
from app.services import product_ai
from app.services.placement import Box, PlacementDetector

log = logging.getLogger(__name__)

# TCP avoids the smeared pictures that lost UDP packets cause. OpenCV reads this when it opens a stream.
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")

IDLE_SECONDS = 15.0  # release the camera this long after the last poll
CHECK_SECONDS = 0.15  # look for a new product about 7 times a second
FORGET_SECONDS = 600.0  # after a longer break, learn the empty counter again
FIRST_RETRY, MAX_RETRY = 1.0, 15.0
PREVIEW_WIDTH, PHOTO_SIZE = 960, 1280


class CameraError(RuntimeError):
    pass


def open_capture(source: str) -> cv2.VideoCapture:
    if source.isdigit():  # a USB or built-in webcam
        return cv2.VideoCapture(int(source))
    return cv2.VideoCapture(source, cv2.CAP_FFMPEG, [cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 5000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 5000])


class CounterCamera:
    def __init__(
        self,
        source: str,
        scan: Callable[[bytes, str, str | None], Awaitable[dict]],
        detector: PlacementDetector | None = None,
        opener: Callable[[str], cv2.VideoCapture] = open_capture,
        idle_seconds: float = IDLE_SECONDS,
        first_retry: float = FIRST_RETRY,
    ):
        self._source = source  # may hold the camera's password: never log or return it
        self._scan = scan
        self._detector = detector or PlacementDetector()
        self._opener = opener
        self._idle_seconds = idle_seconds
        self._first_retry = first_retry
        self._lock = threading.RLock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._watched_until = 0.0
        self._frame: np.ndarray | None = None
        self._frame_at = 0.0
        self._state = "connecting"
        self._scanning = False
        self._scans: deque[dict] = deque(maxlen=20)
        self._last_id = 0

    # ------------------------------------------------------------ used by the API

    def watch(self, loop: asyncio.AbstractEventLoop) -> None:
        """Someone is looking: open the camera if needed and keep it open a little longer."""
        with self._lock:
            self._loop = loop
            self._watched_until = time.monotonic() + self._idle_seconds
            if self._thread is None and not self._stop.is_set():
                self._state = "connecting"
                self._thread = threading.Thread(target=self._run, name="counter-camera", daemon=True)
                self._thread.start()

    def status(self, after: int | None = None) -> dict:
        """Camera state, plus the scans finished since `after` (none on the first call)."""
        with self._lock:
            if self._scanning:
                stage = "identifying"
            elif not self._detector.ready:
                stage = "learning"
            else:
                stage = "moving" if self._detector.moving else "waiting"
            return {
                "state": self._state,
                "stage": stage,
                "last_id": self._last_id,
                "scans": [s for s in self._scans if s["id"] > after] if after is not None else [],
            }

    def preview(self) -> bytes | None:
        frame = self._frame
        return _jpeg(frame, PREVIEW_WIDTH, 75) if frame is not None else None

    def scan_now(self) -> None:
        with self._lock:
            if self._frame is None:
                raise CameraError("The counter camera has no picture yet.")
            if self._scanning:
                raise CameraError("Still identifying the last product.")
            self._start_scan(self._frame, self._detector.product_box(self._frame))

    def relearn(self) -> None:
        with self._lock:
            self._detector.reset()

    def close(self) -> None:
        self._stop.set()
        thread = self._thread
        if thread:
            thread.join(timeout=6)

    # ------------------------------------------------------------ the reader thread

    def _wanted(self) -> bool:
        """Checked by the thread; when it says no, the thread has already signed off."""
        with self._lock:
            if not self._stop.is_set() and time.monotonic() < self._watched_until:
                return True
            self._thread = None
            self._frame = None
            return False

    def _run(self) -> None:
        wait = self._first_retry
        while self._wanted():
            try:
                got_video = self._read_until_it_drops()
            except Exception:  # a bad frame or driver error must not end the thread
                log.exception("counter camera error")
                got_video = False
            if not self._wanted():
                log.info("counter camera released")
                return
            if got_video:
                wait = self._first_retry
            with self._lock:
                self._state, self._frame = "offline", None
            log.warning("counter camera: no video, retrying in %.0fs", wait)
            self._stop.wait(wait)
            wait = min(wait * 2, MAX_RETRY)

    def _read_until_it_drops(self) -> bool:
        cap = self._opener(self._source)
        got_video = False
        next_check = 0.0
        try:
            while cap.isOpened():
                ok, frame = cap.read()
                if not ok or frame is None:
                    break
                now = time.monotonic()
                with self._lock:
                    if self._stop.is_set() or now >= self._watched_until:
                        break
                    if not got_video:
                        got_video = True
                        log.info("counter camera connected: %dx%d", frame.shape[1], frame.shape[0])
                        if now - self._frame_at > FORGET_SECONDS:
                            self._detector.reset()
                        self._detector.restart()
                    self._state, self._frame, self._frame_at = "live", frame, now
                    if now >= next_check:
                        next_check = now + CHECK_SECONDS
                        box = self._detector.update(frame, now, busy=self._scanning)
                        if box:
                            self._start_scan(frame, box)
        finally:
            cap.release()
        return got_video

    # ------------------------------------------------------------ scanning

    def _start_scan(self, frame: np.ndarray, box: Box | None) -> None:
        if box:
            x, y, w, h = box
            frame = frame[y : y + h, x : x + w]
        self._scanning = True
        try:
            asyncio.run_coroutine_threadsafe(self._identify(frame.copy()), self._loop)
        except RuntimeError:  # the server is shutting down
            self._scanning = False

    async def _identify(self, photo: np.ndarray) -> None:
        result: dict = {"drafts": [], "image": "", "error": None}
        try:
            barcode = await asyncio.to_thread(read_barcode, photo)
            data = await asyncio.to_thread(_jpeg, photo, PHOTO_SIZE, 88)
            found = await self._scan(data, "image/jpeg", barcode)
            result.update(drafts=found["drafts"], image=found["image"])
        except Exception:
            log.exception("counter camera scan failed")
            result["error"] = "Could not identify the product. Try again or add it by voice."
        finally:
            with self._lock:
                self._last_id += 1
                self._scans.append({"id": self._last_id, **result})
                self._scanning = False


def read_barcode(image: np.ndarray) -> str | None:
    """EAN / UPC on the pack, read at full resolution."""
    detector = cv2.barcode.BarcodeDetector()
    for picture in (image, cv2.GaussianBlur(image, (5, 5), 0)):  # it misses some codes with very hard edges
        try:
            code = detector.detectAndDecode(picture)[0]
        except cv2.error:
            continue
        if code.isdigit() and 8 <= len(code) <= 14:
            return code
    return None


def _jpeg(image: np.ndarray, max_side: int, quality: int) -> bytes:
    h, w = image.shape[:2]
    scale = min(1.0, max_side / max(h, w))
    if scale < 1:
        image = cv2.resize(image, (max(1, round(w * scale)), max(1, round(h * scale))), interpolation=cv2.INTER_AREA)
    ok, data = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise CameraError("Could not encode the picture.")
    return data.tobytes()


# ---------------------------------------------------------------- the shop's one camera

_camera: CounterCamera | None = None


def enabled() -> bool:
    return bool(get_settings().counter_camera_url.strip())


def get() -> CounterCamera:
    global _camera
    if _camera is None:
        s = get_settings()
        _camera = CounterCamera(s.counter_camera_url.strip(), product_ai.scan, PlacementDetector(s.counter_camera_min_area))
    return _camera


def close() -> None:
    global _camera
    if _camera:
        _camera.close()
        _camera = None
