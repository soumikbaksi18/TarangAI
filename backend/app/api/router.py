from fastapi import APIRouter

from app.api.routes import health, merchant, meta, payments, sessions

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(meta.router)
api_router.include_router(sessions.router)
api_router.include_router(payments.router)
api_router.include_router(merchant.router)
