from fastapi import APIRouter

from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.data.inventory import INVENTORY, categories
from app.services import cashfree, catalog, merchant
from app.services.serialize import item_dict

router = APIRouter(tags=["meta"])


@router.get("/status")
def status() -> dict:
    s = get_settings()
    return {
        "shop": {"name": merchant.shop_name(), "city": merchant.shop_city(), "merchant_lang": merchant.merchant_lang(),
                 "onboarded": merchant.onboarded()},
        "integrations": {
            "sarvam": s.sarvam_enabled,
            "llm": s.sarvam_enabled,
            "llm_model": s.sarvam_llm_model,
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
    return {"categories": categories(), "items": [item_dict(i, lang) for i in items]}
