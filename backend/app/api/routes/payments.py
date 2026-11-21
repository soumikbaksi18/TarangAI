import json
import logging
from urllib.parse import parse_qs

from fastapi import APIRouter, HTTPException, Request

from app.services import cashfree, orders, store

log = logging.getLogger(__name__)
router = APIRouter(prefix="/payments", tags=["payments"])


@router.post("/webhook")
async def cashfree_webhook(request: Request) -> dict:
    raw = await request.body()
    timestamp = request.headers.get("x-webhook-timestamp", "")
    signature = request.headers.get("x-webhook-signature", "")
    if cashfree.enabled() and not cashfree.verify_signature(raw, timestamp, signature):
        raise HTTPException(401, "Bad signature")

    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:  # docs mention form-encoded deliveries too
        form = {k: v[0] for k, v in parse_qs(raw.decode()).items()}
        payload = {"data": form}

    # PAYMENT_SUCCESS_WEBHOOK / PAYMENT_FAILED_WEBHOOK / PAYMENT_USER_DROPPED_WEBHOOK
    data = payload.get("data") or {}
    order_id = (data.get("order") or {}).get("order_id")
    payment = data.get("payment") or {}
    status = payment.get("payment_status")
    log.info("cashfree webhook type=%s order=%s payment=%s status=%s",
             payload.get("type"), order_id, payment.get("cf_payment_id"), status)
    session = store.find_by_order(order_id) if order_id else None
    if session and session.payment and status == "SUCCESS":
        async with session.lock:
            await orders.mark_paid(session)
    return {"ok": True}
