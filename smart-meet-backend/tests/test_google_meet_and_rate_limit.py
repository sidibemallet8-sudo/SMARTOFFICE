from __future__ import annotations

import json

from fastapi.testclient import TestClient
import httpx
import pytest

from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.schemas.meet import CreateGoogleMeetExternalRequest
from app.services.google_meet_service import GoogleMeetExternalService
from tests.conftest import make_auth_header


def test_google_meet_endpoints_fail_honestly_when_disabled(
    client: TestClient,
    test_settings: Settings,
) -> None:
    headers = make_auth_header(
        test_settings,
        user_id="u-gmeet",
        display_name="GMeet User",
        organizations=[{"id": "org-gm", "role": "director"}],
    )

    solo_res = client.post(
        "/me/meet/google",
        headers=headers,
        json={"title": "Google Meet Test"},
    )
    assert solo_res.status_code == 503

    org_res = client.post(
        "/organizations/org-gm/meet/google",
        headers=headers,
        json={"title": "Google Meet Org"},
    )
    assert org_res.status_code == 503


@pytest.mark.asyncio
async def test_google_meet_service_calls_calendar_api_when_enabled() -> None:
    enabled_settings = Settings(
        app_env="test",
        google_calendar_api_enabled=True,
    )
    service = GoogleMeetExternalService(enabled_settings)

    # Missing OAuth token -> 401
    with pytest.raises(SmartMeetError) as missing_exc:
        await service.create_external_meeting(
            payload=CreateGoogleMeetExternalRequest(title="Sync"),
            google_access_token=None,
        )
    assert missing_exc.value.status_code == 401

    # Mocked Google Calendar API response via httpx.MockTransport
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == "Bearer ya29.test-google-oauth"
        body = json.loads(request.content.decode("utf-8"))
        assert body["summary"] == "Comité Produit"
        assert body["conferenceData"]["createRequest"]["conferenceSolutionKey"]["type"] == "hangoutsMeet"
        return httpx.Response(
            200,
            json={
                "id": "gcal_evt_123",
                "hangoutLink": "https://meet.google.com/abc-defg-hij",
            },
        )

    transport = httpx.MockTransport(handler)
    res = await service.create_external_meeting(
        payload=CreateGoogleMeetExternalRequest(title="Comité Produit"),
        google_access_token="ya29.test-google-oauth",
        transport=transport,
    )
    assert res.meetUrl == "https://meet.google.com/abc-defg-hij"
    assert res.calendarEventId == "gcal_evt_123"


def test_token_endpoint_rate_limiting(
    client: TestClient,
    test_settings: Settings,
) -> None:
    headers = make_auth_header(test_settings, user_id="rate-u", display_name="Rate User")
    room = client.post("/me/meet/rooms", headers=headers, json={"title": "Rate Test"}).json()

    statuses = []
    for _ in range(test_settings.rate_limit_token_per_minute + 1):
        res = client.post(f"/me/meet/rooms/{room['id']}/token", headers=headers)
        statuses.append(res.status_code)

    assert all(code == 200 for code in statuses[:-1])
    assert statuses[-1] == 429
