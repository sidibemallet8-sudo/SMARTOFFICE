"""Add server-side Google OAuth tables and LiveKit webhook event deduplication

Revision ID: 20261205_0002
Revises: 20261205_0001
Create Date: 2026-12-05 06:20:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "20261205_0002"
down_revision = "20261205_0001"
branch_labels = None
depends_on = None


def _json_type() -> sa.JSON:
    return sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    with op.batch_alter_table("meet_events") as batch_op:
        batch_op.add_column(sa.Column("webhook_event_id", sa.String(length=160), nullable=True))
        batch_op.create_unique_constraint("uq_meet_events_webhook_event_id", ["webhook_event_id"])

    op.create_table(
        "meet_oauth_states",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("state_token", sa.String(length=128), nullable=False),
        sa.Column("user_id", sa.String(length=120), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("code_verifier", sa.String(length=160), nullable=False),
        sa.Column("return_to", sa.String(length=512), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("provider IN ('google')", name="ck_meet_oauth_states_provider"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("state_token"),
    )
    op.create_index("ix_meet_oauth_states_state_token", "meet_oauth_states", ["state_token"], unique=False)
    op.create_index("ix_meet_oauth_states_user_id", "meet_oauth_states", ["user_id"], unique=False)

    op.create_table(
        "meet_oauth_connections",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=120), nullable=False),
        sa.Column("provider", sa.String(length=24), nullable=False),
        sa.Column("provider_email", sa.String(length=255), nullable=False),
        sa.Column("scopes_json", _json_type(), nullable=False),
        sa.Column("access_token_encrypted", sa.LargeBinary(), nullable=False),
        sa.Column("refresh_token_encrypted", sa.LargeBinary(), nullable=True),
        sa.Column("token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("provider IN ('google')", name="ck_meet_oauth_conn_provider"),
        sa.CheckConstraint(
            "status IN ('connected', 'disconnected', 'token_expired')",
            name="ck_meet_oauth_conn_status",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "provider", name="uq_meet_oauth_conn_user_provider"),
    )
    op.create_index("ix_meet_oauth_connections_user_id", "meet_oauth_connections", ["user_id"], unique=False)
    op.create_index("ix_meet_oauth_connections_status", "meet_oauth_connections", ["status"], unique=False)


def downgrade() -> None:
    op.drop_table("meet_oauth_connections")
    op.drop_table("meet_oauth_states")
    with op.batch_alter_table("meet_events") as batch_op:
        batch_op.drop_constraint("uq_meet_events_webhook_event_id", type_="unique")
        batch_op.drop_column("webhook_event_id")
