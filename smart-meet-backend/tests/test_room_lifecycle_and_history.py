from __future__ import annotations

from fastapi import status
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.db.models import MeetEvent, MeetParticipant, MeetRoom, MeetSession
from tests.conftest import SpyLiveKitAdminAdapter, make_auth_header


def test_room_lifecycle_participants_close_and_history(
    client: TestClient,
    test_settings: Settings,
    db_session: Session,
    spy_livekit_admin: SpyLiveKitAdminAdapter,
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

    # Member leaves explicitly -> must invoke LiveKit remove_participant
    leave_res = client.post(
        f"/organizations/org-life/meet/rooms/{room['id']}/participants/leave",
        headers=member_h,
    )
    assert leave_res.status_code == 200
    assert leave_res.json()["isActive"] is False
    assert (room["sfuRoomName"], "sm_member-life") in spy_livekit_admin.removed_participants

    # Employee cannot close room
    assert (
        client.post(
            f"/organizations/org-life/meet/rooms/{room['id']}/close",
            headers=member_h,
        ).status_code
        == 403
    )

    # Host closes room -> must invoke LiveKit delete_room
    close_res = client.post(
        f"/organizations/org-life/meet/rooms/{room['id']}/close",
        headers=host_h,
    )
    assert close_res.status_code == 200
    assert close_res.json()["status"] == "ended"
    assert room["sfuRoomName"] in spy_livekit_admin.deleted_rooms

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

    left_event = next(e for e in events if e["eventType"] == "participant_left")
    assert left_event["payload"]["livekitSynced"] is True
    assert left_event["payload"]["livekitIdentity"] == "sm_member-life"

    closed_event = next(e for e in events if e["eventType"] == "room_closed")
    assert closed_event["payload"]["livekitSynced"] is True
    assert closed_event["payload"]["livekitDetail"] == "room_deleted"

    # Cascade delete verification
    orm_room = db_session.get(MeetRoom, room["id"])
    assert orm_room is not None
    db_session.delete(orm_room)
    db_session.commit()

    assert db_session.scalars(select(MeetParticipant)).all() == []
    assert db_session.scalars(select(MeetSession)).all() == []
    assert db_session.scalars(select(MeetEvent)).all() == []


def test_livekit_sync_failure_preserves_db_state_and_handles_not_found(
    client: TestClient,
    test_settings: Settings,
    spy_livekit_admin: SpyLiveKitAdminAdapter,
) -> None:
    host_h = make_auth_header(
        test_settings,
        user_id="host-sfu-err",
        display_name="Host SFU Err",
    )
    room = client.post(
        "/me/meet/rooms",
        headers=host_h,
        json={"title": "Solo SFU Sync"},
    ).json()

    # Join first so participant is active
    assert client.post(f"/me/meet/rooms/{room['id']}/token", headers=host_h).status_code == 200

    # Simulate LiveKit upstream outage during leave_room -> 502 and participant stays active
    spy_livekit_admin.fail_remove_with = SmartMeetError(
        status.HTTP_502_BAD_GATEWAY,
        "LiveKit indisponible.",
    )
    failed_leave = client.post(
        f"/me/meet/rooms/{room['id']}/participants/leave",
        headers=host_h,
    )
    assert failed_leave.status_code == 502

    participants = client.get(
        f"/me/meet/rooms/{room['id']}/participants",
        headers=host_h,
    ).json()
    assert participants[0]["isActive"] is True

    # Simulate LiveKit outage during close_room -> 502 and room stays active
    spy_livekit_admin.fail_remove_with = None
    spy_livekit_admin.fail_delete_with = SmartMeetError(
        status.HTTP_502_BAD_GATEWAY,
        "LiveKit delete_room échoué.",
    )
    failed_close = client.post(f"/me/meet/rooms/{room['id']}/close", headers=host_h)
    assert failed_close.status_code == 502

    room_detail = client.get(f"/me/meet/rooms/{room['id']}", headers=host_h).json()
    assert room_detail["status"] == "ready"

    # Simulate SFU already_absent (Twirp not_found) -> idempotent success
    spy_livekit_admin.fail_delete_with = None
    spy_livekit_admin.simulate_already_absent = True

    ok_leave = client.post(
        f"/me/meet/rooms/{room['id']}/participants/leave",
        headers=host_h,
    )
    assert ok_leave.status_code == 200
    assert ok_leave.json()["isActive"] is False

    ok_close = client.post(f"/me/meet/rooms/{room['id']}/close", headers=host_h)
    assert ok_close.status_code == 200
    assert ok_close.json()["status"] == "ended"

    events = client.get(f"/me/meet/rooms/{room['id']}/events", headers=host_h).json()
    closed_event = next(e for e in events if e["eventType"] == "room_closed")
    assert closed_event["payload"]["livekitSynced"] is True
    assert closed_event["payload"]["livekitAlreadyAbsent"] is True
