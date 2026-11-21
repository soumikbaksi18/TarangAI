"""SQLite storage for what must outlive a restart: the merchant's profile and the inventory.

Counter sessions stay in memory. One small database file, one connection guarded by a lock:
writes are a few rows at a time (a product saved, stock after a sale), so this is plenty.
"""

import json
import sqlite3
import threading
import time
from pathlib import Path

from app.core.config import get_settings

_lock = threading.RLock()
_conn: sqlite3.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS merchant (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    updated_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
    sku TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    emoji TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    unit TEXT NOT NULL,
    price REAL NOT NULL,
    stock REAL NOT NULL,
    pack TEXT NOT NULL DEFAULT '',
    names TEXT NOT NULL DEFAULT '{}',
    aliases TEXT NOT NULL DEFAULT '[]',
    image TEXT NOT NULL DEFAULT '',
    barcode TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    updated_at REAL NOT NULL
);
"""

ITEM_COLUMNS = ("sku", "name", "emoji", "category", "unit", "price", "stock", "pack",
                "names", "aliases", "image", "barcode", "position")


def conn() -> sqlite3.Connection:
    global _conn
    with _lock:
        if _conn is None:
            path = Path(get_settings().database_path)
            path.parent.mkdir(parents=True, exist_ok=True)
            _conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
            _conn.row_factory = sqlite3.Row
            _conn.execute("PRAGMA journal_mode=WAL")
            _conn.executescript(SCHEMA)
        return _conn


# ---------------------------------------------------------------- items

def load_items() -> list[dict]:
    with _lock:
        rows = conn().execute("SELECT * FROM items ORDER BY position, rowid").fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["names"] = json.loads(d["names"] or "{}")
        d["aliases"] = json.loads(d["aliases"] or "[]")
        out.append(d)
    return out


def upsert_item(row: dict) -> None:
    values = {k: row.get(k) for k in ITEM_COLUMNS}
    values["names"] = json.dumps(values["names"] or {}, ensure_ascii=False)
    values["aliases"] = json.dumps(values["aliases"] or [], ensure_ascii=False)
    values["updated_at"] = time.time()
    cols = ", ".join(values)
    marks = ", ".join(f":{k}" for k in values)
    updates = ", ".join(f"{k}=excluded.{k}" for k in values if k != "sku")
    with _lock:
        conn().execute(f"INSERT INTO items ({cols}) VALUES ({marks}) ON CONFLICT(sku) DO UPDATE SET {updates}", values)


def upsert_items(rows: list[dict]) -> None:
    with _lock:
        c = conn()
        c.execute("BEGIN")
        try:
            for row in rows:
                upsert_item(row)
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise


def set_stock(sku: str, stock: float) -> None:
    with _lock:
        conn().execute("UPDATE items SET stock=?, updated_at=? WHERE sku=?", (stock, time.time(), sku))


def delete_item(sku: str) -> None:
    with _lock:
        conn().execute("DELETE FROM items WHERE sku=?", (sku,))


# ---------------------------------------------------------------- merchant

def load_merchant() -> dict | None:
    with _lock:
        row = conn().execute("SELECT data FROM merchant WHERE id=1").fetchone()
    return json.loads(row["data"]) if row else None


def save_merchant(data: dict) -> None:
    with _lock:
        conn().execute(
            "INSERT INTO merchant (id, data, updated_at) VALUES (1, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at",
            (json.dumps(data, ensure_ascii=False), time.time()),
        )


def delete_merchant() -> None:
    with _lock:
        conn().execute("DELETE FROM merchant WHERE id=1")
