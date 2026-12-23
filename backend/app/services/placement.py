"""Notice when a product is put down on the counter.

The camera is fixed, so no trained model is needed: compare each picture with two references.
  * last   the counter the last time it was still. A difference means something was put down or taken away.
  * empty  the bare counter. If the changed area now looks like this, the product was taken away: ignore it.
A picture only counts once it has been still for a moment, so hands reaching in don't trigger a scan.
"""

import cv2
import numpy as np

Box = tuple[int, int, int, int]  # x, y, width, height in full-size pixels

WIDTH = 320  # comparing small pictures is fast and hides sensor noise
PIXEL_CHANGE = 25  # brightness steps (0-255) before a pixel counts as different
MOTION_AREA = 0.004  # share of the picture that may flicker while still counting as "still"
SCENE_CHANGE_AREA = 0.85  # more than this and the camera or the lights changed, not the counter


class PlacementDetector:
    def __init__(self, min_area: float = 0.01, settle_seconds: float = 0.8):
        self.min_area = min_area
        self.settle_seconds = settle_seconds
        self.moving = False
        self.reset()

    def reset(self) -> None:
        """Learn the empty counter again from the next still picture."""
        self._empty: np.ndarray | None = None
        self._last: np.ndarray | None = None
        self.restart()

    def restart(self) -> None:
        """The video was interrupted: wait for stillness again, but remember the counter."""
        self._anchor: np.ndarray | None = None
        self._still_since = 0.0

    @property
    def ready(self) -> bool:
        return self._empty is not None

    def update(self, image: np.ndarray, now: float, busy: bool = False) -> Box | None:
        """Feed the next picture. Returns where a product was just put down, else None.

        While `busy` (a scan is running) a new product is held back and reported afterwards.
        """
        small = _small(image)
        if self._anchor is None or self._anchor.shape != small.shape or _changed(small, self._anchor).mean() > MOTION_AREA:
            self._anchor, self._still_since, self.moving = small, now, True
            return None
        if now - self._still_since < self.settle_seconds:
            return None
        self.moving = False

        if self._empty is None or self._last is None or self._empty.shape != small.shape:
            self._empty = self._last = small
            return None
        change = _changed(small, self._last)
        if change.mean() > SCENE_CHANGE_AREA:
            self._empty = self._last = small
            return None
        if change.mean() < self.min_area:
            # nothing new: follow slow daylight changes, except under a product
            self._last = small
            self._empty = np.where(_changed(small, self._empty), self._empty, small)
            return None
        if busy:
            return None
        self._last = small
        placed = change & _changed(small, self._empty)
        return _box(placed, image.shape) if placed.mean() >= self.min_area else None

    def product_box(self, image: np.ndarray) -> Box | None:
        """Whatever is on the counter now, for the 'scan now' button."""
        small = _small(image)
        if self._empty is None or self._empty.shape != small.shape:
            return None
        mask = _changed(small, self._empty)
        return _box(mask, image.shape) if self.min_area <= mask.mean() <= SCENE_CHANGE_AREA else None


def _small(image: np.ndarray) -> np.ndarray:
    h, w = image.shape[:2]
    grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    grey = cv2.resize(grey, (WIDTH, max(1, round(h * WIDTH / w))), interpolation=cv2.INTER_AREA)
    return cv2.GaussianBlur(grey, (5, 5), 0)


def _changed(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    diff = a.astype(np.int16) - b.astype(np.int16)
    diff -= np.int16(np.median(diff))  # the camera's auto-exposure shifts every pixel together
    mask = (np.abs(diff) > PIXEL_CHANGE).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return cv2.dilate(mask, np.ones((3, 3), np.uint8)).astype(bool)


def _box(mask: np.ndarray, shape: tuple[int, ...]) -> Box | None:
    """The box around the changed area (ignoring small stray blobs), with a margin."""
    count, _, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    if count < 2:
        return None
    blobs = stats[1:]
    blobs = blobs[blobs[:, cv2.CC_STAT_AREA] >= blobs[:, cv2.CC_STAT_AREA].max() * 0.2]
    x0, y0 = blobs[:, 0].min(), blobs[:, 1].min()
    x1, y1 = (blobs[:, 0] + blobs[:, 2]).max(), (blobs[:, 1] + blobs[:, 3]).max()
    pad = 0.12 * max(x1 - x0, y1 - y0)
    h, w = shape[:2]
    sx, sy = w / mask.shape[1], h / mask.shape[0]
    left, top = max(0, int((x0 - pad) * sx)), max(0, int((y0 - pad) * sy))
    right, bottom = min(w, int((x1 + pad) * sx)), min(h, int((y1 + pad) * sy))
    return left, top, right - left, bottom - top
