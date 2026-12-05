from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.meet import LiveKitWebhookAckResponse
from app.services.livekit_service import (
    LiveKitAdminAdapter,
    LiveKitTokenService,
    get_livekit_admin_adapter,
)
from app.services.meet_service import MeetRoomService

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.post("/livekit", response_model=LiveKitWebhookAckResponse)
async def receive_livekit_webhook(
    request: Request,
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    livekit_admin: LiveKitAdminAdapter = Depends(get_livekit_admin_adapter),
) -> LiveKitWebhookAckResponse:
    if not authorization or not authorization.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="En-tête Authorization requis pour valider le webhook LiveKit.",
        )

    raw_auth = authorization.strip()
    if raw_auth.lower().startswith("bearer "):
        raw_auth = raw_auth[7:].strip()
    if not raw_auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Jeton webhook LiveKit vide.",
        )

    raw_body = (await request.body()).decode("utf-8")
    event = LiveKitTokenService(settings).verify_webhook(raw_body, raw_auth)
    return MeetRoomService(db, settings, livekit_admin).sync_livekit_webhook_event(event)
