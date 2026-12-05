from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from urllib.parse import urlencode, urlparse
import uuid

from fastapi import status
import httpx
from sqlalchemy import delete, select, update
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.auth.interfaces import AuthenticatedUser
from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.core.token_crypto import OAuthTokenCipher
from app.db.base import utc_now
from app.db.models import MeetOAuthConnection, MeetOAuthState
from app.schemas.meet import (
    CreateGoogleMeetExternalRequest,
    GoogleMeetExternalResponse,
    GoogleOAuthStartResponse,
    GoogleOAuthStatusResponse,
)

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"
GOOGLE_CALENDAR_EVENTS_URL = (
    "https://www.googleapis.com/calendar/v3/calendars/primary/events"
    "?conferenceDataVersion=1"
)
OAUTH_STATE_TTL_MINUTES = 10


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _generate_pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return verifier, challenge


def _validate_frontend_return_url(raw_url: str | None, settings: Settings) -> str:
    candidate = (raw_url or settings.frontend_oauth_return_url or "").strip()
    if not candidate:
        raise SmartMeetError(
            status.HTTP_400_BAD_REQUEST,
            "URL de retour frontend OAuth non configurée.",
        )
    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise SmartMeetError(
            status.HTTP_400_BAD_REQUEST,
            "URL de retour OAuth invalide.",
        )
    origin = f"{parsed.scheme}://{parsed.netloc}".lower()
    allowed_origins = {o.lower() for o in settings.cors_origins_list}
    default_parsed = urlparse(settings.frontend_oauth_return_url)
    if default_parsed.scheme and default_parsed.netloc:
        allowed_origins.add(f"{default_parsed.scheme}://{default_parsed.netloc}".lower())

    if origin not in allowed_origins:
        raise SmartMeetError(
            status.HTTP_400_BAD_REQUEST,
            "Origine de redirection OAuth non autorisée par la politique CORS.",
        )
    return candidate


class GoogleMeetExternalService:
    """Server-side Google OAuth 2.0 (PKCE + encrypted tokens) & Calendar/Meet API service."""

    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._transport = transport

    def _assert_oauth_configured(self) -> None:
        if not self._settings.google_calendar_api_enabled:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Connecteur Google Calendar / Google Meet désactivé côté serveur (GOOGLE_CALENDAR_API_ENABLED=false).",
            )
        if not self._settings.google_oauth_configured:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Configuration Google OAuth serveur incomplète (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI requis).",
            )

    def start_oauth_flow(
        self,
        *,
        db: Session,
        user: AuthenticatedUser,
        return_to: str | None = None,
    ) -> GoogleOAuthStartResponse:
        self._assert_oauth_configured()
        safe_return_to = _validate_frontend_return_url(return_to, self._settings)

        now = utc_now()
        db.execute(
            delete(MeetOAuthState).where(
                MeetOAuthState.user_id == user.user_id,
                MeetOAuthState.expires_at <= now,
            )
        )

        state_token = secrets.token_urlsafe(32)
        code_verifier, code_challenge = _generate_pkce_pair()
        expires_at = now + timedelta(minutes=OAUTH_STATE_TTL_MINUTES)

        state_row = MeetOAuthState(
            state_token=state_token,
            user_id=user.user_id,
            provider="google",
            code_verifier=code_verifier,
            return_to=safe_return_to,
            expires_at=expires_at,
        )
        db.add(state_row)
        db.commit()

        scopes = self._settings.google_oauth_scopes_list
        params = {
            "client_id": self._settings.google_oauth_client_id.strip(),
            "redirect_uri": self._settings.google_oauth_redirect_uri.strip(),
            "response_type": "code",
            "scope": " ".join(scopes),
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state_token,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
        auth_url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"
        return GoogleOAuthStartResponse(
            authorizationUrl=auth_url,
            state=state_token,
            redirectUri=self._settings.google_oauth_redirect_uri.strip(),
            scopes=scopes,
            expiresAt=expires_at,
        )

    async def handle_oauth_callback(
        self,
        *,
        db: Session,
        state: str | None,
        code: str | None,
        error: str | None = None,
    ) -> tuple[GoogleOAuthStatusResponse, str]:
        self._assert_oauth_configured()
        clean_state = (state or "").strip()
        if not clean_state:
            raise SmartMeetError(
                status.HTTP_400_BAD_REQUEST,
                "Paramètre OAuth 'state' manquant.",
            )

        now = utc_now()
        claim_stmt = (
            update(MeetOAuthState)
            .where(
                MeetOAuthState.state_token == clean_state,
                MeetOAuthState.provider == "google",
                MeetOAuthState.used_at.is_(None),
                MeetOAuthState.expires_at > now,
            )
            .values(used_at=now)
        )
        try:
            claim_result = db.execute(claim_stmt)
            if claim_result.rowcount != 1:
                db.rollback()
                existing = db.scalar(
                    select(MeetOAuthState).where(
                        MeetOAuthState.state_token == clean_state,
                        MeetOAuthState.provider == "google",
                    )
                )
                if existing is None:
                    raise SmartMeetError(
                        status.HTTP_400_BAD_REQUEST,
                        "Paramètre OAuth 'state' inconnu ou invalide.",
                    )
                if existing.used_at is not None:
                    raise SmartMeetError(
                        status.HTTP_400_BAD_REQUEST,
                        "Paramètre OAuth 'state' déjà utilisé (rejeu refusé).",
                    )
                raise SmartMeetError(
                    status.HTTP_400_BAD_REQUEST,
                    "Session OAuth Google expirée. Veuillez relancer la connexion.",
                )

            db.commit()
        except DBAPIError as exc:
            db.rollback()
            sqlstate = getattr(exc.orig, "sqlstate", None) or getattr(exc.orig, "pgcode", None)
            if sqlstate in {"40001", "40P01"}:
                existing = db.scalar(
                    select(MeetOAuthState).where(
                        MeetOAuthState.state_token == clean_state,
                        MeetOAuthState.provider == "google",
                    )
                )
                if existing is not None and existing.used_at is not None:
                    raise SmartMeetError(
                        status.HTTP_400_BAD_REQUEST,
                        "Paramètre OAuth 'state' déjà utilisé (conflit de sérialisation PostgreSQL).",
                    ) from exc
                raise SmartMeetError(
                    status.HTTP_409_CONFLICT,
                    "Conflit de sérialisation concurrent lors de la validation OAuth. Veuillez relancer la connexion.",
                ) from exc
            raise

        state_row = db.scalar(
            select(MeetOAuthState).where(
                MeetOAuthState.state_token == clean_state,
                MeetOAuthState.provider == "google",
            )
        )
        if state_row is None:
            raise SmartMeetError(
                status.HTTP_400_BAD_REQUEST,
                "Paramètre OAuth 'state' introuvable après consommation.",
            )

        return_to = _validate_frontend_return_url(state_row.return_to, self._settings)

        if error:
            raise SmartMeetError(
                status.HTTP_400_BAD_REQUEST,
                f"Autorisation Google OAuth refusée ({error.strip()}).",
            )

        clean_code = (code or "").strip()
        if not clean_code:
            raise SmartMeetError(
                status.HTTP_400_BAD_REQUEST,
                "Code d'autorisation Google OAuth manquant.",
            )

        async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
            try:
                token_resp = await client.post(
                    GOOGLE_TOKEN_URL,
                    data={
                        "grant_type": "authorization_code",
                        "code": clean_code,
                        "client_id": self._settings.google_oauth_client_id.strip(),
                        "client_secret": self._settings.google_oauth_client_secret.strip(),
                        "redirect_uri": self._settings.google_oauth_redirect_uri.strip(),
                        "code_verifier": state_row.code_verifier,
                    },
                )
            except httpx.HTTPError as exc:
                raise SmartMeetError(
                    status.HTTP_502_BAD_GATEWAY,
                    "Impossible de joindre Google OAuth pour échanger le code d'autorisation.",
                ) from exc

            if token_resp.status_code >= 400:
                raise SmartMeetError(
                    status.HTTP_400_BAD_REQUEST,
                    f"Échec de l'échange OAuth Google (HTTP {token_resp.status_code}).",
                )

            token_data = token_resp.json()
            access_token = str(token_data.get("access_token") or "").strip()
            if not access_token:
                raise SmartMeetError(
                    status.HTTP_502_BAD_GATEWAY,
                    "Réponse Google OAuth invalide : access_token absent.",
                )

            refresh_token = str(token_data.get("refresh_token") or "").strip() or None
            expires_in = token_data.get("expires_in")
            token_expires_at = (
                now + timedelta(seconds=int(expires_in))
                if isinstance(expires_in, (int, float)) and int(expires_in) > 0
                else now + timedelta(hours=1)
            )
            scope_raw = str(token_data.get("scope") or "").strip()
            scopes = scope_raw.split() if scope_raw else self._settings.google_oauth_scopes_list

            provider_email = ""
            try:
                userinfo_resp = await client.get(
                    GOOGLE_USERINFO_URL,
                    headers={"Authorization": f"Bearer {access_token}"},
                )
                if userinfo_resp.status_code == 200:
                    provider_email = str(userinfo_resp.json().get("email") or "").strip()
            except httpx.HTTPError:
                provider_email = ""

        cipher = OAuthTokenCipher(self._settings)
        encrypted_access = cipher.encrypt(access_token)
        encrypted_refresh = cipher.encrypt(refresh_token) if refresh_token else None

        conn = db.scalar(
            select(MeetOAuthConnection).where(
                MeetOAuthConnection.user_id == state_row.user_id,
                MeetOAuthConnection.provider == "google",
            )
        )
        if conn is None:
            conn = MeetOAuthConnection(
                user_id=state_row.user_id,
                provider="google",
                provider_email=provider_email,
                scopes_json=scopes,
                access_token_encrypted=encrypted_access,
                refresh_token_encrypted=encrypted_refresh,
                token_expires_at=token_expires_at,
                status="connected",
                connected_at=now,
            )
            db.add(conn)
        else:
            conn.provider_email = provider_email or conn.provider_email
            conn.scopes_json = scopes
            conn.access_token_encrypted = encrypted_access
            if encrypted_refresh is not None:
                conn.refresh_token_encrypted = encrypted_refresh
            conn.token_expires_at = token_expires_at
            conn.status = "connected"
            conn.connected_at = now

        db.commit()
        db.refresh(conn)

        status_payload = GoogleOAuthStatusResponse(
            connected=True,
            status="connected",
            email=conn.provider_email or None,
            scopes=list(conn.scopes_json or []),
            expiresAt=conn.token_expires_at,
            oauthConfigured=self._settings.google_oauth_configured,
        )
        return status_payload, return_to

    def get_oauth_status(
        self,
        *,
        db: Session,
        user: AuthenticatedUser,
    ) -> GoogleOAuthStatusResponse:
        conn = db.scalar(
            select(MeetOAuthConnection).where(
                MeetOAuthConnection.user_id == user.user_id,
                MeetOAuthConnection.provider == "google",
            )
        )
        if conn is None or conn.status == "disconnected":
            return GoogleOAuthStatusResponse(
                connected=False,
                status="disconnected",
                email=None,
                scopes=[],
                expiresAt=None,
                oauthConfigured=self._settings.google_oauth_configured,
            )
        return GoogleOAuthStatusResponse(
            connected=conn.status == "connected",
            status=conn.status,  # type: ignore[arg-type]
            email=conn.provider_email or None,
            scopes=list(conn.scopes_json or []),
            expiresAt=conn.token_expires_at,
            oauthConfigured=self._settings.google_oauth_configured,
        )

    def disconnect_oauth(
        self,
        *,
        db: Session,
        user: AuthenticatedUser,
    ) -> GoogleOAuthStatusResponse:
        conn = db.scalar(
            select(MeetOAuthConnection).where(
                MeetOAuthConnection.user_id == user.user_id,
                MeetOAuthConnection.provider == "google",
            )
        )
        if conn is not None:
            db.delete(conn)
            db.commit()
        return GoogleOAuthStatusResponse(
            connected=False,
            status="disconnected",
            email=None,
            scopes=[],
            expiresAt=None,
            oauthConfigured=self._settings.google_oauth_configured,
        )

    async def _refresh_access_token(
        self,
        *,
        db: Session,
        conn: MeetOAuthConnection,
        cipher: OAuthTokenCipher,
    ) -> str:
        if not conn.refresh_token_encrypted:
            conn.status = "token_expired"
            db.commit()
            raise SmartMeetError(
                status.HTTP_412_PRECONDITION_FAILED,
                "Jeton Google expiré et aucun refresh_token disponible. Reconnectez Google OAuth.",
            )

        if not self._settings.google_oauth_configured:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Identifiants OAuth Google serveur absents pour rafraîchir le jeton.",
            )

        refresh_token = cipher.decrypt(conn.refresh_token_encrypted)
        async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
            try:
                resp = await client.post(
                    GOOGLE_TOKEN_URL,
                    data={
                        "grant_type": "refresh_token",
                        "refresh_token": refresh_token,
                        "client_id": self._settings.google_oauth_client_id.strip(),
                        "client_secret": self._settings.google_oauth_client_secret.strip(),
                    },
                )
            except httpx.HTTPError as exc:
                raise SmartMeetError(
                    status.HTTP_502_BAD_GATEWAY,
                    "Impossible de joindre Google OAuth pour rafraîchir le jeton.",
                ) from exc

        if resp.status_code >= 400:
            conn.status = "token_expired"
            db.commit()
            raise SmartMeetError(
                status.HTTP_412_PRECONDITION_FAILED,
                "Autorisation Google révoquée ou expirée. Veuillez reconnecter votre compte Google.",
            )

        data = resp.json()
        new_access_token = str(data.get("access_token") or "").strip()
        if not new_access_token:
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                "Réponse refresh Google OAuth invalide.",
            )

        expires_in = data.get("expires_in")
        conn.access_token_encrypted = cipher.encrypt(new_access_token)
        if data.get("refresh_token"):
            conn.refresh_token_encrypted = cipher.encrypt(str(data["refresh_token"]).strip())
        conn.token_expires_at = utc_now() + timedelta(
            seconds=int(expires_in) if isinstance(expires_in, (int, float)) else 3600
        )
        conn.status = "connected"
        db.commit()
        return new_access_token

    async def create_external_meeting(
        self,
        *,
        db: Session,
        user: AuthenticatedUser,
        payload: CreateGoogleMeetExternalRequest,
    ) -> GoogleMeetExternalResponse:
        if not self._settings.google_calendar_api_enabled:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Connecteur Google Calendar / Google Meet désactivé côté serveur (GOOGLE_CALENDAR_API_ENABLED=false).",
            )

        conn = db.scalar(
            select(MeetOAuthConnection).where(
                MeetOAuthConnection.user_id == user.user_id,
                MeetOAuthConnection.provider == "google",
            )
        )
        if conn is None or conn.status == "disconnected":
            raise SmartMeetError(
                status.HTTP_412_PRECONDITION_FAILED,
                "Aucun compte Google OAuth connecté côté serveur pour cet utilisateur. Autorisez d'abord via /me/meet/oauth/google/start.",
            )

        cipher = OAuthTokenCipher(self._settings)
        now = utc_now()
        expires_at = _ensure_utc(conn.token_expires_at)

        if conn.status == "token_expired" or (
            expires_at is not None and expires_at <= now + timedelta(seconds=60)
        ):
            access_token = await self._refresh_access_token(db=db, conn=conn, cipher=cipher)
            already_refreshed = True
        else:
            access_token = cipher.decrypt(conn.access_token_encrypted)
            already_refreshed = False

        start_dt = _ensure_utc(payload.scheduledFor) or now
        end_dt = start_dt + timedelta(minutes=60)
        event_body = {
            "summary": payload.title,
            "start": {"dateTime": start_dt.isoformat()},
            "end": {"dateTime": end_dt.isoformat()},
            "conferenceData": {
                "createRequest": {
                    "requestId": f"smartmeet-{uuid.uuid4()}",
                    "conferenceSolutionKey": {"type": "hangoutsMeet"},
                }
            },
        }

        async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
            try:
                response = await client.post(
                    GOOGLE_CALENDAR_EVENTS_URL,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Content-Type": "application/json",
                    },
                    json=event_body,
                )
                if response.status_code == 401 and not already_refreshed and conn.refresh_token_encrypted:
                    access_token = await self._refresh_access_token(db=db, conn=conn, cipher=cipher)
                    response = await client.post(
                        GOOGLE_CALENDAR_EVENTS_URL,
                        headers={
                            "Authorization": f"Bearer {access_token}",
                            "Content-Type": "application/json",
                        },
                        json=event_body,
                    )
            except httpx.HTTPError as exc:
                raise SmartMeetError(
                    status.HTTP_502_BAD_GATEWAY,
                    "Impossible de contacter l'API Google Calendar pour créer le lien Meet.",
                ) from exc

        if response.status_code in {401, 403}:
            conn.status = "token_expired"
            db.commit()
            raise SmartMeetError(
                status.HTTP_412_PRECONDITION_FAILED,
                "Autorisation Google Calendar expirée ou insuffisante. Veuillez reconnecter votre compte Google.",
            )
        if response.status_code >= 400:
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                f"Erreur Google Calendar API (HTTP {response.status_code}).",
            )

        data = response.json()
        meet_url = data.get("hangoutLink")
        if not meet_url:
            entry_points = (
                data.get("conferenceData", {}).get("entryPoints", [])
                if isinstance(data.get("conferenceData"), dict)
                else []
            )
            for ep in entry_points:
                if isinstance(ep, dict) and ep.get("entryPointType") == "video" and ep.get("uri"):
                    meet_url = ep["uri"]
                    break

        if not isinstance(meet_url, str) or not meet_url.startswith("https://meet.google.com/"):
            raise SmartMeetError(
                status.HTTP_502_BAD_GATEWAY,
                "Google Calendar n'a pas renvoyé d'URL Google Meet valide.",
            )

        return GoogleMeetExternalResponse(
            meetUrl=meet_url,
            calendarEventId=data.get("id"),
            createdAt=utc_now(),
        )
