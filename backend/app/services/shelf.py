"""Writes to the shop's shelf, from the merchant app and from sales.

Every change goes to SQLite and to the live `INVENTORY` dict together, so the counter's
voice agent (which reads `INVENTORY` on every turn) sells a new product the moment it is saved.
"""

import asyncio
import json
import logging
import re

from app.core import db
from app.data.inventory import CORE_LANGS, INVENTORY, UNITS, Item, item_row
from app.services import catalog, llm, sarvam

log = logging.getLogger(__name__)

# SKU prefixes the seed catalogue uses; new categories get one made from their name.
_PREFIX = {
    "Vegetables": "VEG", "Fruits": "FRT", "Staples": "STP", "Dairy": "DRY", "Snacks": "SNK",
    "Beverages": "BEV", "Chocolates": "CHO", "Household": "HH", "Spices": "SPC",
}


class ShelfError(ValueError):
    pass


def new_sku(category: str) -> str:
    prefix = _PREFIX.get(category) or (re.sub(r"[^A-Z]", "", category.upper())[:3] or "ITM")
    taken = [int(m.group(1)) for sku in INVENTORY if (m := re.fullmatch(rf"{prefix}(\d+)", sku))]
    return f"{prefix}{(max(taken, default=0) + 1):03d}"


def _position(sku: str) -> int:
    keys = list(INVENTORY)
    return keys.index(sku) if sku in INVENTORY else len(keys)


def persist(item: Item) -> None:
    db.upsert_item(item_row(item, _position(item.sku)))


def persist_stock(item: Item) -> None:
    db.set_stock(item.sku, item.stock)


def _clean(fields: dict) -> dict:
    out = dict(fields)
    if "name" in out:
        out["name"] = re.sub(r"\s+", " ", str(out["name"] or "")).strip()
        if not out["name"]:
            raise ShelfError("Product name is required.")
    if "unit" in out and out["unit"] not in UNITS:
        raise ShelfError(f"Unit must be one of: {', '.join(UNITS)}.")
    for key in ("price", "stock"):
        if key in out:
            try:
                out[key] = max(0.0, round(float(out[key]), 2))
            except (TypeError, ValueError) as exc:
                raise ShelfError(f"{key.title()} must be a number.") from exc
    if "category" in out:
        out["category"] = (str(out["category"] or "").strip() or "Other").title()
    if "aliases" in out:
        out["aliases"] = list(dict.fromkeys(a.strip().lower() for a in out["aliases"] or [] if a and a.strip()))
    if "names" in out:
        out["names"] = {k: v.strip() for k, v in (out["names"] or {}).items() if v and v.strip()}
    for key in ("pack", "emoji", "image", "barcode"):
        if key in out:
            out[key] = str(out[key] or "").strip()
    return out


async def create(fields: dict) -> Item:
    f = _clean(fields)
    for key in ("name", "unit", "price"):
        if key not in f:
            raise ShelfError(f"{key.title()} is required.")
    category = f.get("category") or "Other"
    item = Item(
        sku=new_sku(category), name=f["name"], emoji=f.get("emoji") or "📦", category=category,
        unit=f["unit"], price=f["price"], stock=f.get("stock", 0.0), pack=f.get("pack", ""),
        names=f.get("names", {}), aliases=f.get("aliases", []), image=f.get("image", ""), barcode=f.get("barcode", ""),
    )
    await enrich(item)
    INVENTORY[item.sku] = item
    persist(item)
    return item


async def update(sku: str, fields: dict) -> Item:
    item = catalog.get(sku)
    if not item:
        raise ShelfError("No such product.")
    f = _clean({k: v for k, v in fields.items() if v is not None})
    renamed = "name" in f and f["name"] != item.name
    for key, value in f.items():
        if key == "names":
            item.names = {**item.names, **value}
        elif key == "aliases":
            item.aliases = list(dict.fromkeys([*value, *item.aliases]))
        else:
            setattr(item, key, value)
    if renamed:  # names in other languages described the old product
        item.names = f.get("names", {})
        catalog.forget(item.sku)
        await enrich(item)
    persist(item)
    return item


def adjust_stock(sku: str, delta: float) -> Item:
    item = catalog.get(sku)
    if not item:
        raise ShelfError("No such product.")
    item.stock = max(0.0, round(item.stock + float(delta), 2))
    persist_stock(item)
    return item


def remove(sku: str) -> None:
    item = catalog.get(sku)
    if not item:
        raise ShelfError("No such product.")
    INVENTORY.pop(item.sku, None)
    catalog.forget(item.sku)
    db.delete_item(item.sku)


# ---------------------------------------------------------------- names in every language

async def enrich(item: Item) -> None:
    """Fill the names customers will say: the product in each core language (Sarvam Translate)
    and romanised spellings (Sarvam LLM), so "rendu packet Lays" finds a product typed in English."""
    missing = [lang for lang in CORE_LANGS if lang not in item.names]
    tasks = [_translate_name(item.name, lang) for lang in missing]
    aliases_task = _romanised_aliases(item) if llm.enabled() and len(item.aliases) < 3 else None
    results = await asyncio.gather(*tasks, *([aliases_task] if aliases_task else []), return_exceptions=True)
    for lang, name in zip(missing, results[: len(missing)]):
        if isinstance(name, str) and name.strip() and name.strip().lower() != item.name.lower():
            item.names[lang] = name.strip()
    if aliases_task:
        extra = results[-1]
        if isinstance(extra, list):
            item.aliases = list(dict.fromkeys([*item.aliases, *extra]))
    if item.name.lower() not in item.aliases:
        item.aliases.append(item.name.lower())


async def _translate_name(name: str, lang: str) -> str:
    if not sarvam.enabled():
        return ""
    try:
        return await asyncio.wait_for(sarvam.translate(name, "en-IN", lang), timeout=12)
    except Exception as exc:
        log.info("name translation %s -> %s failed: %s", name, lang, exc)
        return ""


async def _romanised_aliases(item: Item) -> list[str]:
    prompt = (
        f'Product in an Indian kirana shop: "{item.name}"{f" ({item.pack})" if item.pack else ""}, category {item.category}.\n'
        "List up to 10 short words or phrases customers might SAY for it, written in plain Latin letters: "
        "the brand name, common short forms, and romanised Hindi, Tamil, Kannada, Telugu, Bengali and Marathi names "
        '(e.g. tomato -> "tamatar", "thakkali", "tomoto"). Lowercase. '
        'Reply as JSON: {"aliases": ["..."]}'
    )
    try:
        msg = await asyncio.wait_for(llm.chat([{"role": "user", "content": prompt}], temperature=0.2, json_mode=True), timeout=20)
        data = json.loads(msg.get("content") or "{}")
        return [str(a).strip().lower() for a in data.get("aliases", []) if str(a).strip()][:12]
    except Exception as exc:
        log.info("alias generation failed for %s: %s", item.name, exc)
        return []
