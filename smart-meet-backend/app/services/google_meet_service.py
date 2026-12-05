from __future__ import annotations

from datetime import datetime, timedelta, timezone
import uuid

from fastapi import status
import httpx

from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import (
    CreateGoogleMeetExternalRequest,
    GoogleMeetExternalResponse,
)

GOOGLE_CALENDAR_EVENTS_URL = (
    "https://www.googleapis.com/calendar/v3/calendars/primary/events"
    "?conferenceDataVersion=1"
)


class GoogleMeetExternalService:
    """Honest Google Meet external link creation via Google Calendar REST API."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def create_external_meeting(
        self,
        *,
        payload: CreateGoogleMeetExternalRequest,
        google_access_token: str | None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> GoogleMeetExternalResponse:
        if not self._settings.google_calendar_api_enabled:
            raise SmartMeetError(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                "Connecteur Google Calendar / Google Meet désactivé côté serveur (GOOGLE_CALENDAR_API_ENABLED=false).",
            )

        clean_token = (google_access_token or "").strip()
        if not clean_token:
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Jeton OAuth Google Workspace requis (en-tête X-Google-Access-Token) pour générer un lien Google Meet réel.",
            )

        start_dt = payload.scheduledFor or datetime.now(timezone.utc)
        if start_dt.tzinfo is None:
            start_dt = start_dt.replace(tzinfo=timezone.utc)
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

        async with httpx.AsyncClient(timeout=10.0, transport=transport) as client:
            try:
                response = await client.post(
                    GOOGLE_CALENDAR_EVENTS_URL,
                    headers={
                        "Authorization": f"Bearer {clean_token}",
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
            raise SmartMeetError(
                status.HTTP_401_UNAUTHORIZED,
                "Jeton OAuth Google refusé ou permissions Google Calendar insuffisantes.",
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
            createdAt=datetime.now(timezone.utc),
        )
