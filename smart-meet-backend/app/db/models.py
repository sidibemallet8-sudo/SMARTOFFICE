from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, new_uuid_str, utc_now

JSONVariant = JSON().with_variant(JSONB(), "postgresql")


class MeetRoom(Base, TimestampMixin):
    __tablename__ = "meet_rooms"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    workspace_key: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    scope: Mapped[str] = mapped_column(String(24), nullable=False)  # 'solo' | 'organization'
    organization_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    host_user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    host_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    room_type: Mapped[str] = mapped_column(String(20), nullable=False, default="instant")
    scheduled_for: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    security_level: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="private_invite",
    )
    department_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    invited_member_ids: Mapped[list[str]] = mapped_column(
        JSONVariant,
        nullable=False,
        default=list,
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ready", index=True)
    engine_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="livekit")
    sfu_provider: Mapped[str] = mapped_column(String(24), nullable=False, default="livekit")
    sfu_room_name: Mapped[str] = mapped_column(String(140), nullable=False, unique=True)
    external_meet_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    participants: Mapped[list[MeetParticipant]] = relationship(
        back_populates="room",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    access_requests: Mapped[list[MeetAccessRequest]] = relationship(
        back_populates="room",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    sessions: Mapped[list[MeetSession]] = relationship(
        back_populates="room",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    events: Mapped[list[MeetEvent]] = relationship(
        back_populates="room",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        CheckConstraint("scope IN ('solo', 'organization')", name="ck_meet_rooms_scope"),
        CheckConstraint("room_type IN ('instant', 'scheduled')", name="ck_meet_rooms_type"),
        CheckConstraint(
            "security_level IN ('private_invite', 'host_approval', 'department_only', 'directors_only')",
            name="ck_meet_rooms_security_level",
        ),
        CheckConstraint("status IN ('scheduled', 'ready', 'ended')", name="ck_meet_rooms_status"),
        CheckConstraint("engine_mode IN ('livekit', 'google_meet')", name="ck_meet_rooms_engine"),
        CheckConstraint(
            "sfu_provider IN ('livekit', 'mediasoup', 'jitsi', 'unconfigured')",
            name="ck_meet_rooms_sfu_provider",
        ),
        Index("ix_meet_rooms_org_status", "organization_id", "status"),
        Index("ix_meet_rooms_host_scope", "host_user_id", "scope"),
    )


class MeetParticipant(Base, TimestampMixin):
    __tablename__ = "meet_participants"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    room_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meet_rooms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    org_role: Mapped[str | None] = mapped_column(String(40), nullable=True)
    participant_role: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="participant",
    )
    livekit_identity: Mapped[str] = mapped_column(String(160), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    room: Mapped[MeetRoom] = relationship(back_populates="participants")

    __table_args__ = (
        CheckConstraint(
            "participant_role IN ('host', 'moderator', 'participant', 'guest')",
            name="ck_meet_participants_role",
        ),
        UniqueConstraint("room_id", "user_id", name="uq_meet_participants_room_user"),
        UniqueConstraint("room_id", "livekit_identity", name="uq_meet_participants_room_identity"),
    )


class MeetAccessRequest(Base, TimestampMixin):
    __tablename__ = "meet_access_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    room_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meet_rooms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    requester_user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    requester_name: Mapped[str] = mapped_column(String(160), nullable=False)
    requester_role: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    decided_by_user_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    decision_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    room: Mapped[MeetRoom] = relationship(back_populates="access_requests")

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_meet_access_requests_status",
        ),
        UniqueConstraint(
            "room_id",
            "requester_user_id",
            name="uq_meet_access_requests_room_requester",
        ),
        Index("ix_meet_access_requests_room_status", "room_id", "status"),
    )


class MeetSession(Base, TimestampMixin):
    __tablename__ = "meet_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    room_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meet_rooms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sfu_room_name: Mapped[str] = mapped_column(String(140), nullable=False)
    provider: Mapped[str] = mapped_column(String(24), nullable=False, default="livekit")
    started_by_user_id: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active", index=True)
    peak_participants: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant,
        nullable=False,
        default=dict,
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    room: Mapped[MeetRoom] = relationship(back_populates="sessions")
    events: Mapped[list[MeetEvent]] = relationship(back_populates="session")

    __table_args__ = (
        CheckConstraint("status IN ('active', 'ended')", name="ck_meet_sessions_status"),
        Index("ix_meet_sessions_room_status", "room_id", "status"),
    )


class MeetEvent(Base):
    __tablename__ = "meet_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    room_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meet_rooms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("meet_sessions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    actor_user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    webhook_event_id: Mapped[str | None] = mapped_column(String(160), nullable=True, unique=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant,
        nullable=False,
        default=dict,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )

    room: Mapped[MeetRoom] = relationship(back_populates="events")
    session: Mapped[MeetSession | None] = relationship(back_populates="events")


class MeetOAuthState(Base):
    __tablename__ = "meet_oauth_states"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    state_token: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(24), nullable=False, default="google")
    code_verifier: Mapped[str] = mapped_column(String(160), nullable=False)
    return_to: Mapped[str | None] = mapped_column(String(512), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint("provider IN ('google')", name="ck_meet_oauth_states_provider"),
    )


class MeetOAuthConnection(Base, TimestampMixin):
    __tablename__ = "meet_oauth_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid_str)
    user_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    provider: Mapped[str] = mapped_column(String(24), nullable=False, default="google")
    provider_email: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    scopes_json: Mapped[list[str]] = mapped_column(
        JSONVariant,
        nullable=False,
        default=list,
    )
    access_token_encrypted: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    refresh_token_encrypted: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="connected", index=True)
    connected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint("provider IN ('google')", name="ck_meet_oauth_conn_provider"),
        CheckConstraint(
            "status IN ('connected', 'disconnected', 'token_expired')",
            name="ck_meet_oauth_conn_status",
        ),
        UniqueConstraint("user_id", "provider", name="uq_meet_oauth_conn_user_provider"),
    )
