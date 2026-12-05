from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.auth.smartoffice_jwt import issue_dev_jwt
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limiter
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app


TEST_LIVEKIT_KEY = "APIKeyTestOcta123456"
TEST_LIVEKIT_SECRET = "SecretTestOctaNeverExposeThisValueInResponses9876543210"
TEST_DEV_JWT_SECRET = "test-dev-jwt-secret-key-min-32-chars-long"


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    db_file = tmp_path / "test_smart_meet.db"
    return Settings(
        app_env="test",
        database_url=f"sqlite:///{db_file}",
        cors_allow_origins="http://localhost:3000",
        auth_mode="dev_jwt",
        allow_dev_auth=True,
        dev_jwt_secret=TEST_DEV_JWT_SECRET,
        livekit_url="wss://octa-nmxvt0o4.livekit.cloud",
        livekit_api_key=TEST_LIVEKIT_KEY,
        livekit_api_secret=TEST_LIVEKIT_SECRET,
        livekit_token_ttl_seconds=900,
        turn_urls="turns:turn.example.org:5349",
        turn_secret="turn-test-secret-never-leak",
        google_calendar_api_enabled=False,
        rate_limit_token_per_minute=20,
    )


@pytest.fixture
def db_session(test_settings: Settings) -> Generator[Session, None, None]:
    engine = build_engine(test_settings.database_url, echo=False)
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture
def client(
    test_settings: Settings,
    db_session: Session,
) -> Generator[TestClient, None, None]:
    rate_limiter.reset()
    app = create_app(test_settings)

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    rate_limiter.reset()


def make_auth_header(
    settings: Settings,
    *,
    user_id: str,
    display_name: str,
    organizations: list[dict] | None = None,
) -> dict[str, str]:
    token, _ = issue_dev_jwt(
        settings,
        user_id=user_id,
        display_name=display_name,
        email=f"{user_id}@octa.test",
        organizations=organizations or [],
    )
    return {"Authorization": f"Bearer {token}"}
