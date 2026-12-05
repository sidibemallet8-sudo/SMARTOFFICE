from __future__ import annotations

from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
import jwt
import pytest
from sqlalchemy.orm import sessionmaker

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


def test_malformed_jwt_claims_and_inactive_memberships_strictly_rejected(
    client: TestClient,
    test_settings: Settings,
) -> None:
    now = datetime.now(timezone.utc)
    exp = int((now + timedelta(minutes=10)).timestamp())

    # 1. Refresh token must be rejected as Bearer auth (401)
    refresh_jwt = jwt.encode(
        {"sub": "u-1", "token_type": "refresh", "exp": exp},
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {refresh_jwt}"}).status_code
        == 401
    )

    # 2. Unknown/invalid organization role must NOT silently fall back to 'employee' -> 401
    bad_role_jwt = jwt.encode(
        {
            "sub": "u-1",
            "organizations": [{"id": "org-x", "role": "super_hacker"}],
            "exp": exp,
        },
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {bad_role_jwt}"}).status_code
        == 401
    )

    # 3. Malformed organizations claim type (not a list) -> 401
    bad_orgs_jwt = jwt.encode(
        {"sub": "u-1", "organizations": "org-x", "exp": exp},
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {bad_orgs_jwt}"}).status_code
        == 401
    )

    # 4. Conflicting roles for same org_id -> 401
    conflict_jwt = jwt.encode(
        {
            "sub": "u-1",
            "organization_id": "org-x",
            "role": "employee",
            "org_roles": {"org-x": "owner"},
            "exp": exp,
        },
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get("/me/meet/rooms", headers={"Authorization": f"Bearer {conflict_jwt}"}).status_code
        == 401
    )

    # 5. Inactive / pending membership must NOT grant org access (403)
    inactive_org_jwt = jwt.encode(
        {
            "sub": "u-pending",
            "organizations": [
                {"id": "org-pending", "role": "director", "status": "pending"},
                {"id": "org-disabled", "role": "owner", "is_active": False},
                {"id": "org-active", "role": "employee", "status": "active"},
            ],
            "exp": exp,
        },
        test_settings.effective_dev_jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get(
            "/organizations/org-pending/meet/rooms",
            headers={"Authorization": f"Bearer {inactive_org_jwt}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/organizations/org-disabled/meet/rooms",
            headers={"Authorization": f"Bearer {inactive_org_jwt}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/organizations/org-active/meet/rooms",
            headers={"Authorization": f"Bearer {inactive_org_jwt}"},
        ).status_code
        == 200
    )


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


def test_central_jwt_rs256_public_key_verification(tmp_path) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")

    settings = Settings(
        app_env="production",
        auth_mode="central_jwt",
        allow_dev_auth=False,
        database_url=f"sqlite:///{tmp_path / 'rs256.db'}",
        cors_allow_origins="https://app.smartoffice.local",
        smartoffice_jwt_algorithm="RS256",
        smartoffice_jwt_public_key=public_pem,
        smartoffice_jwt_issuer="smartoffice-backend",
        smartoffice_jwt_audience="smartoffice-clients",
    )
    engine = build_engine(settings.database_url)
    Base.metadata.create_all(bind=engine)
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
    rs256_token = jwt.encode(
        {
            "sub": "rsa-user-1",
            "name": "RSA User",
            "iss": "smartoffice-backend",
            "aud": "smartoffice-clients",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
            "memberships": [
                {"organizationId": "org-rsa", "role": "admin", "status": "active"}
            ],
        },
        private_pem,
        algorithm="RS256",
    )
    wrong_aud_token = jwt.encode(
        {
            "sub": "rsa-user-1",
            "iss": "smartoffice-backend",
            "aud": "wrong-audience",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_pem,
        algorithm="RS256",
    )

    missing_iss_token = jwt.encode(
        {
            "sub": "rsa-user-1",
            "aud": "smartoffice-clients",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_pem,
        algorithm="RS256",
    )
    missing_aud_token = jwt.encode(
        {
            "sub": "rsa-user-1",
            "iss": "smartoffice-backend",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_pem,
        algorithm="RS256",
    )

    with TestClient(app) as rsa_client:
        res = rsa_client.get(
            "/organizations/org-rsa/meet/rooms",
            headers={"Authorization": f"Bearer {rs256_token}"},
        )
        assert res.status_code == 200
        bad_aud = rsa_client.get(
            "/me/meet/rooms",
            headers={"Authorization": f"Bearer {wrong_aud_token}"},
        )
        assert bad_aud.status_code == 401
        no_iss = rsa_client.get(
            "/me/meet/rooms",
            headers={"Authorization": f"Bearer {missing_iss_token}"},
        )
        assert no_iss.status_code == 401
        no_aud = rsa_client.get(
            "/me/meet/rooms",
            headers={"Authorization": f"Bearer {missing_aud_token}"},
        )
        assert no_aud.status_code == 401

    app.dependency_overrides.clear()
    engine.dispose()


@pytest.mark.asyncio
async def test_central_jwt_provider_fails_closed_if_iss_or_aud_unconfigured() -> None:
    import pytest
    from app.auth.smartoffice_jwt import SmartOfficeJwtAuthProvider
    from app.core.exceptions import SmartMeetError

    secret = "salif-central-hs256-secret-key-min-32-chars"
    unvalidated_settings = Settings.model_construct(
        auth_mode="central_jwt",
        allow_dev_auth=False,
        smartoffice_jwt_algorithm="HS256",
        smartoffice_jwt_secret=secret,
        smartoffice_jwt_public_key="",
        smartoffice_jwt_issuer="",
        smartoffice_jwt_audience="smartoffice-clients",
        smartoffice_jwt_leeway_seconds=30,
    )
    provider = SmartOfficeJwtAuthProvider(unvalidated_settings)
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": "u-1", "exp": int((now + timedelta(minutes=5)).timestamp())},
        secret,
        algorithm="HS256",
    )
    with pytest.raises(SmartMeetError) as exc:
        await provider.authenticate_token(token)
    assert exc.value.status_code == 503
