"""Legacy MySQL signed INT keys must upgrade before create_all.

MySQL errno 3780 fires when a new unsigned FK (for example
``UserSettings.user_id``) references a leftover signed ``Users.id``.
These tests cover SQLite no-ops, fresh MySQL, and a signed-INT legacy
schema with existing rows.
"""
from __future__ import annotations

import os
from urllib.parse import urlparse, urlunparse

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import OperationalError

from app.db import reset_engine
from app.orm import Base, UserSettings
from app.startup import (
    apply_schema_migrations,
    ensure_mysql_unsigned_ids,
    mysql_signed_id_columns,
)
from scripts.app_setup import main as app_setup_main


MYSQL_TEST_URL = (os.getenv("MYSQL_TEST_URL") or "").strip()


def _mysql_available() -> bool:
    if not MYSQL_TEST_URL:
        return False
    try:
        engine = create_engine(MYSQL_TEST_URL)
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        engine.dispose()
        return True
    except Exception:
        return False


requires_mysql = pytest.mark.skipif(
    not _mysql_available(),
    reason="MYSQL_TEST_URL is unset or MySQL is unreachable",
)


def _column_type(engine, table, column) -> str:
    with engine.connect() as conn:
        row = conn.execute(text(f"SHOW COLUMNS FROM `{table}` LIKE :col"),
                           {"col": column}).mappings().first()
    assert row is not None, f"{table}.{column} is missing"
    return str(row["Type"]).lower()


def _fk_names(engine, table) -> set[str]:
    inspector = inspect(engine)
    names = set()
    for fk in inspector.get_foreign_keys(table):
        if fk.get("name"):
            names.add(fk["name"])
    return names


def _admin_engine():
    """Connect without selecting a database so tests can CREATE/DROP DATABASE."""
    parsed = urlparse(MYSQL_TEST_URL)
    admin_url = urlunparse(parsed._replace(path="/"))
    return create_engine(admin_url)


def _database_url(db_name: str) -> str:
    parsed = urlparse(MYSQL_TEST_URL)
    return urlunparse(parsed._replace(path=f"/{db_name}"))


@pytest.fixture
def mysql_db():
    """Yield a SQLAlchemy URL for an empty disposable MySQL database."""
    db_name = f"rpg_unsigned_{os.getpid()}_{os.urandom(3).hex()}"
    admin = _admin_engine()
    with admin.connect() as conn:
        conn.execute(text(f"CREATE DATABASE `{db_name}`"))
        conn.commit()
    url = _database_url(db_name)
    try:
        yield url
    finally:
        with admin.connect() as conn:
            conn.execute(text(f"DROP DATABASE IF EXISTS `{db_name}`"))
            conn.commit()
        admin.dispose()
        reset_engine()


def _install_legacy_signed_schema(engine):
    """Minimal pre-unsigned schema: signed INT keys, FKs, and live rows."""
    with engine.begin() as conn:
        conn.execute(text("SET FOREIGN_KEY_CHECKS=0"))
        for table in (
            "UserSettings", "Characters", "Seeds", "Users",
        ):
            conn.execute(text(f"DROP TABLE IF EXISTS `{table}`"))
        conn.execute(text("SET FOREIGN_KEY_CHECKS=1"))
        conn.execute(text("""
            CREATE TABLE Users (
              id INT NOT NULL AUTO_INCREMENT,
              username VARCHAR(64) NOT NULL,
              email VARCHAR(128) NOT NULL,
              password_hash VARCHAR(255) NOT NULL,
              created_at DATETIME,
              updated_at DATETIME,
              PRIMARY KEY (id),
              UNIQUE KEY username (username),
              UNIQUE KEY email (email)
            )
        """))
        conn.execute(text("""
            CREATE TABLE Seeds (
              id INT NOT NULL,
              user_id INT DEFAULT NULL,
              created_at DATETIME,
              updated_at DATETIME,
              current_date_time DATETIME,
              current_turn INT DEFAULT 1,
              PRIMARY KEY (id),
              KEY idx_seeds_user_id (user_id),
              CONSTRAINT fk_seeds_user_id
                FOREIGN KEY (user_id) REFERENCES Users(id)
            )
        """))
        conn.execute(text("""
            CREATE TABLE Characters (
              id INT NOT NULL AUTO_INCREMENT,
              seed_id INT NOT NULL,
              name VARCHAR(64),
              PRIMARY KEY (id),
              CONSTRAINT fk_characters_seed_id
                FOREIGN KEY (seed_id) REFERENCES Seeds(id)
            )
        """))
        conn.execute(text("""
            INSERT INTO Users (username, email, password_hash)
            VALUES ('legacy', 'legacy@example.com', 'hash')
        """))
        conn.execute(text(
            "INSERT INTO Seeds (id, user_id, current_turn) "
            "VALUES (123456, 1, 1)"
        ))
        conn.execute(text(
            "INSERT INTO Characters (seed_id, name) VALUES (123456, 'Aria')"
        ))


def test_sqlite_unsigned_reconcile_is_noop(tmp_path):
    url = f"sqlite:///{tmp_path / 'local.db'}"
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    ensure_mysql_unsigned_ids(engine)
    apply_schema_migrations(engine)
    assert mysql_signed_id_columns(engine) == []
    tables = set(inspect(engine).get_table_names())
    assert "Users" in tables
    assert "UserSettings" in tables
    engine.dispose()


def test_sqlite_app_setup_still_initializes(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'setup.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setenv("AUTO_MIGRATE", "1")
    monkeypatch.setenv("AUTO_SEED_NAMES", "0")
    reset_engine()
    assert app_setup_main() == 0
    engine = create_engine(url)
    tables = set(inspect(engine).get_table_names())
    assert "Users" in tables
    assert "UserSettings" in tables
    engine.dispose()
    reset_engine()


@requires_mysql
def test_legacy_create_all_fails_without_reconcile(mysql_db):
    engine = create_engine(mysql_db)
    _install_legacy_signed_schema(engine)
    with pytest.raises(OperationalError) as excinfo:
        Base.metadata.create_all(engine)
    message = str(excinfo.value)
    assert "3780" in message
    assert "incompatible" in message.lower()
    engine.dispose()


@requires_mysql
def test_legacy_signed_ids_upgrade_and_keep_rows(mysql_db):
    engine = create_engine(mysql_db)
    _install_legacy_signed_schema(engine)

    assert ("Users", "id") in mysql_signed_id_columns(engine)
    ensure_mysql_unsigned_ids(engine)
    assert mysql_signed_id_columns(engine) == []

    assert "unsigned" in _column_type(engine, "Users", "id")
    assert "unsigned" in _column_type(engine, "Seeds", "id")
    assert "unsigned" in _column_type(engine, "Seeds", "user_id")
    assert "unsigned" in _column_type(engine, "Characters", "seed_id")

    with engine.connect() as conn:
        user = conn.execute(text(
            "SELECT id, username FROM Users WHERE username='legacy'"
        )).one()
        seed = conn.execute(text(
            "SELECT id, user_id FROM Seeds WHERE id=123456"
        )).one()
        character = conn.execute(text(
            "SELECT name, seed_id FROM Characters WHERE name='Aria'"
        )).one()
    assert user.id == 1
    assert seed.user_id == 1
    assert character.seed_id == 123456

    assert "fk_seeds_user_id" in _fk_names(engine, "Seeds")
    assert "fk_characters_seed_id" in _fk_names(engine, "Characters")

    # Second pass is a no-op.
    ensure_mysql_unsigned_ids(engine)
    assert mysql_signed_id_columns(engine) == []
    engine.dispose()


@requires_mysql
def test_app_setup_upgrades_legacy_mysql_and_creates_user_settings(
    mysql_db, monkeypatch
):
    engine = create_engine(mysql_db)
    _install_legacy_signed_schema(engine)
    engine.dispose()

    monkeypatch.setenv("DATABASE_URL", mysql_db)
    monkeypatch.setenv("AUTO_MIGRATE", "1")
    monkeypatch.setenv("AUTO_SEED_NAMES", "0")
    reset_engine()

    assert app_setup_main() == 0

    engine = create_engine(mysql_db)
    tables = set(inspect(engine).get_table_names())
    assert "UserSettings" in tables
    assert mysql_signed_id_columns(engine) == []
    assert "unsigned" in _column_type(engine, "Users", "id")
    assert "unsigned" in _column_type(engine, "UserSettings", "user_id")
    assert "unsigned" in _column_type(engine, "UserSettings", "id")

    with engine.connect() as conn:
        count = conn.execute(text("SELECT COUNT(*) FROM Users")).scalar()
        username = conn.execute(text(
            "SELECT username FROM Users WHERE id=1"
        )).scalar()
        # Inserting a UserSettings row proves the new FK is usable.
        conn.execute(text(
            "INSERT INTO UserSettings (user_id, provider) VALUES (1, 'xai')"
        ))
        conn.commit()
    assert count == 1
    assert username == "legacy"

    # Idempotent re-run.
    reset_engine()
    assert app_setup_main() == 0
    engine.dispose()
    reset_engine()


@requires_mysql
def test_fresh_mysql_app_setup_creates_unsigned_schema(mysql_db, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", mysql_db)
    monkeypatch.setenv("AUTO_MIGRATE", "1")
    monkeypatch.setenv("AUTO_SEED_NAMES", "0")
    reset_engine()

    assert app_setup_main() == 0

    engine = create_engine(mysql_db)
    tables = set(inspect(engine).get_table_names())
    assert "Users" in tables
    assert "UserSettings" in tables
    assert mysql_signed_id_columns(engine) == []
    assert "unsigned" in _column_type(engine, "Users", "id")
    assert "unsigned" in _column_type(engine, "UserSettings", "user_id")
    engine.dispose()
    reset_engine()


@requires_mysql
def test_already_unsigned_mysql_is_noop(mysql_db):
    engine = create_engine(mysql_db)
    Base.metadata.create_all(engine)
    before = _column_type(engine, "Users", "id")
    ensure_mysql_unsigned_ids(engine)
    after = _column_type(engine, "Users", "id")
    assert "unsigned" in before
    assert before == after
    assert mysql_signed_id_columns(engine) == []
    engine.dispose()


@requires_mysql
def test_user_settings_create_succeeds_after_users_id_upgrade(mysql_db):
    """Exact production shape: signed Users.id, UserSettings missing."""
    engine = create_engine(mysql_db)
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE Users (
              id INT NOT NULL AUTO_INCREMENT,
              username VARCHAR(64) NOT NULL,
              email VARCHAR(128) NOT NULL,
              password_hash VARCHAR(255) NOT NULL,
              created_at DATETIME,
              updated_at DATETIME,
              PRIMARY KEY (id),
              UNIQUE KEY username (username),
              UNIQUE KEY email (email)
            )
        """))
        conn.execute(text("""
            INSERT INTO Users (username, email, password_hash)
            VALUES ('hero', 'hero@example.com', 'hash')
        """))

    with pytest.raises(OperationalError) as excinfo:
        UserSettings.__table__.create(engine)
    assert "3780" in str(excinfo.value)

    ensure_mysql_unsigned_ids(engine)
    UserSettings.__table__.create(engine)
    with engine.connect() as conn:
        conn.execute(text(
            "INSERT INTO UserSettings (user_id, provider) VALUES (1, 'xai')"
        ))
        conn.commit()
        username = conn.execute(text(
            "SELECT username FROM Users WHERE id=1"
        )).scalar()
    assert username == "hero"
    engine.dispose()
