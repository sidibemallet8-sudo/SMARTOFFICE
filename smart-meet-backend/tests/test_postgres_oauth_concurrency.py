from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import timedelta
import os
import threading
import uuid

import httpx
import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import sessionmaker

from app.auth.interfaces import AuthenticatedUser
from app.core.config import Settings
from app.core.exceptions import SmartMeetError
from app.db.base import Base, utc_now
from app.db.models import MeetOAuthState
from app.services.google_meet_service import GoogleMeetExternalService


POSTGRES_TEST_URL = os.getenv("SMART_MEET_TEST_POSTGRES_URL", "").strip()

pytestmark = pytest.mark.skipif(
    not POSTGRES_TEST_URL,
    reason=(
        "SMART_MEET_TEST_POSTGRES_URL non défini : test d'intégration PostgreSQL "
        "non exécuté (aucun serveur PostgreSQL local disponible dans ce conteneur)."
    ),
)


@contextmanager
def _isolated_postgres_schema(pg_url: str, *, isolation_level: str):
    if not pg_url.startswith("postgresql"):
        raise AssertionError(
            "SMART_MEET_TEST_POSTGRES_URL doit pointer vers une instance PostgreSQL (postgresql+psycopg://...)."
        )

    schema_name = f"smartmeet_it_{uuid.uuid4().hex[:12]}"
    admin_engine = create_engine(pg_url, isolation_level="AUTOCOMMIT", pool_pre_ping=True)
    with admin_engine.connect() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema_name}"'))

    test_engine = create_engine(
        pg_url,
        isolation_level=isolation_level,
        pool_pre_ping=True,
        connect_args={"options": f"-csearch_path={schema_name}"},
    )
    Base.metadata.create_all(bind=test_engine)
    SessionLocal = sessionmaker(
        bind=test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    try:
        yield SessionLocal
    finally:
        test_engine.dispose()
        with admin_engine.connect() as conn:
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'))
        admin_engine.dispose()


def _build_pg_oauth_settings(pg_url: str) -> Settings:
    return Settings(
        _env_file=None,
        app_env="test",
        database_url=pg_url,
        cors_allow_origins="http://localhost:3000",
        auth_mode="dev_jwt",
        allow_dev_auth=True,
        google_calendar_api_enabled=True,
        google_oauth_client_id="pg-it-client-id.apps.googleusercontent.com",
        google_oauth_client_secret="GOCSPX-pg-it-secret",
        google_oauth_redirect_uri="http://localhost:8010/me/meet/oauth/google/callback",
        frontend_oauth_return_url="http://localhost:3000/tools/meet",
        meet_oauth_encryption_key="pg-it-oauth-encryption-key-min-32-chars",
    )


@pytest.mark.parametrize("isolation_level", ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"])
def test_postgres_concurrent_oauth_state_consumption(isolation_level: str) -> None:
    """Real PostgreSQL concurrency test with two independent sessions and barrier synchronization."""
    with _isolated_postgres_schema(POSTGRES_TEST_URL, isolation_level=isolation_level) as SessionLocal:
        settings = _build_pg_oauth_settings(POSTGRES_TEST_URL)

        setup_session = SessionLocal()
        try:
            user = AuthenticatedUser(user_id="pg-race-user", display_name="PG Race User")
            started = GoogleMeetExternalService(settings).start_oauth_flow(
                db=setup_session,
                user=user,
            )
            setup_session.add(
                MeetOAuthState(
                    state_token="pg-expired-state-123",
                    user_id="pg-race-user",
                    provider="google",
                    code_verifier="dummy-verifier",
                    return_to="http://localhost:3000/tools/meet",
                    expires_at=utc_now() - timedelta(minutes=1),
                )
            )
            setup_session.commit()
        finally:
            setup_session.close()

        exchange_lock = threading.Lock()
        exchange_calls = 0

        def _transport_handler(request: httpx.Request) -> httpx.Response:
            nonlocal exchange_calls
            if str(request.url) == "https://oauth2.googleapis.com/token":
                with exchange_lock:
                    exchange_calls += 1
                return httpx.Response(
                    200,
                    json={
                        "access_token": "ya29.pg-race-access",
                        "refresh_token": "1//pg-race-refresh",
                        "expires_in": 3600,
                    },
                )
            if str(request.url) == "https://www.googleapis.com/oauth2/v2/userinfo":
                return httpx.Response(200, json={"email": "pg-race@octa.test"})
            raise AssertionError(f"Unexpected URL: {request.url}")

        barrier = threading.Barrier(2, timeout=10)

        def _worker() -> tuple[str, int]:
            session = SessionLocal()
            try:
                service = GoogleMeetExternalService(
                    settings,
                    transport=httpx.MockTransport(_transport_handler),
                )
                barrier.wait()
                status_obj, _ = asyncio.run(
                    service.handle_oauth_callback(
                        db=session,
                        state=started.state,
                        code="4/0PgRaceCode",
                        error=None,
                    )
                )
                return ("ok", 200 if status_obj.connected else 500)
            except SmartMeetError as exc:
                return ("err", exc.status_code)
            finally:
                session.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_worker)
            f2 = pool.submit(_worker)
            results = [f1.result(), f2.result()]

        ok_results = [r for r in results if r == ("ok", 200)]
        rejected_results = [r for r in results if r[0] == "err" and r[1] in {400, 409}]
        assert len(ok_results) == 1
        assert len(rejected_results) == 1
        assert exchange_calls == 1

        # Verify no double consumption is possible sequentially afterwards
        replay_session = SessionLocal()
        try:
            replay_svc = GoogleMeetExternalService(
                settings,
                transport=httpx.MockTransport(_transport_handler),
            )
            with pytest.raises(SmartMeetError) as replay_exc:
                asyncio.run(
                    replay_svc.handle_oauth_callback(
                        db=replay_session,
                        state=started.state,
                        code="4/0PgRaceCodeReplay",
                        error=None,
                    )
                )
            assert replay_exc.value.status_code == 400
            assert exchange_calls == 1

            # Verify expired state is rejected and remains unused
            with pytest.raises(SmartMeetError) as exp_exc:
                asyncio.run(
                    replay_svc.handle_oauth_callback(
                        db=replay_session,
                        state="pg-expired-state-123",
                        code="4/0PgExpiredCode",
                        error=None,
                    )
                )
            assert exp_exc.value.status_code == 400
            exp_row = replay_session.scalar(
                select(MeetOAuthState).where(MeetOAuthState.state_token == "pg-expired-state-123")
            )
            assert exp_row is not None
            assert exp_row.used_at is None
        finally:
            replay_session.close()
