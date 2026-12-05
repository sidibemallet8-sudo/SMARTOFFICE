from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator

UserRole = Literal[
    "owner",
    "admin",
    "director",
    "manager",
    "project_lead",
    "employee",
    "external",
]
SmartMeetSecurityLevel = Literal[
    "private_invite",
    "host_approval",
    "department_only",
    "directors_only",
]
SmartMeetRoomType = Literal["instant", "scheduled"]
SmartMeetEngineMode = Literal["livekit", "google_meet"]
SmartMeetRoomStatus = Literal["scheduled", "ready", "ended"]
SfuProvider = Literal["livekit", "mediasoup", "jitsi", "unconfigured"]
AccessRequestStatus = Literal["pending", "approved", "rejected"]
ParticipantRole = Literal["host", "moderator", "participant", "guest"]


def validate_google_meet_url(raw_url: str | None) -> str | None:
    if raw_url is None:
        return None
    clean = raw_url.strip()
    if not clean:
        return None
    parsed = urlparse(clean)
    if (
        parsed.scheme != "https"
        or (parsed.hostname or "").lower() != "meet.google.com"
        or len(parsed.path.strip("/")) == 0
    ):
        raise ValueError(
            "Le lien Google Meet externe doit utiliser HTTPS sur meet.google.com (ex: https://meet.google.com/abc-defg-hij)."
        )
    return clean


class CamelModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, from_attributes=True)


class CreateMeetRoomRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    type: SmartMeetRoomType = "instant"
    scheduledFor: datetime | None = None
    securityLevel: SmartMeetSecurityLevel = "private_invite"
    departmentId: str | None = Field(default=None, max_length=120)
    invitedMemberIds: list[str] = Field(default_factory=list, max_length=200)
    engineMode: SmartMeetEngineMode = "livekit"
    externalMeetUrl: str | None = Field(default=None, max_length=512)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Le titre de la réunion ne peut pas être vide.")
        return clean

    @field_validator("invitedMemberIds")
    @classmethod
    def clean_invited_ids(cls, value: list[str]) -> list[str]:
        seen: set[str] = set()
        result: list[str] = []
        for item in value:
            clean = item.strip()
            if clean and clean not in seen:
                seen.add(clean)
                result.append(clean)
        return result

    @field_validator("externalMeetUrl")
    @classmethod
    def check_google_meet_url(cls, value: str | None) -> str | None:
        return validate_google_meet_url(value)


class MeetRoomResponse(CamelModel):
    id: str
    workspaceKey: str
    title: str
    type: SmartMeetRoomType
    scheduledFor: datetime | None = None
    securityLevel: SmartMeetSecurityLevel
    departmentId: str | None = None
    hostId: str
    hostName: str
    invitedMemberIds: list[str]
    status: SmartMeetRoomStatus
    createdAt: datetime
    endedAt: datetime | None = None
    engineMode: SmartMeetEngineMode = "livekit"
    externalMeetUrl: str | None = None
    sfuProvider: SfuProvider = "livekit"
    sfuRoomName: str


class MeetJoinTokenResponse(CamelModel):
    provider: Literal["livekit", "mediasoup", "jitsi"] = "livekit"
    signalingUrl: str
    roomName: str
    participantToken: str
    expiresAt: datetime


class AccessRequestResponse(CamelModel):
    id: str
    roomId: str
    requesterId: str
    requesterName: str
    requesterRole: UserRole | None = None
    requestedAt: datetime
    status: AccessRequestStatus


class CreateAccessRequestPayload(CamelModel):
    reason: str | None = Field(default=None, max_length=300)


class AccessRequestDecisionPayload(CamelModel):
    decision: Literal["approved", "rejected"]
    reason: str | None = Field(default=None, max_length=300)


class CreateGoogleMeetExternalRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    scheduledFor: datetime | None = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise ValueError("Le titre de la réunion Google Meet est requis.")
        return clean


class GoogleMeetExternalResponse(CamelModel):
    meetUrl: str
    calendarEventId: str | None = None
    createdAt: datetime


class MeetParticipantResponse(CamelModel):
    id: str
    roomId: str
    userId: str
    displayName: str
    orgRole: UserRole | None = None
    participantRole: ParticipantRole
    livekitIdentity: str
    isActive: bool
    joinedAt: datetime | None = None
    leftAt: datetime | None = None


class MeetSessionResponse(CamelModel):
    id: str
    roomId: str
    sfuRoomName: str
    provider: str
    startedByUserId: str
    status: Literal["active", "ended"]
    peakParticipants: int
    startedAt: datetime
    endedAt: datetime | None = None


class MeetEventResponse(CamelModel):
    id: str
    roomId: str
    sessionId: str | None = None
    actorUserId: str
    eventType: str
    payload: dict[str, Any] = Field(default_factory=dict)
    createdAt: datetime


class MeetHistoryItemResponse(CamelModel):
    room: MeetRoomResponse
    sessionsCount: int
    participantsCount: int
    lastSessionEndedAt: datetime | None = None


class HealthResponse(CamelModel):
    status: Literal["ok", "degraded"]
    service: str
    environment: str
    authMode: str
    livekitConfigured: bool
    googleCalendarApiEnabled: bool
    signalingUrl: str | None = None
    timestamp: datetime


class DevTokenOrganizationClaim(CamelModel):
    id: str = Field(min_length=1, max_length=120)
    role: UserRole = "employee"
    departmentId: str | None = Field(default=None, max_length=120)


class DevTokenIssueRequest(CamelModel):
    userId: str = Field(min_length=1, max_length=120)
    displayName: str = Field(min_length=1, max_length=160)
    email: str | None = Field(default=None, max_length=255)
    organizations: list[DevTokenOrganizationClaim] = Field(default_factory=list)


class DevTokenIssueResponse(CamelModel):
    accessToken: str
    tokenType: Literal["bearer"] = "bearer"
    expiresAt: datetime


class GoogleOAuthStartResponse(CamelModel):
    provider: Literal["google"] = "google"
    authorizationUrl: str
    state: str
    redirectUri: str
    scopes: list[str]
    expiresAt: datetime


class GoogleOAuthStatusResponse(CamelModel):
    provider: Literal["google"] = "google"
    connected: bool
    status: Literal["connected", "disconnected", "token_expired"]
    email: str | None = None
    scopes: list[str] = Field(default_factory=list)
    expiresAt: datetime | None = None
    oauthConfigured: bool


class LiveKitWebhookAckResponse(CamelModel):
    status: Literal["processed", "duplicate", "ignored"]
    event: str
    roomName: str | None = None

