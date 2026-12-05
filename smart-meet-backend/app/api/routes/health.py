from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.base import utc_now
from app.db.session import check_database_health, get_db
from app.schemas.meet import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/", response_model=HealthResponse)
def root_status(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
        authMode=settings.auth_mode,
        livekitConfigured=settings.livekit_configured,
        googleCalendarApiEnabled=settings.google_calendar_api_enabled,
        signalingUrl=settings.livekit_url or None,
        timestamp=utc_now(),
    )


@router.get("/health", response_model=HealthResponse)
def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
        authMode=settings.auth_mode,
        livekitConfigured=settings.livekit_configured,
        googleCalendarApiEnabled=settings.google_calendar_api_enabled,
        signalingUrl=settings.livekit_url or None,
        timestamp=utc_now(),
    )


@router.get("/health/database")
def database_health(db: Session = Depends(get_db)) -> dict[str, object]:
    healthy = check_database_health(db)
    return {
        "status": "ok" if healthy else "degraded",
        "database": "connected" if healthy else "unavailable",
        "timestamp": utc_now().isoformat(),
    }
