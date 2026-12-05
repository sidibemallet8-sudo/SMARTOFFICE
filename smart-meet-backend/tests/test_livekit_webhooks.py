from __future__ import annotations

import base64
from datetime import timedelta
import hashlib
import json

from fastapi.testclient import TestClient
from livekit import api as livekit_api

from app.core.config import Settings
from tests.conftest import TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET, make_auth_header


def _sign_livekit_webhook(body_str: str, api_key: str, api_secret: str) -> str:
    body_sha256_b64 = base64.b64encode(hashlib.sha256(body_str.encode("utf-8")).digest()).decode("ascii")
    token = (
        livekit_api.AccessToken(api_key, api_secret)
        .with_identity("livekit-webhook-sender")
        .with_sha256(body_sha256_b64)
        .with_ttl(timedelta(minutes=5))
    )
    return token.to_jwt()


def test_livekit_webhook_rejects_missing_or_invalid_signature(
    client: TestClient,
) -> None:
    payload = json.dumps({"id": "evt_1", "event": "room_started"})

    no_auth = client.post(
        "/webhooks/livekit",
        content=payload,
        headers={"Content-Type": "application/application+json"},
    )
    assert no_auth.status_code == 401

    bad_sig = client.post(
        "/webhooks/livekit",
        content=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": "invalid.jwt.signature",
        },
    )
    assert bad_sig.status_code == 401

    wrong_hash_sig = _sign_livekit_webhook('{"id":"tampered"}', TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET)
    tampered = client.post(
        "/webhooks/livekit",
        content=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": wrong_hash_sig,
        },
    )
    assert tampered.status_code == 401


def test_livekit_webhook_syncs_room_and_participant_state_with_dedup(
    client: TestClient,
    test_settings: Settings,
) -> None:
    host_h = make_auth_header(test_settings, user_id="wh-host", display_name="WH Host")
    room = client.post(
        "/me/meet/rooms",
        headers=host_h,
        json={"title": "Webhook Sync Room"},
    ).json()

    # Host receives token (marks active=True initially)
    assert client.post(f"/me/meet/rooms/{room['id']}/token", headers=host_h).status_code == 200
    sfu_room = room["sfuRoomName"]

    # 1. participant_left webhook using raw LiveKit Authorization header marks participant inactive
    left_body = json.dumps(
        {
            "id": "lk_evt_left_1",
            "event": "participant_left",
            "room": {"name": sfu_room},
            "participant": {"identity": "sm_wh-host"},
        }
    )
    left_sig = _sign_livekit_webhook(left_body, TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET)
    res_left = client.post(
        "/webhooks/livekit",
        content=left_body,
        headers={"Content-Type": "application/json", "Authorization": left_sig},
    )
    assert res_left.status_code == 200
    assert res_left.json()["status"] == "processed"

    participants_after_left = client.get(
        f"/me/meet/rooms/{room['id']}/participants",
        headers=host_h,
    ).json()
    assert participants_after_left[0]["isActive"] is False

    # 2. Duplicate webhook id must be idempotently deduplicated (also accepts Bearer prefix)
    res_dup = client.post(
        "/webhooks/livekit",
        content=left_body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {left_sig}"},
    )
    assert res_dup.status_code == 200
    assert res_dup.json()["status"] == "duplicate"

    # 3. participant_joined re-activates participant
    joined_body = json.dumps(
        {
            "id": "lk_evt_join_2",
            "event": "participant_joined",
            "room": {"name": sfu_room},
            "participant": {"identity": "sm_wh-host"},
        }
    )
    joined_sig = _sign_livekit_webhook(joined_body, TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET)
    res_join = client.post(
        "/webhooks/livekit",
        content=joined_body,
        headers={"Content-Type": "application/json", "Authorization": joined_sig},
    )
    assert res_join.status_code == 200
    assert res_join.json()["status"] == "processed"

    participants_after_join = client.get(
        f"/me/meet/rooms/{room['id']}/participants",
        headers=host_h,
    ).json()
    assert participants_after_join[0]["isActive"] is True

    # 4. room_finished closes active session & marks active participants inactive
    finished_body = json.dumps(
        {
            "id": "lk_evt_fin_3",
            "event": "room_finished",
            "room": {"name": sfu_room},
        }
    )
    finished_sig = _sign_livekit_webhook(finished_body, TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET)
    res_fin = client.post(
        "/webhooks/livekit",
        content=finished_body,
        headers={"Content-Type": "application/json", "Authorization": finished_sig},
    )
    assert res_fin.status_code == 200
    assert res_fin.json()["status"] == "processed"

    participants_final = client.get(
        f"/me/meet/rooms/{room['id']}/participants",
        headers=host_h,
    ).json()
    assert participants_final[0]["isActive"] is False

    events = client.get(f"/me/meet/rooms/{room['id']}/events", headers=host_h).json()
    event_types = [e["eventType"] for e in events]
    assert "sfu_participant_left" in event_types
    assert "sfu_participant_joined" in event_types
    assert "sfu_room_finished" in event_types
