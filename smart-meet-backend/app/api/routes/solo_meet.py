from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Request, status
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
    MeetEventResponse,
    MeetHistoryItemResponse,
    MeetJoinTokenResponse,
    MeetParticipantResponse,
    MeetRoomResponse,
)
from app.services.google_meet_service import GoogleMeetExternalService
from app.services.meet_service import MeetRoomService, _to_room_response

router = APIRouter(prefix="/me/meet", tags=["SMART MEET Solo"])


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
def close_solo_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetRoomResponse:
    service = MeetRoomService(db, settings)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return service.close_room(room=room, user=current_user, membership=None)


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
def leave_solo_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetParticipantResponse:
    service = MeetRoomService(db, settings)
    room = service.get_solo_room(user=current_user, room_id=room_id)
    return service.leave_room(room=room, user=current_user)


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


@router.post("/google", response_model=GoogleMeetExternalResponse)
async def create_solo_google_meet_link(
    payload: CreateGoogleMeetExternalRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    x_google_access_token: str | None = Header(default=None, alias="X-Google-Access-Token"),
) -> GoogleMeetExternalResponse:
    return await GoogleMeetExternalService(settings).create_external_meeting(
        payload=payload,
        google_access_token=x_google_access_token,
    )
