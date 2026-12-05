from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from fastapi import status
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.auth.smartoffice_jwt import issue_dev_jwt
from app.core.config import Settings, get_settings
from app.core.exceptions import SmartMeetError
from app.core.rate_limit import rate_limiter
from app.db.base import Base
from app.db.session import build_engine, get_db
from app.main import create_app
from app.services.livekit_service import (
    LiveKitAdminAdapter,
    LiveKitSyncResult,
    get_livekit_admin_adapter,
)


TEST_LIVEKIT_KEY = "APIKeyTestOcta123456"
TEST_LIVEKIT_SECRET = "SecretTestOctaNeverExposeThisValueInResponses9876543210"
TEST_DEV_JWT_SECRET = "test-dev-jwt-secret-key-min-32-chars-long"
TEST_OAUTH_ENCRYPTION_SECRET = "test-meet-oauth-encryption-key-minimum-32-chars"


class SpyLiveKitAdminAdapter(LiveKitAdminAdapter):
    """Deterministic test spy for LiveKit RoomService server-side sync calls."""

    def __init__(self) -> None:
        self.deleted_rooms: list[str] = []
        self.removed_participants: list[tuple[str, str]] = []
        self.fail_delete_with: SmartMeetError | None = None
        self.fail_remove_with: SmartMeetError | None = None
        self.simulate_already_absent: bool = False

    async def delete_room(self, sfu_room_name: str) -> LiveKitSyncResult:
        if self.fail_delete_with is not None:
            raise self.fail_delete_with
        self.deleted_rooms.append(sfu_room_name)
        if self.simulate_already_absent:
            return LiveKitSyncResult(
                synced=True,
                already_absent=True,
                detail="room_not_found_on_sfu",
            )
        return LiveKitSyncResult(synced=True, already_absent=False, detail="room_deleted")

    async def remove_participant(self, sfu_room_name: str, identity: str) -> LiveKitSyncResult:
        if self.fail_remove_with is not None:
            raise self.fail_remove_with
        self.removed_participants.append((sfu_room_name, identity))
        if self.simulate_already_absent:
            return LiveKitSyncResult(
                synced=True,
                already_absent=True,
                detail="participant_or_room_not_found_on_sfu",
            )
        return LiveKitSyncResult(
            synced=True,
            already_absent=False,
            detail="participant_removed",
        )


@pytest.fixture
def spy_livekit_admin() -> SpyLiveKitAdminAdapter:
    return SpyLiveKitAdminAdapter()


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
        meet_oauth_encryption_key=TEST_OAUTH_ENCRYPTION_SECRET,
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
    spy_livekit_admin: SpyLiveKitAdminAdapter,
) -> Generator[TestClient, None, None]:
    rate_limiter.reset()
    app = create_app(test_settings)

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_livekit_admin_adapter] = lambda: spy_livekit_admin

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
