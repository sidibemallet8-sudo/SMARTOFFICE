from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json

from fastapi import status
from livekit import api as livekit_api

from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import MeetJoinTokenResponse


def build_participant_identity(user_id: str) -> str:
    clean = "".join(ch for ch in user_id.strip() if ch.isalnum() or ch in {"-", "_"})
    return f"sm_{clean}"[:120]


class LiveKitTokenService:
    """Generates and verifies signed LiveKit participant JWT tokens."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def create_join_token(
        self,
        *,
        sfu_room_name: str,
        user_id: str,
        display_name: str,
        participant_role: str,
        org_role: str | None = None,
    ) -> MeetJoinTokenResponse:
        if not self._settings.livekit_configured:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Configuration LiveKit incomplète côté serveur (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET requis).",
            )

        ttl_seconds = self._settings.livekit_token_ttl_seconds
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(seconds=ttl_seconds)
        identity = build_participant_identity(user_id)
        is_admin = participant_role in {"host", "moderator"}

        grants = livekit_api.VideoGrants(
            room_join=True,
            room=sfu_room_name,
            can_publish=True,
            can_subscribe=True,
            can_publish_data=True,
            room_admin=is_admin,
        )

        safe_metadata = json.dumps(
            {
                "userId": user_id,
                "participantRole": participant_role,
                **({"orgRole": org_role} if org_role else {}),
            },
            ensure_ascii=False,
        )

        token_builder = (
            livekit_api.AccessToken(
                self._settings.livekit_api_key,
                self._settings.livekit_api_secret,
            )
            .with_identity(identity)
            .with_name(display_name)
            .with_metadata(safe_metadata)
            .with_ttl(timedelta(seconds=ttl_seconds))
            .with_grants(grants)
        )

        jwt_token = token_builder.to_jwt()

        return MeetJoinTokenResponse(
            provider="livekit",
            signalingUrl=self._settings.livekit_url,
            roomName=sfu_room_name,
            participantToken=jwt_token,
            expiresAt=expires_at,
        )

    def verify_join_token(self, jwt_token: str) -> livekit_api.access_token.Claims:
        if not self._settings.livekit_api_key or not self._settings.livekit_api_secret:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Clés LiveKit absentes pour vérifier le jeton.",
            )
        verifier = livekit_api.TokenVerifier(
            self._settings.livekit_api_key,
            self._settings.livekit_api_secret,
        )
        return verifier.verify(jwt_token, verify_signature=True)
