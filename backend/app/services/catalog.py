"""Inventory lookup: fuzzy search across every name of every item, and localisation."""

import asyncio
import logging
import re
import unicodedata
from difflib import SequenceMatcher

from app.data.inventory import CORE_LANGS, FRACTIONAL_UNITS, INVENTORY, UNIT_NAMES, Item

log = logging.getLogger(__name__)

# Names translated at runtime for languages we did not hand-write: {(sku, lang): name}
_translated_names: dict[tuple[str, str], str] = {}
_lang_locks: dict[str, asyncio.Lock] = {}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).lower()
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _search_terms(item: Item) -> list[str]:
    terms = [item.name, item.sku, *item.aliases, *item.names.values()]
    terms += [n for (sku, _), n in _translated_names.items() if sku == item.sku]
    return [normalize(t) for t in terms if t]


def _score(query: str, term: str) -> float:
    if not query or not term:
        return 0.0
    if query == term:
        return 1.0
    q_tokens, t_tokens = set(query.split()), set(term.split())
    if len(term) >= 3 and (f" {term} " in f" {query} "):
        return 0.92  # the full name appears inside the query ("2 kilo tamatar dena")
    if len(query) >= 3 and (f" {query} " in f" {term} "):
        return 0.88  # the query is a word of the name ("dal" -> "toor dal")
    ratio = SequenceMatcher(None, query, term).ratio()
    token_best = 0.0
    for qt in q_tokens:
        if len(qt) < 3:
            continue
        for tt in t_tokens:
            if len(tt) < 3:
                continue
            token_best = max(token_best, SequenceMatcher(None, qt, tt).ratio() * 0.9)
    return max(ratio, token_best)


def search(query: str, limit: int = 5, min_score: float = 0.62) -> list[tuple[Item, float]]:
    q = normalize(query)
    if not q:
        return []
    scored = []
    for item in INVENTORY.values():
        best = max((_score(q, t) for t in _search_terms(item)), default=0.0)
        if best >= min_score:
            scored.append((item, round(best, 3)))
    scored.sort(key=lambda x: x[1], reverse=True)
    return scored[:limit]


def forget(sku: str) -> None:
    """Drop cached runtime translations of an item (after it is renamed or removed)."""
    for key in [k for k in _translated_names if k[0] == sku]:
        del _translated_names[key]


def get(sku: str) -> Item | None:
    return INVENTORY.get((sku or "").strip().upper())


# ---------------------------------------------------------------- localisation

def item_name(item: Item, lang: str | None) -> str:
    if not lang or lang == "en-IN":
        return item.name
    if lang in item.names:
        return item.names[lang]
    return _translated_names.get((item.sku, lang), item.name)


def unit_name(unit: str, lang: str | None) -> str:
    table = UNIT_NAMES.get(unit, {})
    return table.get(lang or "en-IN") or table.get("en-IN") or unit


def fmt_number(q: float) -> str:
    return f"{q:g}"


def qty_label(qty: float, unit: str, lang: str | None) -> str:
    if unit == "kg" and 0 < qty < 1:
        return f"{round(qty * 1000)} {unit_name('g', lang)}"
    return f"{fmt_number(qty)} {unit_name(unit, lang)}"


def is_fractional(unit: str) -> bool:
    return unit in FRACTIONAL_UNITS


async def ensure_language(lang: str | None) -> None:
    """Fill item names for a language we have no hand-written names for (via Sarvam)."""
    from app.services import sarvam  # local import: avoid cycle at module load

    if not lang or lang == "en-IN" or lang in CORE_LANGS or not sarvam.enabled():
        return
    if all((sku, lang) in _translated_names for sku in INVENTORY):
        return
    lock = _lang_locks.setdefault(lang, asyncio.Lock())
    async with lock:
        missing = [i for i in INVENTORY.values() if (i.sku, lang) not in _translated_names]
        sem = asyncio.Semaphore(8)

        async def one(item: Item) -> None:
            async with sem:
                try:
                    _translated_names[(item.sku, lang)] = await sarvam.translate(item.name, "en-IN", lang)
                except Exception as exc:  # keep English on failure
                    log.warning("name translation failed for %s/%s: %s", item.sku, lang, exc)

        await asyncio.gather(*(one(i) for i in missing))


def catalogue_for_prompt() -> str:
    """Compact catalogue for the LLM system prompt."""
    lines = []
    for it in INVENTORY.values():
        other = ", ".join(dict.fromkeys([*it.names.values(), *it.aliases[:6]]))
        stock = f"{fmt_number(it.stock)} in stock" if it.in_stock else "OUT OF STOCK"
        pack = f" ({it.pack})" if it.pack else ""
        lines.append(f"{it.sku} | {it.name}{pack} | ₹{fmt_number(it.price)} per {it.unit} | {stock} | aka: {other}")
    return "\n".join(lines)
