from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import MeetEvent, MeetParticipant, MeetRoom, MeetSession
from tests.conftest import make_auth_header


def test_room_lifecycle_participants_close_and_history(
    client: TestClient,
    test_settings: Settings,
    db_session: Session,
) -> None:
    host_h = make_auth_header(
        test_settings,
        user_id="host-life",
        display_name="Host Life",
        organizations=[{"id": "org-life", "role": "owner"}],
    )
    member_h = make_auth_header(
        test_settings,
        user_id="member-life",
        display_name="Member Life",
        organizations=[{"id": "org-life", "role": "employee"}],
    )

    room = client.post(
        "/organizations/org-life/meet/rooms",
        headers=host_h,
        json={
            "title": "Session Lifecycle",
            "securityLevel": "private_invite",
            "invitedMemberIds": ["member-life"],
        },
    ).json()

    # Both join via token
    assert (
        client.post(
            f"/organizations/org-life/meet/rooms/{room['id']}/token", headers=host_h
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/organizations/org-life/meet/rooms/{room['id']}/token", headers=member_h
        ).status_code
        == 200
    )

    participants = client.get(
        f"/organizations/org-life/meet/rooms/{room['id']}/participants",
        headers=host_h,
    ).json()
    assert len(participants) == 2
    assert all(p["isActive"] is True for p in participants)

    # Member leaves explicitly
    leave_res = client.post(
        f"/organizations/org-life/meet/rooms/{room['id']}/participants/leave",
        headers=member_h,
    )
    assert leave_res.status_code == 200
    assert leave_res.json()["isActive"] is False

    # Employee cannot close room
    assert (
        client.post(
            f"/organizations/org-life/meet/rooms/{room['id']}/close",
            headers=member_h,
        ).status_code
        == 403
    )

    # Host closes room
    close_res = client.post(
        f"/organizations/org-life/meet/rooms/{room['id']}/close",
        headers=host_h,
    )
    assert close_res.status_code == 200
    assert close_res.json()["status"] == "ended"

    # Token generation on closed room returns 409 Conflict
    assert (
        client.post(
            f"/organizations/org-life/meet/rooms/{room['id']}/token", headers=host_h
        ).status_code
        == 409
    )

    # History & audit events
    history = client.get("/organizations/org-life/meet/history", headers=host_h).json()
    assert len(history) == 1
    assert history[0]["sessionsCount"] == 1
    assert history[0]["participantsCount"] == 2
    assert history[0]["lastSessionEndedAt"] is not None

    events = client.get(
        f"/organizations/org-life/meet/rooms/{room['id']}/events", headers=host_h
    ).json()
    event_types = [e["eventType"] for e in events]
    assert "room_created" in event_types
    assert "token_issued" in event_types
    assert "participant_left" in event_types
    assert "room_closed" in event_types

    # Cascade delete verification
    orm_room = db_session.get(MeetRoom, room["id"])
    assert orm_room is not None
    db_session.delete(orm_room)
    db_session.commit()

    assert db_session.scalars(select(MeetParticipant)).all() == []
    assert db_session.scalars(select(MeetSession)).all() == []
    assert db_session.scalars(select(MeetEvent)).all() == []
