"""The merchant behind the counter: who they are, and their Cashfree terminal.

Onboarding takes Cashfree's Create Terminal payload as-is, plus two things TarangAI needs
(the shop's city and the language the shopkeeper speaks). The details are saved first, then
the terminal is registered with Cashfree; if that fails the merchant can retry, and the shop
keeps working on the default UPI QR in the meantime. Once registered, every payment QR is
raised on that terminal.
"""

import copy
import logging
import re
import time

from app.core import db
from app.core.config import get_settings
from app.core.languages import LANGUAGES
from app.services import cashfree

log = logging.getLogger(__name__)

TERMINAL_TYPES = ("STOREFRONT", "AGENT")

_cache: dict | None = None
_loaded = False


class OnboardingError(ValueError):
    pass


def profile() -> dict | None:
    global _cache, _loaded
    if not _loaded:
        _cache = db.load_merchant()
        _loaded = True
    return _cache


def _save(data: dict) -> None:
    global _cache, _loaded
    db.save_merchant(data)
    _cache, _loaded = data, True


def onboarded() -> bool:
    return profile() is not None


# ---------------------------------------------------------------- what the rest of the app reads

def shop_name() -> str:
    p = profile()
    return (p and p["terminal"]["terminal_name"]) or get_settings().shop_name


def shop_city() -> str:
    p = profile()
    return (p and p.get("shop_city")) or get_settings().shop_city


def merchant_lang() -> str:
    p = profile()
    lang = p and p.get("merchant_lang")
    return lang if lang in LANGUAGES else get_settings().merchant_language


def cf_terminal_id() -> int | None:
    """The Cashfree terminal to raise QRs on: the onboarded one, else CASHFREE_TERMINAL_ID."""
    p = profile()
    cf_id = p and p.get("cashfree", {}).get("cf_terminal_id")
    if cf_id:
        try:
            return int(cf_id)
        except (TypeError, ValueError):
            pass
    return get_settings().cashfree_terminal


def public_profile() -> dict | None:
    p = profile()
    return copy.deepcopy(p) if p else None


# ---------------------------------------------------------------- onboarding

def normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise OnboardingError("Enter a 10-digit Indian mobile number.")
    return digits


def build_terminal(fields: dict) -> dict:
    """Validate and shape the Create Terminal payload."""
    terminal_id = (fields.get("terminal_id") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{3,50}", terminal_id):
        raise OnboardingError("Terminal ID: 3 to 50 letters, numbers, - or _.")
    name = (fields.get("terminal_name") or "").strip()
    if len(name) < 2:
        raise OnboardingError("Enter the store name.")
    email = (fields.get("terminal_email") or "").strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[A-Za-z]{2,}", email):
        raise OnboardingError("Enter a valid email address.")
    ttype = (fields.get("terminal_type") or "STOREFRONT").strip().upper()
    if ttype not in TERMINAL_TYPES:
        raise OnboardingError("Terminal type must be STOREFRONT or AGENT.")
    address = (fields.get("terminal_address") or "").strip()
    if len(address) < 3:
        raise OnboardingError("Enter the store address.")
    operator = ((fields.get("terminal_meta") or {}).get("terminal_operator") or "").strip()
    if len(operator) < 2:
        raise OnboardingError("Enter the operator's name.")
    return {
        "terminal_id": terminal_id,
        "terminal_name": name,
        "terminal_email": email,
        "terminal_meta": {"terminal_operator": operator},
        "terminal_type": ttype,
        "terminal_phone_no": normalize_phone(fields.get("terminal_phone_no") or ""),
        "terminal_note": (fields.get("terminal_note") or "").strip(),
        "terminal_address": address,
    }


async def onboard(terminal_fields: dict, shop_city: str | None, merchant_lang: str | None) -> dict:
    terminal = build_terminal(terminal_fields)
    lang = merchant_lang if merchant_lang in LANGUAGES else get_settings().merchant_language
    previous = profile() or {}
    data = {
        "terminal": terminal,
        "shop_city": (shop_city or "").strip() or _city_from_address(terminal["terminal_address"]),
        "merchant_lang": lang,
        "cashfree": previous.get("cashfree", {}),
        "onboarded_at": previous.get("onboarded_at") or time.time(),
        "updated_at": time.time(),
    }
    same_terminal = (previous.get("terminal") or {}).get("terminal_id") == terminal["terminal_id"]
    if not (same_terminal and data["cashfree"].get("cf_terminal_id")):
        data["cashfree"] = {}  # a new or never-registered terminal: register it below
    _save(data)
    if not data["cashfree"].get("cf_terminal_id"):
        await register_terminal()
    return public_profile()  # type: ignore[return-value]


async def register_terminal() -> dict:
    """Create the terminal on Cashfree (or adopt it if it already exists there)."""
    data = profile()
    if not data:
        raise OnboardingError("Finish onboarding first.")
    terminal = data["terminal"]
    if not cashfree.enabled():
        data["cashfree"] = {"status": "demo", "error": "Cashfree keys are not set, so payments run in demo mode."}
        _save(data)
        return data["cashfree"]
    try:
        res = await cashfree.create_terminal(terminal)
        data["cashfree"] = _terminal_record(res, "registered")
    except cashfree.CashfreeError as exc:
        existing = await _find_existing(terminal)
        if existing:
            data["cashfree"] = _terminal_record(existing, "linked")
        else:
            log.warning("Cashfree terminal registration failed: %s", exc)
            data["cashfree"] = {"status": "failed", "error": _friendly(str(exc)), "tried_at": time.time()}
    if data["cashfree"].get("cf_terminal_id"):
        cashfree.reset_terminal_state()
    _save(data)
    return data["cashfree"]


async def _find_existing(terminal: dict) -> dict | None:
    """A terminal with this phone may already exist (a re-onboard, or registered elsewhere)."""
    try:
        res = await cashfree.get_terminal(terminal["terminal_phone_no"])
    except cashfree.CashfreeError:
        return None
    if isinstance(res, list):
        res = next((t for t in res if t.get("terminal_id") == terminal["terminal_id"]), res[0] if res else None)
    return res if isinstance(res, dict) and res.get("cf_terminal_id") else None


def _terminal_record(res: dict, how: str) -> dict:
    return {
        "status": how,
        "cf_terminal_id": res.get("cf_terminal_id"),
        "terminal_status": res.get("terminal_status"),
        "added_on": res.get("added_on"),
        "registered_at": time.time(),
        "error": None,
    }


def _friendly(message: str) -> str:
    msg = re.sub(r"^\w+ /\S+ failed \d+: ", "", message)
    return msg[:240]


def _city_from_address(address: str) -> str:
    parts = [re.sub(r"[\s-]*\d{6}\b", "", p).strip() for p in address.split(",")]
    parts = [p for p in parts if p and not p.isdigit()]
    return parts[-1] if parts else address.strip()


def reset() -> None:
    """Forget the merchant (used by tests and the 'start over' button)."""
    global _cache, _loaded
    db.delete_merchant()
    _cache, _loaded = None, True
