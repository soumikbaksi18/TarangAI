from fastapi import APIRouter

from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.data.inventory import CATEGORIES, INVENTORY
from app.services import cashfree, catalog

router = APIRouter(tags=["meta"])


@router.get("/status")
def status() -> dict:
    s = get_settings()
    return {
        "shop": {"name": s.shop_name, "city": s.shop_city, "merchant_lang": s.merchant_language},
        "integrations": {
            "sarvam": s.sarvam_enabled,
            "deepseek": s.deepseek_enabled,
            "cashfree": s.cashfree_enabled,
            "cashfree_env": s.cashfree_env,
            "cashfree_terminal": cashfree.terminal_status(),
        },
    }


@router.get("/languages")
def languages() -> list[dict]:
    return [
        {"code": lang.code, "name": lang.name, "native": lang.native, "greeting": lang.greeting, "labels": lang.labels}
        for lang in LANGUAGES.values()
    ]


@router.get("/inventory")
async def inventory(lang: str = "en-IN", q: str | None = None) -> dict:
    await catalog.ensure_language(lang)
    items = [i for i, _ in catalog.search(q, limit=20, min_score=0.6)] if q else list(INVENTORY.values())
    return {
        "categories": CATEGORIES,
        "items": [
            {
                "sku": i.sku,
                "name": i.name,
                "local_name": catalog.item_name(i, lang),
                "names": i.names,
                "aliases": i.aliases,
                "emoji": i.emoji,
                "category": i.category,
                "unit": i.unit,
                "unit_local": catalog.unit_name(i.unit, lang),
                "pack": i.pack,
                "price": i.price,
                "stock": i.stock,
                "in_stock": i.in_stock,
            }
            for i in items
        ],
    }
