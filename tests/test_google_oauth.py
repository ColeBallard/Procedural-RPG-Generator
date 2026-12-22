"""Google OAuth routes, account linking, and password-login safety."""
from urllib.parse import parse_qs, urlparse

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from werkzeug.security import generate_password_hash

from app.google_oauth import (
    GOOGLE_AUTH_URL,
    OAUTH_STATE_KEY,
    allocate_username,
    username_base_from_profile,
)
from app.orm import UNUSABLE_PASSWORD_HASH, Base, User
from app.session_cookie import SESSION_COOKIE_NAME, load_session
from app.startup import ensure_users_google_oauth_schema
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


@pytest.fixture
def google_env(monkeypatch):
    monkeypatch.setenv('GOOGLE_CLIENT_ID', 'test-client-id.apps.googleusercontent.com')
    monkeypatch.setenv('GOOGLE_CLIENT_SECRET', 'test-client-secret')
    monkeypatch.delenv('GOOGLE_REDIRECT_URI', raising=False)


@pytest.fixture
def no_google_env(monkeypatch):
    monkeypatch.delenv('GOOGLE_CLIENT_ID', raising=False)
    monkeypatch.delenv('GOOGLE_CLIENT_SECRET', raising=False)
    monkeypatch.delenv('GOOGLE_REDIRECT_URI', raising=False)


def _session_from_client(client):
    cookie = client._client.cookies.get(SESSION_COOKIE_NAME)
    return load_session(client.app.config['SECRET_KEY'], cookie, None)


def _mock_google_http(mocker, profile):
    token_response = mocker.Mock()
    token_response.raise_for_status.return_value = None
    token_response.json.return_value = {
        'access_token': 'ya29.test-token',
        'token_type': 'Bearer',
        'expires_in': 3600,
    }
    userinfo_response = mocker.Mock()
    userinfo_response.raise_for_status.return_value = None
    userinfo_response.json.return_value = profile
    mocker.patch('app.google_oauth.httpx.post', return_value=token_response)
    mocker.patch('app.google_oauth.httpx.get', return_value=userinfo_response)
    return token_response, userinfo_response


def _start_google_login(client):
    resp = client.get('/auth/google/login', follow_redirects=False)
    assert resp.status_code == 302
    location = resp.headers['location']
    parsed = urlparse(location)
    query = parse_qs(parsed.query)
    return resp, query


def _callback(client, state, code='auth-code'):
    return client.get(
        f'/auth/google/callback?code={code}&state={state}',
        follow_redirects=False,
    )


def test_providers_false_when_unconfigured(session_factory, no_google_env):
    client = make_client(session_factory)
    resp = client.get('/auth/providers')
    assert resp.status_code == 200
    assert resp.get_json() == {'google': False}


def test_providers_true_when_configured(session_factory, google_env):
    client = make_client(session_factory)
    resp = client.get('/auth/providers')
    assert resp.status_code == 200
    assert resp.get_json() == {'google': True}


def test_google_login_unconfigured_returns_503(session_factory, no_google_env):
    client = make_client(session_factory)
    resp = client.get('/auth/google/login', follow_redirects=False)
    assert resp.status_code == 503
    assert resp.get_json()['success'] is False


def test_google_login_redirects_with_session_state(session_factory, google_env):
    client = make_client(session_factory)
    resp, query = _start_google_login(client)
    parsed = urlparse(resp.headers['location'])
    assert f'{parsed.scheme}://{parsed.netloc}{parsed.path}' == GOOGLE_AUTH_URL
    assert query['client_id'] == ['test-client-id.apps.googleusercontent.com']
    assert query['response_type'] == ['code']
    assert query['scope'] == ['openid email profile']
    assert query['prompt'] == ['select_account']
    assert query['redirect_uri'] == ['http://testserver/auth/google/callback']
    state = query['state'][0]
    assert state
    sess = _session_from_client(client)
    assert sess.get(OAUTH_STATE_KEY) == state


def test_google_login_uses_forwarded_origin(session_factory, google_env):
    client = make_client(session_factory)
    resp = client.get(
        '/auth/google/login',
        follow_redirects=False,
        headers={
            'X-Forwarded-Proto': 'https',
            'X-Forwarded-Host': 'rpg.example.com',
        },
    )
    query = parse_qs(urlparse(resp.headers['location']).query)
    assert query['redirect_uri'] == ['https://rpg.example.com/auth/google/callback']


def test_google_login_honors_explicit_redirect_uri(session_factory, google_env, monkeypatch):
    monkeypatch.setenv('GOOGLE_REDIRECT_URI', 'http://localhost:5173/auth/google/callback')
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    assert query['redirect_uri'] == ['http://localhost:5173/auth/google/callback']


def test_callback_rejects_missing_state(session_factory, google_env):
    client = make_client(session_factory)
    resp = client.get('/auth/google/callback?code=abc', follow_redirects=False)
    assert resp.status_code == 302
    assert resp.headers['location'] == '/?auth_error=invalid_state'


def test_callback_rejects_invalid_state(session_factory, google_env):
    client = make_client(session_factory)
    _start_google_login(client)
    resp = _callback(client, 'not-the-real-state')
    assert resp.status_code == 302
    assert resp.headers['location'] == '/?auth_error=invalid_state'


def test_callback_creates_user_and_session(session_factory, google_env, mocker):
    _mock_google_http(mocker, {
        'sub': 'google-sub-1',
        'email': 'jane@example.com',
        'email_verified': True,
        'name': 'Jane Doe',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    resp = _callback(client, query['state'][0])
    assert resp.status_code == 302
    assert resp.headers['location'] == '/'

    check = client.get('/auth/check')
    assert check.get_json() == {'authenticated': True, 'username': 'Jane_Doe'}

    db = session_factory()
    user = db.query(User).filter(User.google_id == 'google-sub-1').one()
    assert user.email == 'jane@example.com'
    assert user.username == 'Jane_Doe'
    assert user.password_hash == UNUSABLE_PASSWORD_HASH
    db.close()


def test_callback_deduplicates_username(session_factory, google_env, mocker):
    db = session_factory()
    db.add(User(
        username='Jane_Doe',
        email='taken@example.com',
        password_hash=generate_password_hash('password1'),
    ))
    db.commit()
    db.close()

    _mock_google_http(mocker, {
        'sub': 'google-sub-2',
        'email': 'jane@example.com',
        'email_verified': True,
        'name': 'Jane Doe',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    resp = _callback(client, query['state'][0])
    assert resp.status_code == 302
    assert resp.headers['location'] == '/'

    db = session_factory()
    user = db.query(User).filter(User.google_id == 'google-sub-2').one()
    assert user.username == 'Jane_Doe2'
    db.close()


def test_callback_links_existing_user_when_email_verified(session_factory, google_env, mocker):
    db = session_factory()
    db.add(User(
        username='hero',
        email='Hero@Example.com',
        password_hash=generate_password_hash('password1'),
    ))
    db.commit()
    db.close()

    _mock_google_http(mocker, {
        'sub': 'google-sub-3',
        'email': 'hero@example.com',
        'email_verified': True,
        'name': 'Hero',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    resp = _callback(client, query['state'][0])
    assert resp.status_code == 302
    assert resp.headers['location'] == '/'

    db = session_factory()
    users = db.query(User).all()
    assert len(users) == 1
    assert users[0].username == 'hero'
    assert users[0].google_id == 'google-sub-3'
    db.close()

    check = client.get('/auth/check')
    assert check.get_json()['username'] == 'hero'


def test_callback_rejects_unverified_email_link(session_factory, google_env, mocker):
    db = session_factory()
    db.add(User(
        username='hero',
        email='hero@example.com',
        password_hash=generate_password_hash('password1'),
    ))
    db.commit()
    db.close()

    _mock_google_http(mocker, {
        'sub': 'google-sub-4',
        'email': 'hero@example.com',
        'email_verified': False,
        'name': 'Hero',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    resp = _callback(client, query['state'][0])
    assert resp.status_code == 302
    assert resp.headers['location'] == '/?auth_error=unverified_email'

    db = session_factory()
    user = db.query(User).filter(User.username == 'hero').one()
    assert user.google_id is None
    db.close()
    check = client.get('/auth/check')
    assert check.get_json()['authenticated'] is False


def test_callback_logs_in_returning_google_user(session_factory, google_env, mocker):
    db = session_factory()
    db.add(User(
        username='returning',
        email='returning@example.com',
        password_hash=UNUSABLE_PASSWORD_HASH,
        google_id='google-sub-5',
    ))
    db.commit()
    db.close()

    _mock_google_http(mocker, {
        'sub': 'google-sub-5',
        'email': 'returning@example.com',
        'email_verified': True,
        'name': 'Returning',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    resp = _callback(client, query['state'][0])
    assert resp.status_code == 302
    assert resp.headers['location'] == '/'
    check = client.get('/auth/check')
    assert check.get_json() == {'authenticated': True, 'username': 'returning'}

    db = session_factory()
    assert db.query(User).count() == 1
    db.close()


def test_password_login_google_only_user_returns_401(session_factory):
    db = session_factory()
    db.add(User(
        username='oauthonly',
        email='oauthonly@example.com',
        password_hash=None,
        google_id='google-sub-6',
    ))
    db.add(User(
        username='sentinel',
        email='sentinel@example.com',
        password_hash=UNUSABLE_PASSWORD_HASH,
        google_id='google-sub-7',
    ))
    db.commit()
    db.close()

    client = make_client(session_factory)
    none_hash = client.post('/auth/login', json={'username': 'oauthonly', 'password': 'password1'})
    assert none_hash.status_code == 401
    assert none_hash.get_json()['message'] == 'Invalid username or password'

    sentinel = client.post('/auth/login', json={'username': 'sentinel', 'password': 'password1'})
    assert sentinel.status_code == 401
    assert sentinel.get_json()['message'] == 'Invalid username or password'


def test_password_login_still_works_after_google_link(session_factory, google_env, mocker):
    db = session_factory()
    db.add(User(
        username='hero',
        email='hero@example.com',
        password_hash=generate_password_hash('password1'),
    ))
    db.commit()
    db.close()

    _mock_google_http(mocker, {
        'sub': 'google-sub-8',
        'email': 'hero@example.com',
        'email_verified': True,
        'name': 'Hero',
    })
    client = make_client(session_factory)
    _, query = _start_google_login(client)
    _callback(client, query['state'][0])
    client.post('/auth/logout')

    resp = client.post('/auth/login', json={'username': 'hero', 'password': 'password1'})
    assert resp.status_code == 200
    assert resp.get_json()['success'] is True


def test_username_helpers():
    assert username_base_from_profile({'name': 'Jane Doe'}) == 'Jane_Doe'
    assert username_base_from_profile({'email': 'scout.one@example.com'}) == 'scout_one'


def test_allocate_username_collision(session_factory):
    db = session_factory()
    db.add(User(username='Hero', email='a@example.com', password_hash='x'))
    db.commit()
    assert allocate_username(db, 'Hero') == 'Hero2'
    db.close()


def test_auto_migrate_adds_google_id_on_legacy_sqlite(tmp_path):
    db_path = tmp_path / 'legacy.db'
    engine = create_engine(f'sqlite:///{db_path}')
    with engine.begin() as conn:
        conn.execute(text(
            'CREATE TABLE Users ('
            'id INTEGER PRIMARY KEY, '
            'username VARCHAR(64) NOT NULL, '
            'email VARCHAR(128) NOT NULL, '
            'password_hash VARCHAR(255) NOT NULL, '
            'created_at DATETIME, '
            'updated_at DATETIME)'
        ))
        conn.execute(text(
            "INSERT INTO Users (username, email, password_hash) "
            "VALUES ('legacy', 'legacy@example.com', 'hash')"
        ))

    ensure_users_google_oauth_schema(engine)
    ensure_users_google_oauth_schema(engine)

    columns = {c['name'] for c in inspect(engine).get_columns('Users')}
    assert 'google_id' in columns
    indexes = inspect(engine).get_indexes('Users')
    assert any(idx.get('unique') and idx.get('column_names') == ['google_id'] for idx in indexes)

    with engine.begin() as conn:
        row = conn.execute(text("SELECT username, google_id FROM Users")).one()
        assert row[0] == 'legacy'
        assert row[1] is None
        conn.execute(text(
            "INSERT INTO Users (username, email, password_hash, google_id) "
            "VALUES ('oauth', 'oauth@example.com', '!', 'gid-1')"
        ))
    engine.dispose()


def test_auto_migrate_mysql_ddl_is_idempotent(mocker):
    engine = mocker.Mock()
    engine.dialect.name = 'mysql'
    inspector = mocker.Mock()
    inspector.get_columns.return_value = [
        {'name': 'id', 'nullable': False},
        {'name': 'username', 'nullable': False},
        {'name': 'email', 'nullable': False},
        {'name': 'password_hash', 'nullable': False},
    ]
    inspector.get_indexes.return_value = []
    inspector.get_unique_constraints.return_value = []

    executed = []

    class _Conn:
        def execute(self, statement):
            executed.append(str(statement))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    engine.begin.return_value = _Conn()
    mocker.patch('app.startup.inspect', return_value=inspector)

    ensure_users_google_oauth_schema(engine)
    joined = ' '.join(executed)
    assert 'ADD COLUMN google_id VARCHAR(255)' in joined
    assert 'ADD UNIQUE INDEX uq_users_google_id (google_id)' in joined
    assert 'MODIFY password_hash VARCHAR(255) NULL' in joined

    inspector.get_columns.return_value = [
        {'name': 'id', 'nullable': False},
        {'name': 'username', 'nullable': False},
        {'name': 'email', 'nullable': False},
        {'name': 'password_hash', 'nullable': True},
        {'name': 'google_id', 'nullable': True},
    ]
    inspector.get_indexes.return_value = [
        {'name': 'uq_users_google_id', 'unique': True, 'column_names': ['google_id']},
    ]
    executed.clear()
    ensure_users_google_oauth_schema(engine)
    assert executed == []
