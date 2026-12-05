from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect


def test_alembic_upgrade_and_downgrade_cycle(tmp_path: Path) -> None:
    db_path = tmp_path / "alembic_cycle.db"
    db_url = f"sqlite:///{db_path}"

    backend_root = Path(__file__).resolve().parent.parent
    alembic_cfg = Config(str(backend_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_root / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    command.upgrade(alembic_cfg, "head")

    engine = create_engine(db_url)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    expected = {
        "meet_rooms",
        "meet_participants",
        "meet_access_requests",
        "meet_sessions",
        "meet_events",
        "meet_oauth_states",
        "meet_oauth_connections",
        "alembic_version",
    }
    assert expected.issubset(tables)
    event_columns = {col["name"] for col in inspector.get_columns("meet_events")}
    assert "webhook_event_id" in event_columns
    engine.dispose()

    command.downgrade(alembic_cfg, "20261205_0001")
    engine_mid = create_engine(db_url)
    mid_tables = set(inspect(engine_mid).get_table_names())
    assert "meet_oauth_states" not in mid_tables
    assert "meet_oauth_connections" not in mid_tables
    assert "meet_rooms" in mid_tables
    engine_mid.dispose()

    command.downgrade(alembic_cfg, "base")

    engine2 = create_engine(db_url)
    remaining = set(inspect(engine2).get_table_names())
    assert "meet_rooms" not in remaining
    assert "meet_participants" not in remaining
    engine2.dispose()

    command.upgrade(alembic_cfg, "head")
