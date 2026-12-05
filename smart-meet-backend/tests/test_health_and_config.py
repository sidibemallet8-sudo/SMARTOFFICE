from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.conftest import TEST_DEV_JWT_SECRET, TEST_LIVEKIT_KEY, TEST_LIVEKIT_SECRET


def test_health_endpoints_do_not_expose_secrets(client: TestClient) -> None:
    for path in ("/", "/health", "/health/database", "/openapi.json"):
        resp = client.get(path)
        assert resp.status_code == 200
        body_text = resp.text
        assert TEST_LIVEKIT_SECRET not in body_text
        assert TEST_LIVEKIT_KEY not in body_text
        assert TEST_DEV_JWT_SECRET not in body_text
        assert "turn-test-secret-never-leak" not in body_text

    health = client.get("/health").json()
    assert health["status"] == "ok"
    assert health["livekitConfigured"] is True
    assert health["signalingUrl"] == "wss://octa-nmxvt0o4.livekit.cloud"
    assert health["googleCalendarApiEnabled"] is False


def test_production_forbids_wildcard_cors() -> None:
    settings = Settings(app_env="production", cors_allow_origins="*")
    with pytest.raises(ValueError, match="Wildcard CORS"):
        _ = settings.cors_origins_list


def test_production_disables_dev_auth_route() -> None:
    prod_settings = Settings(
        app_env="production",
        auth_mode="central_jwt",
        allow_dev_auth=True,
        cors_allow_origins="https://app.smartoffice.local",
        smartoffice_jwt_secret="super-secure-production-secret-32chars",
    )
    prod_app = create_app(prod_settings)
    with TestClient(prod_app) as prod_client:
        res = prod_client.post(
            "/auth/dev/token",
            json={"userId": "u1", "displayName": "Hacker"},
        )
        assert res.status_code == 404


def test_invalid_livekit_url_rejected() -> None:
    with pytest.raises(ValueError, match="ws:// or wss://"):
        Settings(livekit_url="https://not-a-websocket.example.com")
