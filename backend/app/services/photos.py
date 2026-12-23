"""Product photos on disk, served from /uploads."""

import uuid
from pathlib import Path

from app.core.config import get_settings

IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def save(data: bytes, mime: str) -> str:
    folder = Path(get_settings().uploads_dir)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{IMAGE_TYPES[mime]}"
    (folder / name).write_bytes(data)
    return f"/uploads/{name}"
