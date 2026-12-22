"""Database URL resolution and lazy SQLAlchemy engine creation.

Engine creation is deferred until first use so importing ``app.orm`` or
``app`` never requires MySQL credentials. Resolution order:

1. ``DATABASE_URL`` when set
2. ``JAWSDB_URL`` (Heroku JawsDB add-on) when ``DATABASE_URL`` is unset
3. MySQL from ``DB_HOST`` / ``DB_USER`` / ``DB_PASS`` / ``DB_NAME``
4. SQLite fallback at ``<repo>/instance/rpg.db`` (absolute path)

Heroku and JawsDB publish ``mysql://`` URLs. SQLAlchemy maps that scheme
to MySQLdb, which this app does not install, so ``mysql://`` and
``mysql+mysqldb://`` are rewritten to ``mysql+pymysql://``.
"""
from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

load_dotenv()

_engine: Engine | None = None
_session_factory = None

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = PROJECT_ROOT / "instance" / "rpg.db"


def default_sqlite_url() -> str:
    """Absolute SQLite URL so the file does not depend on the process cwd."""
    DEFAULT_SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{DEFAULT_SQLITE_PATH}"


def mysql_url_from_env() -> str | None:
    """Build a MySQL URL from ``DB_*`` env vars, or ``None`` if incomplete."""
    host = os.getenv("DB_HOST")
    user = os.getenv("DB_USER")
    password = os.getenv("DB_PASS")
    database = os.getenv("DB_NAME")
    port = os.getenv("DB_PORT") or "3306"
    if not (host and user and database):
        return None
    user_enc = quote_plus(user)
    pass_enc = quote_plus(password or "")
    return f"mysql+pymysql://{user_enc}:{pass_enc}@{host}:{port}/{database}"


def normalize_database_url(url: str) -> str:
    """Rewrite bare MySQL URLs to the PyMySQL dialect this app installs."""
    if url.startswith("mysql://"):
        return "mysql+pymysql://" + url[len("mysql://"):]
    if url.startswith("mysql+mysqldb://"):
        return "mysql+pymysql://" + url[len("mysql+mysqldb://"):]
    return url


def resolve_database_url() -> str:
    """Return the SQLAlchemy URL for this process."""
    explicit = (os.getenv("DATABASE_URL") or "").strip()
    if explicit:
        return normalize_database_url(explicit)
    jawsdb = (os.getenv("JAWSDB_URL") or "").strip()
    if jawsdb:
        return normalize_database_url(jawsdb)
    mysql = mysql_url_from_env()
    if mysql:
        return mysql
    return default_sqlite_url()


def _engine_kwargs(url: str) -> dict:
    if url.startswith("sqlite:"):
        return {"connect_args": {"check_same_thread": False}}
    return {"pool_size": 3, "max_overflow": 2}


def get_engine() -> Engine:
    """Create the process-wide engine on first use."""
    global _engine, _session_factory
    if _engine is None:
        url = resolve_database_url()
        _engine = create_engine(url, **_engine_kwargs(url))
        _session_factory = sessionmaker(bind=_engine)
    return _engine


def get_session_factory():
    get_engine()
    return _session_factory


def reset_engine() -> None:
    """Dispose the cached engine. Used by tests that swap DATABASE_URL."""
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _session_factory = None


def __getattr__(name: str):
    # ``from app.db import engine`` stays lazy: the attribute is resolved
    # on first access rather than at import time.
    if name == "engine":
        return get_engine()
    if name == "Session":
        return get_session_factory()
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
