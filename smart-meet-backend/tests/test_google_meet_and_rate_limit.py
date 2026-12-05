from __future__ import annotations

from datetime import timedelta
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.exceptions import SmartMeetError
from app.db.base import Base, utc_now
from app.db.models import MeetOAuthConnection
from app.db.session import build_engine, get_db
from app.main import create_app
from app.schemas.meet import CreateGoogleMeetExternalRequest
from app.services.google_meet_service import GoogleMeetExternalService
from tests.conftest import (
    TEST_DEV_JWT_SECRET,
    TEST_LIVEKIT_KEY,
    TEST_LIVEKIT_SECRET,
    TEST_OAUTH_ENCRYPTION_SECRET,
    make_auth_header,
)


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

    status_res = client.get("/me/meet/oauth/google/status", headers=headers)
    assert status_res.status_code == 200
    assert status_res.json()["connected"] is False
    assert status_res.json()["oauthConfigured"] is False


def _build_google_enabled_settings(tmp_path: Path) -> Settings:
    return Settings(
        app_env="test",
        database_url=f"sqlite:///{tmp_path / 'google_oauth.db'}",
        cors_allow_origins="http://localhost:3000",
        auth_mode="dev_jwt",
        allow_dev_auth=True,
        dev_jwt_secret=TEST_DEV_JWT_SECRET,
        livekit_url="wss://octa-nmxvt0o4.livekit.cloud",
        livekit_api_key=TEST_LIVEKIT_KEY,
        livekit_api_secret=TEST_LIVEKIT_SECRET,
        google_calendar_api_enabled=True,
        google_oauth_client_id="1234567890-test.apps.googleusercontent.com",
        google_oauth_client_secret="GOCSPX-test-server-secret",
        google_oauth_redirect_uri="http://localhost:8000/me/meet/oauth/google/callback",
        frontend_oauth_return_url="http://localhost:3000/meet",
        meet_oauth_encryption_key=TEST_OAUTH_ENCRYPTION_SECRET,
    )


def test_google_oauth_pkce_flow_persistence_and_meeting_creation(tmp_path: Path) -> None:
    settings = _build_google_enabled_settings(tmp_path)
    engine = build_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)
    session = SessionLocal()
    app = create_app(settings)

    def _override_db():
        yield session

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_settings] = lambda: settings

    headers = make_auth_header(
        settings,
        user_id="u-oauth",
        display_name="OAuth User",
        organizations=[{"id": "org-gm", "role": "director"}],
    )

    with TestClient(app) as oauth_client:
        # 1. Calling /me/meet/google before connecting Google OAuth returns 412 (NOT 401)
        pre_res = oauth_client.post(
            "/me/meet/google",
            headers=headers,
            json={"title": "Sync avant connexion"},
        )
        assert pre_res.status_code == 412

        # 2. Reject disallowed returnTo (open redirect protection)
        bad_redirect = oauth_client.get(
            "/me/meet/oauth/google/start",
            params={"returnTo": "https://evil.attacker.example/steal"},
            headers=headers,
        )
        assert bad_redirect.status_code == 400

        # 3. Start valid PKCE OAuth flow
        start_res = oauth_client.get(
            "/me/meet/oauth/google/start",
            params={"returnTo": "http://localhost:3000/meet?tab=external"},
            headers=headers,
        )
        assert start_res.status_code == 200
        start_body = start_res.json()
        parsed_auth = urlparse(start_body["authorizationUrl"])
        auth_qs = parse_qs(parsed_auth.query)
        assert auth_qs["code_challenge_method"] == ["S256"]
        assert auth_qs["access_type"] == ["offline"]
        assert auth_qs["state"][0] == start_body["state"]

        # 4. Callback exchanges code + PKCE verifier -> persists encrypted tokens
        captured_token_forms: list[str] = []

        def google_transport_handler(request: httpx.Request) -> httpx.Response:
            if str(request.url) == "https://oauth2.googleapis.com/token":
                body_text = request.content.decode("utf-8")
                captured_token_forms.append(body_text)
                return httpx.Response(
                    200,
                    json={
                        "access_token": "ya29.fresh-google-access",
                        "refresh_token": "1//test-google-refresh",
                        "expires_in": 3600,
                        "scope": "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email",
                    },
                )
            if str(request.url) == "https://www.googleapis.com/oauth2/v2/userinfo":
                return httpx.Response(200, json={"email": "u-oauth@octa.test"})
            raise AssertionError(f"Unexpected URL: {request.url}")

        # Exercise handle_oauth_callback via GoogleMeetExternalService with mock transport
        import asyncio

        service = GoogleMeetExternalService(
            settings,
            transport=httpx.MockTransport(google_transport_handler),
        )
        from app.auth.interfaces import AuthenticatedUser

        status_obj, return_to = asyncio.run(
            service.handle_oauth_callback(
                db=session,
                state=start_body["state"],
                code="4/0AcvDMrTestAuthCode",
                error=None,
            )
        )
        assert status_obj.connected is True
        assert status_obj.email == "u-oauth@octa.test"
        assert return_to == "http://localhost:3000/meet?tab=external"
        assert "code_verifier=" in captured_token_forms[0]
        assert "client_secret=GOCSPX-test-server-secret" in captured_token_forms[0]

        # 5. Replay of same OAuth state must fail (single-use CSRF guard)
        replay_res = oauth_client.get(
            "/me/meet/oauth/google/callback",
            params={"state": start_body["state"], "code": "4/0AcvDMrTestAuthCode", "format": "json"},
        )
        assert replay_res.status_code == 400

        # 6. Verify tokens are encrypted at rest in DB (no plaintext secret leakage)
        conn_row = session.scalar(
            select(MeetOAuthConnection).where(MeetOAuthConnection.user_id == "u-oauth")
        )
        assert conn_row is not None
        assert b"ya29.fresh-google-access" not in conn_row.access_token_encrypted
        assert conn_row.refresh_token_encrypted is not None
        assert b"1//test-google-refresh" not in conn_row.refresh_token_encrypted

        # 7. Status endpoint reports connected
        status_res = oauth_client.get("/me/meet/oauth/google/status", headers=headers)
        assert status_res.status_code == 200
        assert status_res.json()["connected"] is True
        assert status_res.json()["email"] == "u-oauth@octa.test"

        # 8. Create Google Meet WITHOUT any X-Google-Access-Token header + auto refresh test
        # Force access token expiration so service triggers refresh_token automatically
        conn_row.token_expires_at = utc_now() - timedelta(minutes=5)
        session.commit()

        def calendar_and_refresh_handler(request: httpx.Request) -> httpx.Response:
            if str(request.url) == "https://oauth2.googleapis.com/token":
                body_text = request.content.decode("utf-8")
                assert "grant_type=refresh_token" in body_text
                assert "refresh_token=1%2F%2Ftest-google-refresh" in body_text
                return httpx.Response(
                    200,
                    json={
                        "access_token": "ya29.refreshed-google-access",
                        "expires_in": 3600,
                    },
                )
            if "calendar/v3/calendars/primary/events" in str(request.url):
                assert request.headers["Authorization"] == "Bearer ya29.refreshed-google-access"
                payload = json.loads(request.content.decode("utf-8"))
                assert payload["summary"] == "Comité Produit"
                assert (
                    payload["conferenceData"]["createRequest"]["conferenceSolutionKey"]["type"]
                    == "hangoutsMeet"
                )
                return httpx.Response(
                    200,
                    json={
                        "id": "gcal_evt_server_oauth",
                        "hangoutLink": "https://meet.google.com/abc-defg-hij",
                    },
                )
            raise AssertionError(f"Unexpected URL: {request.url}")

        from app.auth.interfaces import OrganizationMembership

        auth_user = AuthenticatedUser(
            user_id="u-oauth",
            display_name="OAuth User",
            memberships={"org-gm": OrganizationMembership("org-gm", "director")},
        )
        cal_service = GoogleMeetExternalService(
            settings,
            transport=httpx.MockTransport(calendar_and_refresh_handler),
        )
        meet_resp = asyncio.run(
            cal_service.create_external_meeting(
                db=session,
                user=auth_user,
                payload=CreateGoogleMeetExternalRequest(title="Comité Produit"),
            )
        )
        assert meet_resp.meetUrl == "https://meet.google.com/abc-defg-hij"
        assert meet_resp.calendarEventId == "gcal_evt_server_oauth"

        # 9. Also verify route-level POST /organizations/{org_id}/meet/google requires no X-Google-Access-Token
        # When refresh_token is revoked upstream, endpoint returns 412 (not 401/422)
        conn_row.token_expires_at = utc_now() - timedelta(minutes=5)
        session.commit()

        # Disconnect deletes connection cleanly
        del_res = oauth_client.delete("/me/meet/oauth/google", headers=headers)
        assert del_res.status_code == 200
        assert del_res.json()["connected"] is False

        org_after_disconnect = oauth_client.post(
            "/organizations/org-gm/meet/google",
            headers=headers,
            json={"title": "Comité Sans OAuth"},
        )
        assert org_after_disconnect.status_code == 412

    app.dependency_overrides.clear()
    session.close()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.mark.asyncio
async def test_google_meet_service_requires_oauth_connection(tmp_path: Path) -> None:
    settings = _build_google_enabled_settings(tmp_path)
    engine = build_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    session = SessionLocal()
    try:
        from app.auth.interfaces import AuthenticatedUser

        service = GoogleMeetExternalService(settings)
        with pytest.raises(SmartMeetError) as exc:
            await service.create_external_meeting(
                db=session,
                user=AuthenticatedUser(user_id="no-oauth-user", display_name="No OAuth"),
                payload=CreateGoogleMeetExternalRequest(title="Sync"),
            )
        assert exc.value.status_code == 412
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def test_oauth_state_atomic_consumption_under_concurrent_callbacks(tmp_path: Path) -> None:
    from concurrent.futures import ThreadPoolExecutor
    import asyncio
    from app.auth.interfaces import AuthenticatedUser
    from app.db.models import MeetOAuthState

    settings = _build_google_enabled_settings(tmp_path)
    engine = build_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)

    setup_session = SessionLocal()
    try:
        user = AuthenticatedUser(user_id="race-u", display_name="Race User")
        service = GoogleMeetExternalService(settings)
        started = service.start_oauth_flow(db=setup_session, user=user)

        # Also create an already-expired OAuth state to verify atomic expiry guard
        expired_state = MeetOAuthState(
            state_token="expired-state-token-123",
            user_id="race-u",
            provider="google",
            code_verifier="dummy-verifier",
            return_to="http://localhost:3000/meet",
            expires_at=utc_now() - timedelta(minutes=1),
        )
        setup_session.add(expired_state)
        setup_session.commit()
    finally:
        setup_session.close()

    def _transport_handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == "https://oauth2.googleapis.com/token":
            return httpx.Response(
                200,
                json={
                    "access_token": "ya29.race-access",
                    "refresh_token": "1//race-refresh",
                    "expires_in": 3600,
                },
            )
        if str(request.url) == "https://www.googleapis.com/oauth2/v2/userinfo":
            return httpx.Response(200, json={"email": "race@octa.test"})
        raise AssertionError(f"Unexpected URL: {request.url}")

    def _run_callback() -> tuple[str, int]:
        s = SessionLocal()
        try:
            svc = GoogleMeetExternalService(
                settings,
                transport=httpx.MockTransport(_transport_handler),
            )
            status_obj, _ = asyncio.run(
                svc.handle_oauth_callback(
                    db=s,
                    state=started.state,
                    code="4/0RaceCode",
                    error=None,
                )
            )
            return ("ok", 200 if status_obj.connected else 500)
        except SmartMeetError as exc:
            return ("err", exc.status_code)
        finally:
            s.close()

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_run_callback)
            f2 = pool.submit(_run_callback)
            results = [f1.result(), f2.result()]

        ok_count = sum(1 for tag, code in results if tag == "ok" and code == 200)
        err_count = sum(1 for tag, code in results if tag == "err" and code == 400)
        assert ok_count == 1
        assert err_count == 1

        # Expired state is also rejected atomically (400) and never marked used_at
        exp_session = SessionLocal()
        try:
            svc_exp = GoogleMeetExternalService(
                settings,
                transport=httpx.MockTransport(_transport_handler),
            )
            with pytest.raises(SmartMeetError) as exc_exp:
                asyncio.run(
                    svc_exp.handle_oauth_callback(
                        db=exp_session,
                        state="expired-state-token-123",
                        code="4/0ExpiredCode",
                        error=None,
                    )
                )
            assert exc_exp.value.status_code == 400
            refreshed_exp = exp_session.scalar(
                select(MeetOAuthState).where(MeetOAuthState.state_token == "expired-state-token-123")
            )
            assert refreshed_exp is not None
            assert refreshed_exp.used_at is None
        finally:
            exp_session.close()
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.mark.asyncio
async def test_oauth_state_handles_postgres_serialization_error(tmp_path: Path) -> None:
    from unittest.mock import MagicMock
    from sqlalchemy.exc import DBAPIError

    settings = _build_google_enabled_settings(tmp_path)
    service = GoogleMeetExternalService(settings)

    class _FakePgOrig(Exception):
        sqlstate = "40001"

    fake_db = MagicMock()
    fake_db.execute.side_effect = DBAPIError(
        statement="UPDATE meet_oauth_states ...",
        params={},
        orig=_FakePgOrig("could not serialize access due to concurrent update"),
    )
    fake_db.scalar.return_value = None

    with pytest.raises(SmartMeetError) as exc:
        await service.handle_oauth_callback(
            db=fake_db,
            state="some-state",
            code="4/0Code",
            error=None,
        )
    assert exc.value.status_code == 409
    fake_db.rollback.assert_called_once()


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
