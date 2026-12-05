from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import dev_auth, health, org_meet, solo_meet, webhooks
from app.core.config import Settings


def build_api_router(settings: Settings) -> APIRouter:
    api_router = APIRouter()
    api_router.include_router(health.router)
    api_router.include_router(solo_meet.router)
    api_router.include_router(org_meet.router)
    api_router.include_router(webhooks.router)
    if settings.dev_auth_enabled:
        api_router.include_router(dev_auth.router)
    return api_router
