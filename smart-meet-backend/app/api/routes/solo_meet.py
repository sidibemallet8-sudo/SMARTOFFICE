from __future__ import annotations

from urllib.parse import urlencode, urlparse, urlunparse, parse_qsl

from fastapi import APIRouter, Depends, Header, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.interfaces import AuthenticatedUser
from app.core.config import Settings, get_settings
from app.core.rate_limit import enforce_token_rate_limit
from app.db.models import MeetRoom
from app.db.session import get_db
from app.schemas.meet import (
    CreateGoogleMeetExternalRequest,
    CreateMeetRoomRequest,
    GoogleMeetExternalResponse,
    GoogleOAuthStartResponse,
    GoogleOAuthStatusResponse,
    MeetEventResponse,
    MeetHistoryItemResponse,
    MeetJoinTokenResponse,
    MeetParticipantResponse,
    MeetRoomResponse,
)
from app.services.google_meet_service import GoogleMeetExternalService
from app.services.livekit_service import LiveKitAdminAdapter, get_livekit_admin_adapter
from app.services.meet_service import MeetRoomService, _to_room_response

router = APIRouter(prefix="/me/meet", tags=["SMART MEET Solo"])


def _append_query_params(base_url: str, extra: dict[str, str]) -> str:
    parsed = urlparse(base_url)
    query = dict(parse_qsl(parsed.query))
    query.update(extra)
    return urlunparse(parsed._replace(query=urlencode(query)))


@router.get("/rooms", response_model=list[MeetRoomResponse])
def list_solo_rooms(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetRoomResponse]:
    return MeetRoomService(db, settings).list_solo_rooms(user=current_user)


@router.post("/rooms", response_model=MeetRoomResponse, status_code=status.HTTP_201_CREATED)
def create_solo_room(
    payload: CreateMeetRoomRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetRoomResponse:
    return MeetRoomService(db, settings).create_solo_room(user=current_user, payload=payload)


@router.get("/rooms/{room_id}", response_model=MeetRoomResponse)
def get_solo_room_detail(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetRoomResponse:
    room = MeetRoomService(db, settings).get_solo_room(user=current_user, room_id=room_id)
    return _to_room_response(room)


@router.post("/rooms/{room_id}/token", response_model=MeetJoinTokenResponse)
def request_solo_join_token(
    room_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetJoinTokenResponse:
    enforce_token_rate_limit(request, current_user.user_id, room_id)
    return MeetRoomService(db, settings).issue_solo_join_token(
        user=current_user,
        room_id=room_id,
    )


@router.post("/rooms/{room_id}/close", response_model=MeetRoomResponse)
async def close_solo_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    livekit_admin: LiveKitAdminAdapter = Depends(get_livekit_admin_adapter),
) -> MeetRoomResponse:
    service = MeetRoomService(db, settings, livekit_admin)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return await service.close_room(room=room, user=current_user, membership=None)


@router.get("/rooms/{room_id}/participants", response_model=list[MeetParticipantResponse])
def list_solo_room_participants(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetParticipantResponse]:
    service = MeetRoomService(db, settings)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return service.list_participants(room=room)


@router.post("/rooms/{room_id}/participants/leave", response_model=MeetParticipantResponse)
async def leave_solo_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    livekit_admin: LiveKitAdminAdapter = Depends(get_livekit_admin_adapter),
) -> MeetParticipantResponse:
    service = MeetRoomService(db, settings, livekit_admin)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return await service.leave_room(room=room, user=current_user)


@router.get("/rooms/{room_id}/events", response_model=list[MeetEventResponse])
def list_solo_room_events(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetEventResponse]:
    service = MeetRoomService(db, settings)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return service.list_events(room=room)


@router.get("/history", response_model=list[MeetHistoryItemResponse])
def list_solo_history(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetHistoryItemResponse]:
    rooms = db.scalars(
        select(MeetRoom)
        .where(MeetRoom.scope == "solo", MeetRoom.host_user_id == current_user.user_id)
        .order_by(MeetRoom.created_at.desc())
    ).all()
    return MeetRoomService(db, settings).list_history(rooms=list(rooms))


@router.get("/oauth/google/start", response_model=GoogleOAuthStartResponse)
def start_google_oauth(
    return_to: str | None = Query(default=None, alias="returnTo"),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GoogleOAuthStartResponse:
    return GoogleMeetExternalService(settings).start_oauth_flow(
        db=db,
        user=current_user,
        return_to=return_to,
    )


@router.get("/oauth/google/callback", response_model=GoogleOAuthStatusResponse)
async def google_oauth_callback(
    state: str | None = Query(default=None),
    code: str | None = Query(default=None),
    error: str | None = Query(default=None),
    response_format: str = Query(default="auto", alias="format"),
    accept: str = Header(default="", alias="Accept"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    status_payload, return_to = await GoogleMeetExternalService(settings).handle_oauth_callback(
        db=db,
        state=state,
        code=code,
        error=error,
    )
    if response_format == "json" or "application/json" in accept.lower():
        return status_payload

    redirect_target = _append_query_params(
        return_to,
        {"provider": "google", "oauth_status": "connected"},
    )
    return RedirectResponse(url=redirect_target, status_code=status.HTTP_302_FOUND)


@router.get("/oauth/google/status", response_model=GoogleOAuthStatusResponse)
def get_google_oauth_status(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GoogleOAuthStatusResponse:
    return GoogleMeetExternalService(settings).get_oauth_status(db=db, user=current_user)


@router.delete("/oauth/google", response_model=GoogleOAuthStatusResponse)
def disconnect_google_oauth(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GoogleOAuthStatusResponse:
    return GoogleMeetExternalService(settings).disconnect_oauth(db=db, user=current_user)


@router.post("/google", response_model=GoogleMeetExternalResponse)
async def create_solo_google_meet_link(
    payload: CreateGoogleMeetExternalRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GoogleMeetExternalResponse:
    return await GoogleMeetExternalService(settings).create_external_meeting(
        db=db,
        user=current_user,
        payload=payload,
    )
