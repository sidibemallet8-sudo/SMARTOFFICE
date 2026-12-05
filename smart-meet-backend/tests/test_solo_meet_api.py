from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.config import Settings
from tests.conftest import make_auth_header


def test_solo_room_crud_and_owner_isolation(
    client: TestClient,
    test_settings: Settings,
) -> None:
    alice_headers = make_auth_header(
        test_settings, user_id="alice-solo", display_name="Alice Solo"
    )
    bob_headers = make_auth_header(
        test_settings, user_id="bob-solo", display_name="Bob Solo"
    )

    create_res = client.post(
        "/me/meet/rooms",
        headers=alice_headers,
        json={"title": "Focus Solo Session", "type": "instant"},
    )
    assert create_res.status_code == 201
    room = create_res.json()
    assert room["workspaceKey"] == "personal:alice-solo"
    assert room["status"] == "ready"
    assert room["hostId"] == "alice-solo"

    # Alice lists and gets her room
    list_res = client.get("/me/meet/rooms", headers=alice_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    # Bob sees empty list and cannot read, join, or close Alice's room
    assert client.get("/me/meet/rooms", headers=bob_headers).json() == []
    assert client.get(f"/me/meet/rooms/{room['id']}", headers=bob_headers).status_code == 403
    assert client.post(f"/me/meet/rooms/{room['id']}/token", headers=bob_headers).status_code == 403
    assert client.post(f"/me/meet/rooms/{room['id']}/close", headers=bob_headers).status_code == 403

    # Alice can obtain LiveKit token for her solo room
    tok_res = client.post(f"/me/meet/rooms/{room['id']}/token", headers=alice_headers)
    assert tok_res.status_code == 200
    assert tok_res.json()["roomName"] == room["sfuRoomName"]


def test_scheduled_room_and_google_meet_validation(
    client: TestClient,
    test_settings: Settings,
) -> None:
    headers = make_auth_header(test_settings, user_id="alice-solo", display_name="Alice")

    # Missing scheduledFor -> 422
    bad_sched = client.post(
        "/me/meet/rooms",
        headers=headers,
        json={"title": "Planifiée sans date", "type": "scheduled"},
    )
    assert bad_sched.status_code == 422

    # Invalid external Google Meet URL -> 422
    bad_url = client.post(
        "/me/meet/rooms",
        headers=headers,
        json={
            "title": "Mauvaise URL",
            "engineMode": "google_meet",
            "externalMeetUrl": "https://evil.example.com/abc",
        },
    )
    assert bad_url.status_code == 422

    # Valid scheduled Google Meet room
    when = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    good_res = client.post(
        "/me/meet/rooms",
        headers=headers,
        json={
            "title": "Point client Google Meet",
            "type": "scheduled",
            "scheduledFor": when,
            "engineMode": "google_meet",
            "externalMeetUrl": "https://meet.google.com/abc-defg-hij",
        },
    )
    assert good_res.status_code == 201
    room = good_res.json()
    assert room["status"] == "scheduled"
    assert room["engineMode"] == "google_meet"
    assert room["sfuProvider"] == "unconfigured"

    # Cannot request LiveKit token on a google_meet room
    tok_res = client.post(f"/me/meet/rooms/{room['id']}/token", headers=headers)
    assert tok_res.status_code == 400
