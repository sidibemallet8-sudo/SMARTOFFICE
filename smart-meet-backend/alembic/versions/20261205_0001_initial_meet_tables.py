"""Initial SMART MEET tables

Revision ID: 20261205_0001
Revises:
Create Date: 2026-12-05 05:20:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "20261205_0001"
down_revision = None
branch_labels = None
depends_on = None


def _json_type() -> sa.JSON:
    return sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    op.create_table(
        "meet_rooms",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("workspace_key", sa.String(length=160), nullable=False),
        sa.Column("scope", sa.String(length=24), nullable=False),
        sa.Column("organization_id", sa.String(length=120), nullable=True),
        sa.Column("host_user_id", sa.String(length=120), nullable=False),
        sa.Column("host_name", sa.String(length=160), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("room_type", sa.String(length=20), nullable=False),
        sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=True),
        sa.Column("security_level", sa.String(length=32), nullable=False),
        sa.Column("department_id", sa.String(length=120), nullable=True),
        sa.Column("invited_member_ids", _json_type(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("engine_mode", sa.String(length=24), nullable=False),
        sa.Column("sfu_provider", sa.String(length=24), nullable=False),
        sa.Column("sfu_room_name", sa.String(length=140), nullable=False),
        sa.Column("external_meet_url", sa.String(length=512), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("scope IN ('solo', 'organization')", name="ck_meet_rooms_scope"),
        sa.CheckConstraint("room_type IN ('instant', 'scheduled')", name="ck_meet_rooms_type"),
        sa.CheckConstraint(
            "security_level IN ('private_invite', 'host_approval', 'department_only', 'directors_only')",
            name="ck_meet_rooms_security_level",
        ),
        sa.CheckConstraint("status IN ('scheduled', 'ready', 'ended')", name="ck_meet_rooms_status"),
        sa.CheckConstraint("engine_mode IN ('livekit', 'google_meet')", name="ck_meet_rooms_engine"),
        sa.CheckConstraint(
            "sfu_provider IN ('livekit', 'mediasoup', 'jitsi', 'unconfigured')",
            name="ck_meet_rooms_sfu_provider",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("sfu_room_name"),
    )
    op.create_index("ix_meet_rooms_workspace_key", "meet_rooms", ["workspace_key"], unique=False)
    op.create_index("ix_meet_rooms_organization_id", "meet_rooms", ["organization_id"], unique=False)
    op.create_index("ix_meet_rooms_host_user_id", "meet_rooms", ["host_user_id"], unique=False)
    op.create_index("ix_meet_rooms_status", "meet_rooms", ["status"], unique=False)
    op.create_index("ix_meet_rooms_org_status", "meet_rooms", ["organization_id", "status"], unique=False)
    op.create_index("ix_meet_rooms_host_scope", "meet_rooms", ["host_user_id", "scope"], unique=False)

    op.create_table(
        "meet_participants",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("room_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=120), nullable=False),
        sa.Column("display_name", sa.String(length=160), nullable=False),
        sa.Column("org_role", sa.String(length=40), nullable=True),
        sa.Column("participant_role", sa.String(length=24), nullable=False),
        sa.Column("livekit_identity", sa.String(length=160), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("left_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "participant_role IN ('host', 'moderator', 'participant', 'guest')",
            name="ck_meet_participants_role",
        ),
        sa.ForeignKeyConstraint(["room_id"], ["meet_rooms.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("room_id", "user_id", name="uq_meet_participants_room_user"),
        sa.UniqueConstraint(
            "room_id", "livekit_identity", name="uq_meet_participants_room_identity"
        ),
    )
    op.create_index("ix_meet_participants_room_id", "meet_participants", ["room_id"], unique=False)
    op.create_index("ix_meet_participants_user_id", "meet_participants", ["user_id"], unique=False)

    op.create_table(
        "meet_access_requests",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("room_id", sa.String(length=36), nullable=False),
        sa.Column("requester_user_id", sa.String(length=120), nullable=False),
        sa.Column("requester_name", sa.String(length=160), nullable=False),
        sa.Column("requester_role", sa.String(length=40), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("decided_by_user_id", sa.String(length=120), nullable=True),
        sa.Column("decision_reason", sa.String(length=300), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_meet_access_requests_status",
        ),
        sa.ForeignKeyConstraint(["room_id"], ["meet_rooms.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "room_id",
            "requester_user_id",
            name="uq_meet_access_requests_room_requester",
        ),
    )
    op.create_index("ix_meet_access_requests_room_id", "meet_access_requests", ["room_id"], unique=False)
    op.create_index(
        "ix_meet_access_requests_requester_user_id",
        "meet_access_requests",
        ["requester_user_id"],
        unique=False,
    )
    op.create_index("ix_meet_access_requests_status", "meet_access_requests", ["status"], unique=False)
    op.create_index(
        "ix_meet_access_requests_room_status",
        "meet_access_requests",
        ["room_id", "status"],
        unique=False,
    )

    op.create_table(
        "meet_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("room_id", sa.String(length=36), nullable=False),
        sa.Column("sfu_room_name", sa.String(length=140), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("started_by_user_id", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("peak_participants", sa.Integer(), nullable=False),
        sa.Column("metadata_json", _json_type(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("status IN ('active', 'ended')", name="ck_meet_sessions_status"),
        sa.ForeignKeyConstraint(["room_id"], ["meet_rooms.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_meet_sessions_room_id", "meet_sessions", ["room_id"], unique=False)
    op.create_index("ix_meet_sessions_status", "meet_sessions", ["status"], unique=False)
    op.create_index("ix_meet_sessions_room_status", "meet_sessions", ["room_id", "status"], unique=False)

    op.create_table(
        "meet_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("room_id", sa.String(length=36), nullable=False),
        sa.Column("session_id", sa.String(length=36), nullable=True),
        sa.Column("actor_user_id", sa.String(length=120), nullable=False),
        sa.Column("event_type", sa.String(length=48), nullable=False),
        sa.Column("payload_json", _json_type(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["room_id"], ["meet_rooms.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_id"], ["meet_sessions.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_meet_events_room_id", "meet_events", ["room_id"], unique=False)
    op.create_index("ix_meet_events_session_id", "meet_events", ["session_id"], unique=False)
    op.create_index("ix_meet_events_actor_user_id", "meet_events", ["actor_user_id"], unique=False)
    op.create_index("ix_meet_events_event_type", "meet_events", ["event_type"], unique=False)
    op.create_index("ix_meet_events_created_at", "meet_events", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("meet_events")
    op.drop_table("meet_sessions")
    op.drop_table("meet_access_requests")
    op.drop_table("meet_participants")
    op.drop_table("meet_rooms")
