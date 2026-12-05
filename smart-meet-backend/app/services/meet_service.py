from __future__ import annotations

import logging
import uuid

from fastapi import status
from livekit import api as livekit_api
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.interfaces import AuthenticatedUser, OrganizationMembership
from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.db.base import utc_now
from app.db.models import (
    MeetAccessRequest,
    MeetEvent,
    MeetParticipant,
    MeetRoom,
    MeetSession,
)
from app.schemas.meet import (
    AccessRequestDecisionPayload,
    AccessRequestResponse,
    CreateAccessRequestPayload,
    CreateMeetRoomRequest,
    LiveKitWebhookAckResponse,
    MeetEventResponse,
    MeetHistoryItemResponse,
    MeetJoinTokenResponse,
    MeetParticipantResponse,
    MeetRoomResponse,
)
from app.services.livekit_service import (
    LiveKitAdminAdapter,
    LiveKitSdkAdminAdapter,
    LiveKitSyncResult,
    LiveKitTokenService,
    build_participant_identity,
)
from app.services.rbac_service import (
    assert_can_close_room,
    assert_can_create_org_room,
    assert_can_join_room,
    assert_can_manage_access_requests,
    can_view_org_room,
    resolve_participant_role,
)

logger = logging.getLogger("smart_meet.service")


def _to_room_response(room: MeetRoom) -> MeetRoomResponse:
    return MeetRoomResponse(
        id=room.id,
        workspaceKey=room.workspace_key,
        title=room.title,
        type=room.room_type,  # type: ignore[arg-type]
        scheduledFor=room.scheduled_for,
        securityLevel=room.security_level,  # type: ignore[arg-type]
        departmentId=room.department_id,
        hostId=room.host_user_id,
        hostName=room.host_name,
        invitedMemberIds=list(room.invited_member_ids or []),
        status=room.status,  # type: ignore[arg-type]
        createdAt=room.created_at,
        endedAt=room.ended_at,
        engineMode=room.engine_mode,  # type: ignore[arg-type]
        externalMeetUrl=room.external_meet_url,
        sfuProvider=room.sfu_provider,  # type: ignore[arg-type]
        sfuRoomName=room.sfu_room_name,
    )


def _to_access_request_response(req: MeetAccessRequest) -> AccessRequestResponse:
    return AccessRequestResponse(
        id=req.id,
        roomId=req.room_id,
        requesterId=req.requester_user_id,
        requesterName=req.requester_name,
        requesterRole=req.requester_role,  # type: ignore[arg-type]
        requestedAt=req.requested_at,
        status=req.status,  # type: ignore[arg-type]
    )


def _to_participant_response(p: MeetParticipant) -> MeetParticipantResponse:
    return MeetParticipantResponse(
        id=p.id,
        roomId=p.room_id,
        userId=p.user_id,
        displayName=p.display_name,
        orgRole=p.org_role,  # type: ignore[arg-type]
        participantRole=p.participant_role,  # type: ignore[arg-type]
        livekitIdentity=p.livekit_identity,
        isActive=p.is_active,
        joinedAt=p.joined_at,
        leftAt=p.left_at,
    )


def _to_event_response(ev: MeetEvent) -> MeetEventResponse:
    return MeetEventResponse(
        id=ev.id,
        roomId=ev.room_id,
        sessionId=ev.session_id,
        actorUserId=ev.actor_user_id,
        eventType=ev.event_type,
        payload=dict(ev.payload_json or {}),
        createdAt=ev.created_at,
    )


class MeetRoomService:
    def __init__(
        self,
        db: Session,
        settings: Settings,
        livekit_admin: LiveKitAdminAdapter | None = None,
    ) -> None:
        self._db = db
        self._settings = settings
        self._livekit = LiveKitTokenService(settings)
        self._livekit_admin = livekit_admin or LiveKitSdkAdminAdapter(settings)

    def _record_event(
        self,
        *,
        room_id: str,
        actor_user_id: str,
        event_type: str,
        session_id: str | None = None,
        webhook_event_id: str | None = None,
        payload: dict | None = None,
    ) -> None:
        ev = MeetEvent(
            room_id=room_id,
            session_id=session_id,
            actor_user_id=actor_user_id,
            event_type=event_type,
            webhook_event_id=webhook_event_id,
            payload_json=payload or {},
        )
        self._db.add(ev)

    def _sfu_provider_for_engine(self, engine_mode: str) -> str:
        if engine_mode != "livekit":
            return "unconfigured"
        return "livekit" if self._settings.livekit_configured else "unconfigured"

    def _create_room_record(
        self,
        *,
        scope: str,
        workspace_key: str,
        organization_id: str | None,
        user: AuthenticatedUser,
        membership: OrganizationMembership | None,
        payload: CreateMeetRoomRequest,
    ) -> MeetRoomResponse:
        if payload.type == "scheduled" and payload.scheduledFor is None:
            raise SmartMeetError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Une date/heure (scheduledFor) est requise pour une réunion planifiée.",
            )

        sfu_room_name = f"sm_{scope}_{uuid.uuid4().hex[:16]}"
        room_status = "scheduled" if payload.type == "scheduled" else "ready"
        room = MeetRoom(
            workspace_key=workspace_key,
            scope=scope,
            organization_id=organization_id,
            host_user_id=user.user_id,
            host_name=user.display_name,
            title=payload.title,
            room_type=payload.type,
            scheduled_for=payload.scheduledFor,
            security_level=payload.securityLevel,
            department_id=payload.departmentId or (membership.department_id if membership else None),
            invited_member_ids=list(payload.invitedMemberIds),
            status=room_status,
            engine_mode=payload.engineMode,
            sfu_provider=self._sfu_provider_for_engine(payload.engineMode),
            sfu_room_name=sfu_room_name,
            external_meet_url=payload.externalMeetUrl if payload.engineMode == "google_meet" else None,
        )
        self._db.add(room)
        self._db.flush()

        host_participant = MeetParticipant(
            room_id=room.id,
            user_id=user.user_id,
            display_name=user.display_name,
            org_role=membership.role if membership else None,
            participant_role="host",
            livekit_identity=build_participant_identity(user.user_id),
            is_active=False,
        )
        self._db.add(host_participant)
        self._record_event(
            room_id=room.id,
            actor_user_id=user.user_id,
            event_type="room_created",
            payload={
                "scope": scope,
                "engineMode": payload.engineMode,
                "securityLevel": payload.securityLevel,
            },
        )
        self._db.commit()
        self._db.refresh(room)

        logger.info(
            "Meet room created",
            extra={"user_id": user.user_id, "org_id": organization_id, "room_id": room.id},
        )
        return _to_room_response(room)

    def create_solo_room(
        self,
        *,
        user: AuthenticatedUser,
        payload: CreateMeetRoomRequest,
    ) -> MeetRoomResponse:
        return self._create_room_record(
            scope="solo",
            workspace_key=f"personal:{user.user_id}",
            organization_id=None,
            user=user,
            membership=None,
            payload=payload,
        )

    def list_solo_rooms(self, *, user: AuthenticatedUser) -> list[MeetRoomResponse]:
        stmt = (
            select(MeetRoom)
            .where(
                MeetRoom.scope == "solo",
                MeetRoom.host_user_id == user.user_id,
            )
            .order_by(MeetRoom.created_at.desc())
        )
        rooms = self._db.scalars(stmt).all()
        return [_to_room_response(r) for r in rooms]

    def get_solo_room(self, *, user: AuthenticatedUser, room_id: str) -> MeetRoom:
        room = self._db.get(MeetRoom, room_id)
        if room is None or room.scope != "solo":
            raise SmartMeetError(status.HTTP_404_NOT_FOUND, "Salle personnelle introuvable.")
        if room.host_user_id != user.user_id:
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Accès refusé à cette salle personnelle.",
            )
        return room

    def create_org_room(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        payload: CreateMeetRoomRequest,
    ) -> MeetRoomResponse:
        assert_can_create_org_room(membership, payload.securityLevel)
        return self._create_room_record(
            scope="organization",
            workspace_key=f"org:{membership.organization_id}",
            organization_id=membership.organization_id,
            user=user,
            membership=membership,
            payload=payload,
        )

    def list_org_rooms(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
    ) -> list[MeetRoomResponse]:
        stmt = (
            select(MeetRoom)
            .where(
                MeetRoom.scope == "organization",
                MeetRoom.organization_id == membership.organization_id,
            )
            .order_by(MeetRoom.created_at.desc())
        )
        rooms = self._db.scalars(stmt).all()
        if not rooms:
            return []

        room_ids = [r.id for r in rooms]
        req_stmt = select(MeetAccessRequest).where(
            MeetAccessRequest.room_id.in_(room_ids),
            MeetAccessRequest.requester_user_id == user.user_id,
        )
        requests_by_room = {r.room_id: r for r in self._db.scalars(req_stmt).all()}

        visible = [
            r
            for r in rooms
            if can_view_org_room(r, user, membership, requests_by_room.get(r.id))
        ]
        return [_to_room_response(r) for r in visible]

    def get_org_room(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        room_id: str,
        require_view_access: bool = True,
    ) -> MeetRoom:
        room = self._db.get(MeetRoom, room_id)
        if (
            room is None
            or room.scope != "organization"
            or room.organization_id != membership.organization_id
        ):
            raise SmartMeetError(
                status.HTTP_404_NOT_FOUND,
                "Salle organisationnelle introuvable.",
            )
        if require_view_access:
            access_req = self._get_user_access_request(room.id, user.user_id)
            if not can_view_org_room(room, user, membership, access_req):
                raise SmartMeetError(
                    status.HTTP_403_FORBIDDEN,
                    "Accès refusé à cette salle selon sa politique de sécurité.",
                )
        return room

    def _get_user_access_request(
        self,
        room_id: str,
        user_id: str,
    ) -> MeetAccessRequest | None:
        stmt = select(MeetAccessRequest).where(
            MeetAccessRequest.room_id == room_id,
            MeetAccessRequest.requester_user_id == user_id,
        )
        return self._db.scalar(stmt)

    def _issue_token_for_room(
        self,
        *,
        room: MeetRoom,
        user: AuthenticatedUser,
        membership: OrganizationMembership | None,
    ) -> MeetJoinTokenResponse:
        access_req = (
            self._get_user_access_request(room.id, user.user_id)
            if room.scope == "organization"
            else None
        )
        assert_can_join_room(room, user, membership, access_req)

        participant_role = resolve_participant_role(room, user, membership)
        token_response = self._livekit.create_join_token(
            sfu_room_name=room.sfu_room_name,
            user_id=user.user_id,
            display_name=user.display_name,
            participant_role=participant_role,
            org_role=membership.role if membership else None,
        )

        now = utc_now()
        if room.status == "scheduled":
            room.status = "ready"

        participant = self._db.scalar(
            select(MeetParticipant).where(
                MeetParticipant.room_id == room.id,
                MeetParticipant.user_id == user.user_id,
            )
        )
        identity = build_participant_identity(user.user_id)
        if participant is None:
            participant = MeetParticipant(
                room_id=room.id,
                user_id=user.user_id,
                display_name=user.display_name,
                org_role=membership.role if membership else None,
                participant_role=participant_role,
                livekit_identity=identity,
                is_active=True,
                joined_at=now,
                left_at=None,
            )
            self._db.add(participant)
        else:
            participant.display_name = user.display_name
            participant.org_role = membership.role if membership else None
            participant.participant_role = participant_role
            participant.livekit_identity = identity
            participant.is_active = True
            participant.joined_at = participant.joined_at or now
            participant.left_at = None
        self._db.flush()

        active_count = self._db.scalar(
            select(func.count(MeetParticipant.id)).where(
                MeetParticipant.room_id == room.id,
                MeetParticipant.is_active.is_(True),
            )
        ) or 1

        active_session = self._db.scalar(
            select(MeetSession).where(
                MeetSession.room_id == room.id,
                MeetSession.status == "active",
            )
        )
        if active_session is None:
            active_session = MeetSession(
                room_id=room.id,
                sfu_room_name=room.sfu_room_name,
                provider="livekit",
                started_by_user_id=user.user_id,
                status="active",
                peak_participants=int(active_count),
                metadata_json={"scope": room.scope},
                started_at=now,
            )
            self._db.add(active_session)
            self._db.flush()
        else:
            active_session.peak_participants = max(
                active_session.peak_participants, int(active_count)
            )

        self._record_event(
            room_id=room.id,
            session_id=active_session.id,
            actor_user_id=user.user_id,
            event_type="token_issued",
            payload={"participantRole": participant_role, "livekitIdentity": identity},
        )
        self._db.commit()

        logger.info(
            "LiveKit token issued",
            extra={
                "user_id": user.user_id,
                "org_id": room.organization_id,
                "room_id": room.id,
                "event_type": "token_issued",
            },
        )
        return token_response

    def issue_solo_join_token(
        self,
        *,
        user: AuthenticatedUser,
        room_id: str,
    ) -> MeetJoinTokenResponse:
        room = self.get_solo_room(user=user, room_id=room_id)
        return self._issue_token_for_room(room=room, user=user, membership=None)

    def issue_org_join_token(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        room_id: str,
    ) -> MeetJoinTokenResponse:
        room = self.get_org_room(
            user=user,
            membership=membership,
            room_id=room_id,
            require_view_access=False,
        )
        return self._issue_token_for_room(room=room, user=user, membership=membership)

    def request_room_access(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        room_id: str,
        payload: CreateAccessRequestPayload,
    ) -> AccessRequestResponse:
        room = self.get_org_room(
            user=user,
            membership=membership,
            room_id=room_id,
            require_view_access=False,
        )
        if room.status == "ended":
            raise SmartMeetError(status.HTTP_409_CONFLICT, "Cette salle est déjà clôturée.")
        if room.host_user_id == user.user_id:
            raise SmartMeetError(
                status.HTTP_400_BAD_REQUEST,
                "L'hôte dispose déjà d'un accès complet à sa salle.",
            )
        if room.security_level == "directors_only" and membership.role not in {"owner", "admin", "director"}:
            raise SmartMeetError(
                status.HTTP_403_FORBIDDEN,
                "Les salles réservées à la direction n'acceptent pas de demande d'accès externe à la direction.",
            )

        existing = self._get_user_access_request(room.id, user.user_id)
        if existing is not None:
            if existing.status == "rejected":
                raise SmartMeetError(
                    status.HTTP_403_FORBIDDEN,
                    "Votre demande d'accès précédente a été refusée par l'organisateur.",
                )
            return _to_access_request_response(existing)

        req = MeetAccessRequest(
            room_id=room.id,
            requester_user_id=user.user_id,
            requester_name=user.display_name,
            requester_role=membership.role,
            status="pending",
            decision_reason=payload.reason,
        )
        self._db.add(req)
        self._record_event(
            room_id=room.id,
            actor_user_id=user.user_id,
            event_type="access_requested",
            payload={"requesterRole": membership.role},
        )
        self._db.commit()
        self._db.refresh(req)
        return _to_access_request_response(req)

    def list_access_requests(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        room_id: str,
    ) -> list[AccessRequestResponse]:
        room = self.get_org_room(
            user=user,
            membership=membership,
            room_id=room_id,
            require_view_access=False,
        )
        assert_can_manage_access_requests(room, user, membership)
        stmt = (
            select(MeetAccessRequest)
            .where(MeetAccessRequest.room_id == room.id)
            .order_by(MeetAccessRequest.requested_at.desc())
        )
        rows = self._db.scalars(stmt).all()
        return [_to_access_request_response(r) for r in rows]

    def decide_access_request(
        self,
        *,
        user: AuthenticatedUser,
        membership: OrganizationMembership,
        room_id: str,
        request_id: str,
        payload: AccessRequestDecisionPayload,
    ) -> AccessRequestResponse:
        room = self.get_org_room(
            user=user,
            membership=membership,
            room_id=room_id,
            require_view_access=False,
        )
        assert_can_manage_access_requests(room, user, membership)

        req = self._db.get(MeetAccessRequest, request_id)
        if req is None or req.room_id != room.id:
            raise SmartMeetError(
                status.HTTP_404_NOT_FOUND,
                "Demande d'accès introuvable pour cette salle.",
            )

        req.status = payload.decision
        req.decided_by_user_id = user.user_id
        req.decision_reason = payload.reason
        req.decided_at = utc_now()

        self._record_event(
            room_id=room.id,
            actor_user_id=user.user_id,
            event_type=f"access_{payload.decision}",
            payload={
                "requestId": req.id,
                "requesterUserId": req.requester_user_id,
            },
        )
        self._db.commit()
        self._db.refresh(req)
        return _to_access_request_response(req)

    async def close_room(
        self,
        *,
        room: MeetRoom,
        user: AuthenticatedUser,
        membership: OrganizationMembership | None,
    ) -> MeetRoomResponse:
        assert_can_close_room(room, user, membership)
        if room.status == "ended":
            return _to_room_response(room)

        sync_result: LiveKitSyncResult | None = None
        if room.engine_mode == "livekit":
            sync_result = await self._livekit_admin.delete_room(room.sfu_room_name)

        now = utc_now()
        room.status = "ended"
        room.ended_at = now

        active_sessions = self._db.scalars(
            select(MeetSession).where(
                MeetSession.room_id == room.id,
                MeetSession.status == "active",
            )
        ).all()
        for session_row in active_sessions:
            session_row.status = "ended"
            session_row.ended_at = now

        active_participants = self._db.scalars(
            select(MeetParticipant).where(
                MeetParticipant.room_id == room.id,
                MeetParticipant.is_active.is_(True),
            )
        ).all()
        for participant in active_participants:
            participant.is_active = False
            participant.left_at = now

        self._record_event(
            room_id=room.id,
            actor_user_id=user.user_id,
            event_type="room_closed",
            payload={
                "livekitSynced": sync_result.synced if sync_result else False,
                "livekitAlreadyAbsent": sync_result.already_absent if sync_result else False,
                "livekitDetail": sync_result.detail if sync_result else "not_livekit",
            },
        )
        self._db.commit()
        self._db.refresh(room)
        return _to_room_response(room)

    async def leave_room(
        self,
        *,
        room: MeetRoom,
        user: AuthenticatedUser,
    ) -> MeetParticipantResponse:
        participant = self._db.scalar(
            select(MeetParticipant).where(
                MeetParticipant.room_id == room.id,
                MeetParticipant.user_id == user.user_id,
            )
        )
        if participant is None:
            raise SmartMeetError(
                status.HTTP_404_NOT_FOUND,
                "Participant non enregistré dans cette salle.",
            )

        sync_result: LiveKitSyncResult | None = None
        if room.engine_mode == "livekit" and participant.is_active:
            sync_result = await self._livekit_admin.remove_participant(
                room.sfu_room_name,
                participant.livekit_identity,
            )

        participant.is_active = False
        participant.left_at = utc_now()
        self._record_event(
            room_id=room.id,
            actor_user_id=user.user_id,
            event_type="participant_left",
            payload={
                "livekitIdentity": participant.livekit_identity,
                "livekitSynced": sync_result.synced if sync_result else False,
                "livekitAlreadyAbsent": sync_result.already_absent if sync_result else False,
                "livekitDetail": sync_result.detail if sync_result else "not_active_or_not_livekit",
            },
        )
        self._db.commit()
        self._db.refresh(participant)
        return _to_participant_response(participant)

    def sync_livekit_webhook_event(
        self,
        event: livekit_api.WebhookEvent,
    ) -> LiveKitWebhookAckResponse:
        event_id = (event.id or "").strip() or None
        event_name = (event.event or "").strip()
        sfu_room_name = (event.room.name or "").strip() if event.HasField("room") else None

        if event_id:
            existing = self._db.scalar(
                select(MeetEvent).where(MeetEvent.webhook_event_id == event_id)
            )
            if existing is not None:
                return LiveKitWebhookAckResponse(
                    status="duplicate",
                    event=event_name or "unknown",
                    roomName=sfu_room_name,
                )

        if not sfu_room_name:
            return LiveKitWebhookAckResponse(
                status="ignored",
                event=event_name or "unknown",
                roomName=None,
            )

        room = self._db.scalar(
            select(MeetRoom).where(MeetRoom.sfu_room_name == sfu_room_name)
        )
        if room is None:
            return LiveKitWebhookAckResponse(
                status="ignored",
                event=event_name or "unknown",
                roomName=sfu_room_name,
            )

        now = utc_now()
        participant_identity = (
            (event.participant.identity or "").strip()
            if event.HasField("participant")
            else ""
        )
        actor_id = participant_identity or "livekit_sfu"
        active_session = self._db.scalar(
            select(MeetSession).where(
                MeetSession.room_id == room.id,
                MeetSession.status == "active",
            )
        )

        if event_name == "room_started":
            if room.status == "scheduled":
                room.status = "ready"
            if active_session is None:
                active_session = MeetSession(
                    room_id=room.id,
                    sfu_room_name=room.sfu_room_name,
                    provider="livekit",
                    started_by_user_id=room.host_user_id,
                    status="active",
                    peak_participants=1,
                    metadata_json={"scope": room.scope, "source": "livekit_webhook"},
                    started_at=now,
                )
                self._db.add(active_session)
                self._db.flush()
            self._record_event(
                room_id=room.id,
                session_id=active_session.id,
                actor_user_id=actor_id,
                event_type="sfu_room_started",
                webhook_event_id=event_id,
                payload={"sfuRoomName": sfu_room_name},
            )
            self._db.commit()
            return LiveKitWebhookAckResponse(
                status="processed",
                event=event_name,
                roomName=sfu_room_name,
            )

        if event_name == "room_finished":
            if active_session is not None:
                active_session.status = "ended"
                active_session.ended_at = now
            remaining_active = self._db.scalars(
                select(MeetParticipant).where(
                    MeetParticipant.room_id == room.id,
                    MeetParticipant.is_active.is_(True),
                )
            ).all()
            for part in remaining_active:
                part.is_active = False
                part.left_at = now
            self._record_event(
                room_id=room.id,
                session_id=active_session.id if active_session else None,
                actor_user_id=actor_id,
                event_type="sfu_room_finished",
                webhook_event_id=event_id,
                payload={"sfuRoomName": sfu_room_name},
            )
            self._db.commit()
            return LiveKitWebhookAckResponse(
                status="processed",
                event=event_name,
                roomName=sfu_room_name,
            )

        if event_name == "participant_joined" and participant_identity:
            participant = self._db.scalar(
                select(MeetParticipant).where(
                    MeetParticipant.room_id == room.id,
                    MeetParticipant.livekit_identity == participant_identity,
                )
            )
            if participant is not None:
                participant.is_active = True
                participant.joined_at = participant.joined_at or now
                participant.left_at = None
                self._db.flush()
                if active_session is not None:
                    active_count = self._db.scalar(
                        select(func.count(MeetParticipant.id)).where(
                            MeetParticipant.room_id == room.id,
                            MeetParticipant.is_active.is_(True),
                        )
                    ) or 1
                    active_session.peak_participants = max(
                        active_session.peak_participants,
                        int(active_count),
                    )
            self._record_event(
                room_id=room.id,
                session_id=active_session.id if active_session else None,
                actor_user_id=actor_id,
                event_type="sfu_participant_joined",
                webhook_event_id=event_id,
                payload={"livekitIdentity": participant_identity},
            )
            self._db.commit()
            return LiveKitWebhookAckResponse(
                status="processed",
                event=event_name,
                roomName=sfu_room_name,
            )

        if event_name == "participant_left" and participant_identity:
            participant = self._db.scalar(
                select(MeetParticipant).where(
                    MeetParticipant.room_id == room.id,
                    MeetParticipant.livekit_identity == participant_identity,
                )
            )
            if participant is not None:
                participant.is_active = False
                participant.left_at = now
            self._record_event(
                room_id=room.id,
                session_id=active_session.id if active_session else None,
                actor_user_id=actor_id,
                event_type="sfu_participant_left",
                webhook_event_id=event_id,
                payload={"livekitIdentity": participant_identity},
            )
            self._db.commit()
            return LiveKitWebhookAckResponse(
                status="processed",
                event=event_name,
                roomName=sfu_room_name,
            )

        if event_name in {"track_published", "track_unpublished"}:
            self._record_event(
                room_id=room.id,
                session_id=active_session.id if active_session else None,
                actor_user_id=actor_id,
                event_type=f"sfu_{event_name}",
                webhook_event_id=event_id,
                payload={"livekitIdentity": participant_identity},
            )
            self._db.commit()
            return LiveKitWebhookAckResponse(
                status="processed",
                event=event_name,
                roomName=sfu_room_name,
            )

        return LiveKitWebhookAckResponse(
            status="ignored",
            event=event_name or "unknown",
            roomName=sfu_room_name,
        )

    def list_participants(self, *, room: MeetRoom) -> list[MeetParticipantResponse]:
        stmt = (
            select(MeetParticipant)
            .where(MeetParticipant.room_id == room.id)
            .order_by(MeetParticipant.created_at.asc())
        )
        return [_to_participant_response(p) for p in self._db.scalars(stmt).all()]

    def list_events(self, *, room: MeetRoom) -> list[MeetEventResponse]:
        stmt = (
            select(MeetEvent)
            .where(MeetEvent.room_id == room.id)
            .order_by(MeetEvent.created_at.asc())
        )
        return [_to_event_response(e) for e in self._db.scalars(stmt).all()]

    def list_history(
        self,
        *,
        rooms: list[MeetRoom],
    ) -> list[MeetHistoryItemResponse]:
        if not rooms:
            return []

        room_ids = [r.id for r in rooms]
        sessions = self._db.scalars(
            select(MeetSession).where(MeetSession.room_id.in_(room_ids))
        ).all()
        participants = self._db.scalars(
            select(MeetParticipant).where(MeetParticipant.room_id.in_(room_ids))
        ).all()

        sessions_by_room: dict[str, list[MeetSession]] = {}
        for s in sessions:
            sessions_by_room.setdefault(s.room_id, []).append(s)

        participants_count: dict[str, int] = {}
        for p in participants:
            participants_count[p.room_id] = participants_count.get(p.room_id, 0) + 1

        history: list[MeetHistoryItemResponse] = []
        for room in rooms:
            room_sessions = sessions_by_room.get(room.id, [])
            ended_dates = [s.ended_at for s in room_sessions if s.ended_at is not None]
            history.append(
                MeetHistoryItemResponse(
                    room=_to_room_response(room),
                    sessionsCount=len(room_sessions),
                    participantsCount=participants_count.get(room.id, 0),
                    lastSessionEndedAt=max(ended_dates) if ended_dates else room.ended_at,
                )
            )
        return history
