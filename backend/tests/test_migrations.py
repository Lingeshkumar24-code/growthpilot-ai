"""Migration tests run against a temporary SQLite file with seeded rows, never the app's own database."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

BACKEND = Path(__file__).resolve().parents[1]


def alembic_config() -> Config:
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    return config


def lead_indexes(engine) -> set[str]:
    return {index["name"] for index in inspect(engine).get_indexes("leads")}


def test_upgrade_and_downgrade_keep_existing_rows(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'upgrade.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = alembic_config()
    engine = create_engine(url)

    command.upgrade(config, "0001")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO organizations (id, name, created_at) VALUES ('org-1', 'Acme', CURRENT_TIMESTAMP)"
        ))
        conn.execute(text(
            "INSERT INTO users (id, email, name, password_hash, created_at) "
            "VALUES ('user-1', 'a@example.com', 'Asha', 'pbkdf2_sha256$1$00$00', CURRENT_TIMESTAMP)"
        ))
        conn.execute(text(
            "INSERT INTO leads (id, org_id, name, stage, created_at, updated_at) "
            "VALUES ('lead-1', 'org-1', 'Ravi Kumar', 'qualified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        ))
    assert "ix_leads_created_at" not in lead_indexes(engine)

    command.upgrade(config, "head")
    assert "ix_leads_created_at" in lead_indexes(engine)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM leads")).scalar() == 1
        assert conn.execute(text("SELECT name FROM leads WHERE id = 'lead-1'")).scalar() == "Ravi Kumar"
        assert conn.execute(text("SELECT count(*) FROM users")).scalar() == 1
        assert conn.execute(text("SELECT count(*) FROM organizations")).scalar() == 1

    command.downgrade(config, "0001")
    assert "ix_leads_created_at" not in lead_indexes(engine)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM leads")).scalar() == 1
    engine.dispose()


def test_migrated_schema_matches_the_models(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'schema.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    command.upgrade(alembic_config(), "head")
    engine = create_engine(url)
    tables = set(inspect(engine).get_table_names())
    from app.db import Base
    import app.models  # noqa: F401
    assert set(Base.metadata.tables) <= tables
    engine.dispose()
