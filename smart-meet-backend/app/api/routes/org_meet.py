from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user, require_org_membership
from app.auth.interfaces import AuthenticatedUser, OrganizationMembership
from app.core.config import Settings, get_settings
from app.core.rate_limit import enforce_token_rate_limit
from app.db.models import MeetAccessRequest, MeetRoom
from app.db.session import get_db
from app.schemas.meet import (
    AccessRequestDecisionPayload,
    AccessRequestResponse,
    CreateAccessRequestPayload,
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
from app.services.livekit_service import LiveKitAdminAdapter, get_livekit_admin_adapter
from app.services.meet_service import MeetRoomService, _to_room_response
from app.services.rbac_service import can_view_org_room

router = APIRouter(prefix="/organizations/{org_id}/meet", tags=["SMART MEET Organization"])


@router.get("/rooms", response_model=list[MeetRoomResponse])
def list_org_rooms(
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetRoomResponse]:
    return MeetRoomService(db, settings).list_org_rooms(
        user=current_user,
        membership=membership,
    )


@router.post("/rooms", response_model=MeetRoomResponse, status_code=status.HTTP_201_CREATED)
def create_org_room(
    payload: CreateMeetRoomRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetRoomResponse:
    return MeetRoomService(db, settings).create_org_room(
        user=current_user,
        membership=membership,
        payload=payload,
    )


@router.get("/rooms/{room_id}", response_model=MeetRoomResponse)
def get_org_room_detail(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetRoomResponse:
    room = MeetRoomService(db, settings).get_org_room(
        user=current_user,
        membership=membership,
        room_id=room_id,
    )
    return _to_room_response(room)


@router.post("/rooms/{room_id}/token", response_model=MeetJoinTokenResponse)
def request_org_join_token(
    room_id: str,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MeetJoinTokenResponse:
    enforce_token_rate_limit(request, current_user.user_id, room_id)
    return MeetRoomService(db, settings).issue_org_join_token(
        user=current_user,
        membership=membership,
        room_id=room_id,
    )


@router.post(
    "/rooms/{room_id}/access-requests",
    response_model=AccessRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def request_org_room_access(
    room_id: str,
    payload: CreateAccessRequestPayload = CreateAccessRequestPayload(),
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AccessRequestResponse:
    return MeetRoomService(db, settings).request_room_access(
        user=current_user,
        membership=membership,
        room_id=room_id,
        payload=payload,
    )


@router.get("/rooms/{room_id}/access-requests", response_model=list[AccessRequestResponse])
def list_org_access_requests(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[AccessRequestResponse]:
    return MeetRoomService(db, settings).list_access_requests(
        user=current_user,
        membership=membership,
        room_id=room_id,
    )


@router.post(
    "/rooms/{room_id}/access-requests/{request_id}",
    response_model=AccessRequestResponse,
)
def decide_org_access_request(
    room_id: str,
    request_id: str,
    payload: AccessRequestDecisionPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AccessRequestResponse:
    return MeetRoomService(db, settings).decide_access_request(
        user=current_user,
        membership=membership,
        room_id=room_id,
        request_id=request_id,
        payload=payload,
    )


@router.post("/rooms/{room_id}/close", response_model=MeetRoomResponse)
async def close_org_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    livekit_admin: LiveKitAdminAdapter = Depends(get_livekit_admin_adapter),
) -> MeetRoomResponse:
    service = MeetRoomService(db, settings, livekit_admin)
    room = service.get_org_room(
        user=current_user,
        membership=membership,
        room_id=room_id,
        require_view_access=False,
    )
    return await service.close_room(room=room, user=current_user, membership=membership)


@router.get("/rooms/{room_id}/participants", response_model=list[MeetParticipantResponse])
def list_org_room_participants(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetParticipantResponse]:
    service = MeetRoomService(db, settings)
    room = service.get_org_room(
        user=current_user,
        membership=membership,
        room_id=room_id,
    )
    return service.list_participants(room=room)


@router.post("/rooms/{room_id}/participants/leave", response_model=MeetParticipantResponse)
async def leave_org_room(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    livekit_admin: LiveKitAdminAdapter = Depends(get_livekit_admin_adapter),
) -> MeetParticipantResponse:
    service = MeetRoomService(db, settings, livekit_admin)
    room = service.get_org_room(
        user=current_user,
        membership=membership,
        room_id=room_id,
        require_view_access=False,
    )
    return await service.leave_room(room=room, user=current_user)


@router.get("/rooms/{room_id}/events", response_model=list[MeetEventResponse])
def list_org_room_events(
    room_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetEventResponse]:
    service = MeetRoomService(db, settings)
    room = service.get_org_room(
        user=current_user,
        membership=membership,
        room_id=room_id,
    )
    return service.list_events(room=room)


@router.get("/history", response_model=list[MeetHistoryItemResponse])
def list_org_history(
    current_user: AuthenticatedUser = Depends(get_current_user),
    membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MeetHistoryItemResponse]:
    rooms = db.scalars(
        select(MeetRoom)
        .where(
            MeetRoom.scope == "organization",
            MeetRoom.organization_id == membership.organization_id,
        )
        .order_by(MeetRoom.created_at.desc())
    ).all()
    if not rooms:
        return []
    room_ids = [r.id for r in rooms]
    req_rows = db.scalars(
        select(MeetAccessRequest).where(
            MeetAccessRequest.room_id.in_(room_ids),
            MeetAccessRequest.requester_user_id == current_user.user_id,
        )
    ).all()
    reqs_by_room = {r.room_id: r for r in req_rows}
    visible = [
        r for r in rooms if can_view_org_room(r, current_user, membership, reqs_by_room.get(r.id))
    ]
    return MeetRoomService(db, settings).list_history(rooms=visible)


@router.post("/google", response_model=GoogleMeetExternalResponse)
async def create_org_google_meet_link(
    payload: CreateGoogleMeetExternalRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    _membership: OrganizationMembership = Depends(require_org_membership),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GoogleMeetExternalResponse:
    return await GoogleMeetExternalService(settings).create_external_meeting(
        db=db,
        user=current_user,
        payload=payload,
    )
