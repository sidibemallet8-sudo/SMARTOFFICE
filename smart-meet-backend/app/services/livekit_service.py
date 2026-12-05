from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json

from fastapi import Depends, status
from livekit import api as livekit_api

from app.core.config import Settings, get_settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import MeetJoinTokenResponse


def build_participant_identity(user_id: str) -> str:
    clean = "".join(ch for ch in user_id.strip() if ch.isalnum() or ch in {"-", "_"})
    return f"sm_{clean}"[:120]


@dataclass(frozen=True, slots=True)
class LiveKitSyncResult:
    synced: bool
    already_absent: bool = False
    detail: str = ""


class LiveKitAdminAdapter(ABC):
    """Server-side LiveKit RoomService administration contract."""

    @abstractmethod
    async def delete_room(self, sfu_room_name: str) -> LiveKitSyncResult:
        """Delete/close an active room on LiveKit SFU."""

    @abstractmethod
    async def remove_participant(self, sfu_room_name: str, identity: str) -> LiveKitSyncResult:
        """Disconnect/remove a participant from a LiveKit SFU room."""


class LiveKitSdkAdminAdapter(LiveKitAdminAdapter):
    """Real LiveKit Server API adapter backed by livekit.api.LiveKitAPI."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _assert_configured(self) -> None:
        if not self._settings.livekit_configured or not self._settings.livekit_http_url:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Configuration LiveKit incomplète côté serveur pour synchroniser la salle.",
            )

    @staticmethod
    def _is_not_found(exc: livekit_api.TwirpError) -> bool:
        return exc.status == 404 or str(exc.code).lower() == "not_found"

    async def delete_room(self, sfu_room_name: str) -> LiveKitSyncResult:
        self._assert_configured()
        try:
            async with livekit_api.LiveKitAPI(
                url=self._settings.livekit_http_url,
                api_key=self._settings.livekit_api_key,
                api_secret=self._settings.livekit_api_secret,
            ) as client:
                await client.room.delete_room(
                    livekit_api.DeleteRoomRequest(room=sfu_room_name)
                )
            return LiveKitSyncResult(synced=True, already_absent=False, detail="room_deleted")
        except livekit_api.TwirpError as exc:
            if self._is_not_found(exc):
                return LiveKitSyncResult(
                    synced=True,
                    already_absent=True,
                    detail="room_not_found_on_sfu",
                )
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                f"Échec de synchronisation LiveKit (delete_room, code={exc.code}).",
            ) from exc
        except Exception as exc:
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                f"Impossible de joindre le serveur LiveKit pour fermer la salle ({type(exc).__name__}).",
            ) from exc

    async def remove_participant(self, sfu_room_name: str, identity: str) -> LiveKitSyncResult:
        self._assert_configured()
        try:
            async with livekit_api.LiveKitAPI(
                url=self._settings.livekit_http_url,
                api_key=self._settings.livekit_api_key,
                api_secret=self._settings.livekit_api_secret,
            ) as client:
                await client.room.remove_participant(
                    livekit_api.RoomParticipantIdentity(
                        room=sfu_room_name,
                        identity=identity,
                    )
                )
            return LiveKitSyncResult(
                synced=True,
                already_absent=False,
                detail="participant_removed",
            )
        except livekit_api.TwirpError as exc:
            if self._is_not_found(exc):
                return LiveKitSyncResult(
                    synced=True,
                    already_absent=True,
                    detail="participant_or_room_not_found_on_sfu",
                )
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                f"Échec de synchronisation LiveKit (remove_participant, code={exc.code}).",
            ) from exc
        except Exception as exc:
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                f"Impossible de joindre le serveur LiveKit pour retirer le participant ({type(exc).__name__}).",
            ) from exc


def get_livekit_admin_adapter(
    settings: Settings = Depends(get_settings),
) -> LiveKitAdminAdapter:
    return LiveKitSdkAdminAdapter(settings)


class LiveKitTokenService:
    """Generates and verifies signed LiveKit participant JWT tokens and webhook signatures."""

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

    def verify_webhook(self, raw_body: str, auth_token: str) -> livekit_api.WebhookEvent:
        if not self._settings.livekit_api_key or not self._settings.livekit_api_secret:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Clés LiveKit absentes pour vérifier le webhook.",
            )
        verifier = livekit_api.TokenVerifier(
            self._settings.livekit_api_key,
            self._settings.livekit_api_secret,
        )
        receiver = livekit_api.WebhookReceiver(verifier)
        try:
            return receiver.receive(raw_body, auth_token)
        except Exception as exc:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Signature webhook LiveKit invalide ou expirée.",
            ) from exc
