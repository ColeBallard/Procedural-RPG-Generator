"""Stage 2 coverage: FastAPI schemas, SQLite default, signup, seed retry, 413."""
from datetime import datetime
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from werkzeug.security import generate_password_hash

from app.db import mysql_url_from_env, reset_engine, resolve_database_url
from app.orm import Base, Seed, User
from tests.helpers import make_app, make_client


@pytest.fixture
def session_factory():
    engine = create_engine(
        'sqlite:///:memory:',
        connect_args={'check_same_thread': False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)


def test_openapi_docs_are_exposed(session_factory):
    client = make_client(session_factory)
    docs = client.get('/docs')
    assert docs.status_code == 200
    spec = client.get('/openapi.json')
    assert spec.status_code == 200
    paths = spec.get_json()['paths']
    assert '/auth/signup' in paths
    assert '/create_seed' in paths
    assert '/api/seed/{seed_id}/turn' in paths
    assert '/api/seed/{seed_id}/turn/stream' in paths


def test_sqlite_fallback_when_db_env_missing(monkeypatch, tmp_path):
    monkeypatch.delenv('DATABASE_URL', raising=False)
    monkeypatch.delenv('JAWSDB_URL', raising=False)
    monkeypatch.delenv('DB_HOST', raising=False)
    monkeypatch.delenv('DB_USER', raising=False)
    monkeypatch.delenv('DB_PASS', raising=False)
    monkeypatch.delenv('DB_NAME', raising=False)
    reset_engine()
    url = resolve_database_url()
    assert url.startswith('sqlite:///')
    assert url.endswith('/instance/rpg.db')
    assert url.split('sqlite:///')[1].startswith('/')


def test_database_url_takes_precedence(monkeypatch):
    monkeypatch.setenv('DATABASE_URL', 'sqlite:////tmp/custom-rpg.db')
    monkeypatch.setenv('DB_HOST', '127.0.0.1')
    monkeypatch.setenv('DB_USER', 'rpg')
    monkeypatch.setenv('DB_NAME', 'procedural_rpg')
    assert resolve_database_url() == 'sqlite:////tmp/custom-rpg.db'


def test_jawsdb_mysql_url_uses_pymysql(monkeypatch):
    monkeypatch.delenv('DATABASE_URL', raising=False)
    monkeypatch.setenv(
        'JAWSDB_URL',
        'mysql://jaws:secret@host.example:3306/heroku_db',
    )
    assert resolve_database_url() == (
        'mysql+pymysql://jaws:secret@host.example:3306/heroku_db'
    )


def test_database_url_mysql_scheme_rewrites_to_pymysql(monkeypatch):
    monkeypatch.setenv(
        'DATABASE_URL',
        'mysql://heroku:secret@host.example:3306/heroku_db',
    )
    monkeypatch.setenv(
        'JAWSDB_URL',
        'mysql://ignored:secret@other.example:3306/other_db',
    )
    assert resolve_database_url() == (
        'mysql+pymysql://heroku:secret@host.example:3306/heroku_db'
    )


def test_mysql_credentials_are_url_encoded(monkeypatch):
    monkeypatch.delenv('DATABASE_URL', raising=False)
    monkeypatch.delenv('JAWSDB_URL', raising=False)
    monkeypatch.setenv('DB_HOST', 'db.example')
    monkeypatch.setenv('DB_USER', 'rpg@user')
    monkeypatch.setenv('DB_PASS', 'p@ss:w/ord#1')
    monkeypatch.setenv('DB_NAME', 'procedural_rpg')
    monkeypatch.setenv('DB_PORT', '3306')
    url = mysql_url_from_env()
    assert url is not None
    assert 'rpg%40user' in url
    assert 'p%40ss%3Aw%2Ford%231' in url
    assert resolve_database_url() == url


def test_orm_import_does_not_require_db_env(monkeypatch):
    monkeypatch.delenv('DATABASE_URL', raising=False)
    monkeypatch.delenv('DB_HOST', raising=False)
    monkeypatch.delenv('DB_USER', raising=False)
    monkeypatch.delenv('DB_NAME', raising=False)
    import importlib
    import app.orm as orm
    importlib.reload(orm)
    assert orm.Base is not None


def _signup(client, **overrides):
    payload = {
        'username': 'hero',
        'email': 'hero@example.com',
        'password': 'password1',
    }
    payload.update(overrides)
    return client.post('/auth/signup', json=payload)


def test_signup_valid_payload_creates_account(session_factory):
    client = make_client(session_factory)
    resp = _signup(client)
    assert resp.status_code == 201
    assert resp.get_json()['success'] is True
    s = session_factory()
    assert s.query(User).filter(User.username == 'hero').first() is not None
    s.close()


@pytest.mark.parametrize('payload', [
    {'email': 'hero@example.com', 'password': 'password1'},
    {'username': 'hero', 'password': 'password1'},
    {'username': 'hero', 'email': 'hero@example.com'},
])
def test_signup_missing_fields_return_400(session_factory, payload):
    client = make_client(session_factory)
    resp = client.post('/auth/signup', json=payload)
    assert resp.status_code == 400
    assert resp.get_json()['success'] is False


@pytest.mark.parametrize('field,value', [
    ('username', 123),
    ('email', ['hero@example.com']),
    ('password', {'pw': 'password1'}),
])
def test_signup_non_string_fields_return_400(session_factory, field, value):
    client = make_client(session_factory)
    resp = _signup(client, **{field: value})
    assert resp.status_code == 400
    assert resp.status_code != 500


def test_signup_short_password_rejected(session_factory):
    client = make_client(session_factory)
    resp = _signup(client, password='short')
    assert resp.status_code == 400


def test_signup_overlong_username_and_email_rejected(session_factory):
    client = make_client(session_factory)
    assert _signup(client, username='u' * 65).status_code == 400
    long_email = ('a' * 120) + '@example.com'
    assert len(long_email) > 128
    assert _signup(client, email=long_email).status_code == 400


def test_signup_invalid_email_rejected(session_factory):
    client = make_client(session_factory)
    resp = _signup(client, email='not-an-email')
    assert resp.status_code == 400


def test_create_seed_retries_after_integrity_error(session_factory):
    s = session_factory()
    s.add(Seed(id=111111, current_turn=1, created_at=datetime.now(), updated_at=datetime.now()))
    s.commit()
    s.close()

    client = make_client(session_factory)
    ids = iter([111111, 222222])

    with patch('app.orm.random.randint', side_effect=lambda a, b: next(ids)):
        resp = client.post('/create_seed')
    assert resp.status_code == 201
    body = resp.get_json()
    assert body['status'] == 'success'
    assert body['seed_id'] == 222222


def test_oversized_request_returns_413(session_factory):
    app = make_app(session_factory, MAX_CONTENT_LENGTH=64)
    from tests.helpers import CompatClient
    client = CompatClient(app)
    resp = client.post(
        '/analyze_stereotype',
        data=b'{"image_data": "' + (b'a' * 200) + b'"}',
        content_type='application/json',
    )
    assert resp.status_code == 413


def test_login_accepts_werkzeug_password_hash(session_factory):
    s = session_factory()
    s.add(User(
        username='hero',
        email='hero@example.com',
        password_hash=generate_password_hash('password1'),
    ))
    s.commit()
    s.close()
    client = make_client(session_factory)
    resp = client.post('/auth/login', json={'username': 'hero', 'password': 'password1'})
    assert resp.status_code == 200
    assert resp.get_json()['success'] is True
    check = client.get('/auth/check')
    assert check.get_json()['authenticated'] is True
