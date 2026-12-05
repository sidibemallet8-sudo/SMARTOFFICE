from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import jwt

from app.auth.dependencies import get_auth_provider
from app.auth.interfaces import (
    AuthContextProvider,
    AuthenticatedUser,
    OrganizationMembership,
)
from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app
from tests.conftest import make_auth_header


def test_unauthenticated_requests_rejected_401(client: TestClient) -> None:
    assert client.get("/me/meet/rooms").status_code == 401
    assert client.get("/organizations/org-1/meet/rooms").status_code == 401


def test_expired_or_tampered_jwt_rejected_401(
    client: TestClient,
    test_settings: Settings,
) -> None:
    expired_token = jwt.encode(
        {
            "sub": "user-1",
            "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp()),
        },
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    resp = client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {expired_token}"})
    assert resp.status_code == 401

    bad_sig_token = jwt.encode(
        {
            "sub": "user-1",
            "exp": int((datetime.now(timezone.utc) + timedelta(minutes=10)).timestamp()),
        },
        "wrong-signing-key-with-at-least-32-bytes",
        algorithm="HS256",
    )
    resp2 = client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {bad_sig_token}"})
    assert resp2.status_code == 401


def test_cross_organization_spoofing_blocked_403(
    client: TestClient,
    test_settings: Settings,
) -> None:
    headers = make_auth_header(
        test_settings,
        user_id="user-org-a",
        display_name="Alice Org A",
        organizations=[{"id": "org-a", "role": "owner"}],
    )
    # Trying to access org-b with a valid JWT scoped only to org-a MUST fail with 403
    res_list = client.get("/organizations/org-b/meet/rooms", headers=headers)
    assert res_list.status_code == 403

    res_create = client.post(
        "/organizations/org-b/meet/rooms",
        headers=headers,
        json={"title": "Intrusion Room"},
    )
    assert res_create.status_code == 403


def test_central_jwt_mode_and_custom_auth_provider(tmp_path) -> None:
    central_secret = "salif-central-hs256-secret-key-min-32-chars"
    settings = Settings(
        app_env="production",
        auth_mode="central_jwt",
        allow_dev_auth=False,
        database_url=f"sqlite:///{tmp_path / 'central.db'}",
        cors_allow_origins="https://app.smartoffice.local",
        smartoffice_jwt_secret=central_secret,
        smartoffice_jwt_issuer="smartoffice-backend",
        smartoffice_jwt_audience="smartoffice-clients",
    )
    engine = build_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)

    from sqlalchemy.orm import sessionmaker

    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    app = create_app(settings)

    def _db():
        s = SessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_settings] = lambda: settings

    now = datetime.now(timezone.utc)
    central_token = jwt.encode(
        {
            "sub": "salif-user-42",
            "name": "Salif Dev",
            "iss": "smartoffice-backend",
            "aud": "smartoffice-clients",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
            "organization_id": "org-central",
            "role": "director",
        },
        central_secret,
        algorithm="HS256",
    )

    with TestClient(app) as central_client:
        res = central_client.post(
            "/organizations/org-central/meet/rooms",
            headers={"Authorization": f"Bearer {central_token}"},
            json={"title": "Comité central", "securityLevel": "directors_only"},
        )
        assert res.status_code == 201
        assert res.json()["hostId"] == "salif-user-42"

        # Verify swappable AuthContextProvider interface works cleanly
        class CustomDbAuthProvider(AuthContextProvider):
            async def authenticate_token(self, token: str) -> AuthenticatedUser:
                assert token == "opaque-session-token"
                return AuthenticatedUser(
                    user_id="custom-u1",
                    display_name="Custom Hook User",
                    memberships={"org-custom": OrganizationMembership("org-custom", "admin")},
                )

            async def resolve_org_membership(
                self, user: AuthenticatedUser, organization_id: str
            ) -> OrganizationMembership | None:
                return user.memberships.get(organization_id)

        app.dependency_overrides[get_auth_provider] = lambda: CustomDbAuthProvider()
        res_custom = central_client.get(
            "/organizations/org-custom/meet/rooms",
            headers={"Authorization": "Bearer opaque-session-token"},
        )
        assert res_custom.status_code == 200

    app.dependency_overrides.clear()
    engine.dispose()
