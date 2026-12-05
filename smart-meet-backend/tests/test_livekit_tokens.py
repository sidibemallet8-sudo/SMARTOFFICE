from __future__ import annotations

from fastapi.testclient import TestClient
from livekit import api as livekit_api

from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app
from tests.conftest import TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET, make_auth_header


def test_livekit_join_token_generation_and_signature_verification(
    client: TestClient,
    test_settings: Settings,
) -> None:
    host_headers = make_auth_header(
        test_settings,
        user_id="host-lk-1",
        display_name="Claire Host",
        organizations=[{"id": "org-lk", "role": "director"}],
    )
    guest_headers = make_auth_header(
        test_settings,
        user_id="guest-lk-2",
        display_name="Paul Guest",
        organizations=[{"id": "org-lk", "role": "employee"}],
    )

    create_res = client.post(
        "/organizations/org-lk/meet/rooms",
        headers=host_headers,
        json={
            "title": "Sync LiveKit",
            "securityLevel": "private_invite",
            "invitedMemberIds": ["guest-lk-2"],
        },
    )
    assert create_res.status_code == 201
    room = create_res.json()

    # Host requests token
    host_tok_res = client.post(
        f"/organizations/org-lk/meet/rooms/{room['id']}/token",
        headers=host_headers,
    )
    assert host_tok_res.status_code == 200
    host_tok_json = host_tok_res.json()
    assert set(host_tok_json.keys()) == {
        "provider",
        "signalingUrl",
        "roomName",
        "participantToken",
        "expiresAt",
    }
    assert host_tok_json["provider"] == "livekit"
    assert host_tok_json["signalingUrl"] == "wss://octa-nmxvt0o4.livekit.cloud"
    assert host_tok_json["roomName"] == room["sfuRoomName"]
    assert TEST_LIVEKIT_SECRET not in host_tok_res.text

    verifier = livekit_api.TokenVerifier(TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET)
    host_claims = verifier.verify(host_tok_json["participantToken"], verify_signature=True)
    assert host_claims.identity == "sm_host-lk-1"
    assert host_claims.name == "Claire Host"
    assert host_claims.video.room_join is True
    assert host_claims.video.room == room["sfuRoomName"]
    assert host_claims.video.can_publish is True
    assert host_claims.video.can_subscribe is True
    assert host_claims.video.can_publish_data is True
    assert host_claims.video.room_admin is True

    # Guest requests token (different unique identity, room_admin=False)
    guest_tok_res = client.post(
        f"/organizations/org-lk/meet/rooms/{room['id']}/token",
        headers=guest_headers,
    )
    assert guest_tok_res.status_code == 200
    guest_claims = verifier.verify(
        guest_tok_res.json()["participantToken"], verify_signature=True
    )
    assert guest_claims.identity == "sm_guest-lk-2"
    assert guest_claims.identity != host_claims.identity
    assert guest_claims.video.room == room["sfuRoomName"]
    assert guest_claims.video.room_admin is False


def test_missing_livekit_keys_returns_503_honestly(tmp_path) -> None:
    unconfigured = Settings(
        app_env="test",
        database_url=f"sqlite:///{tmp_path / 'unconfigured.db'}",
        dev_jwt_secret="dev-secret-without-livekit-keys-32chars",
        livekit_url="wss://octa-nmxvt0o4.livekit.cloud",
        livekit_api_key="",
        livekit_api_secret="",
    )
    engine = build_engine(unconfigured.database_url)
    Base.metadata.create_all(bind=engine)
    from sqlalchemy.orm import sessionmaker

    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    app = create_app(unconfigured)

    def _db():
        s = SessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_settings] = lambda: unconfigured

    with TestClient(app) as tc:
        headers = make_auth_header(unconfigured, user_id="u1", display_name="User One")
        room = tc.post("/me/meet/rooms", headers=headers, json={"title": "Solo"}).json()
        assert room["sfuProvider"] == "unconfigured"
        tok_res = tc.post(f"/me/meet/rooms/{room['id']}/token", headers=headers)
        assert tok_res.status_code == 503
        assert "LIVEKIT_API_KEY" in tok_res.json()["detail"]

    app.dependency_overrides.clear()
    engine.dispose()
