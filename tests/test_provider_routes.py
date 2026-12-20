"""Route tests for provider readiness, per-user settings, and optional TTS."""
from datetime import datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.requests import Request

from app.orm import Base, Seed, TranscriptEntry, User, UserSettings
from app import llm_key_store
from app.webctx import SessionDict, bind_request
from tests.helpers import CompatClient, make_app


@pytest.fixture
def session_factory():
    engine = create_engine(
        'sqlite:///:memory:',
        connect_args={'check_same_thread': False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    s = factory()
    s.add(User(id=1, username='alice', email='alice@example.com', password_hash='x'))
    s.add(User(id=2, username='bob', email='bob@example.com', password_hash='x'))
    s.commit()
    s.close()
    return factory


def _make_app(session_factory, *, gate=False):
    return make_app(
        session_factory,
        SECRET_KEY='test-secret',
        LOGIN_REQUIRED=True,
        LLM_API_KEY_REQUIRED=gate,
        GROK_API_KEY_REQUIRED=gate,
        llm_provider='xai',
        min_grok='mock-model',
    )


def _login(client, user_id):
    client.login(user_id)


@pytest.fixture(autouse=True)
def _clear_key_store():
    llm_key_store.clear(1)
    llm_key_store.clear(2)
    yield
    llm_key_store.clear(1)
    llm_key_store.clear(2)


def test_ollama_without_key_passes_llm_gate(session_factory):
    app = _make_app(session_factory, gate=True)
    client = CompatClient(app)
    _login(client, 1)
    resp = client.post('/api/settings/save', json={
        'provider': 'ollama',
        'base_url': 'http://localhost:11434/v1',
        'fast_model': 'llama3.2',
    })
    assert resp.status_code == 200
    status = client.get('/api/llm-key').get_json()
    assert status['ready'] is True
    assert status['requires_api_key'] is False
    world = client.get('/api/world/1')
    # Seed is missing, but the gate must not 403 for a local provider.
    assert world.status_code != 403


def test_openrouter_without_key_is_rejected_when_gate_on(session_factory):
    app = _make_app(session_factory, gate=True)
    client = CompatClient(app)
    _login(client, 1)
    client.post('/api/settings/save', json={
        'provider': 'openrouter',
        'fast_model': 'openrouter/free',
    })
    status = client.get('/api/grok-key').get_json()
    assert status['ready'] is False
    world = client.get('/api/world/1')
    assert world.status_code == 403


def test_openrouter_with_saved_key_is_ready(session_factory):
    app = _make_app(session_factory, gate=True)
    app.config['SECRET_KEY'] = 'test-secret'
    client = CompatClient(app)
    _login(client, 1)
    client.post('/api/settings/save', json={'provider': 'openrouter'})
    saved = client.post('/api/llm-key', json={'api_key': 'sk-or-test-key-123'})
    assert saved.status_code == 200
    assert saved.get_json()['ready'] is True
    status = client.get('/api/grok-key').get_json()
    assert status['present'] is True
    assert 'sk-or-test-key-123' not in str(status)


def test_custom_base_url_is_stored_per_user(session_factory):
    app = _make_app(session_factory, gate=True)
    client = CompatClient(app)
    _login(client, 1)
    resp = client.post('/api/settings/save', json={
        'provider': 'custom',
        'base_url': 'http://127.0.0.1:8080/v1',
        'fast_model': 'custom-model',
    })
    assert resp.status_code == 200
    settings = client.get('/api/settings').get_json()
    assert settings['provider'] == 'custom'
    assert settings['base_url'] == 'http://127.0.0.1:8080/v1'
    assert settings['fast_model'] == 'custom-model'
    # Local-style custom endpoints do not require a key.
    assert client.get('/api/llm-key').get_json()['ready'] is True


def test_settings_save_is_isolated_per_user(session_factory):
    app = _make_app(session_factory, gate=False)
    client = CompatClient(app)

    _login(client, 1)
    alice = client.post('/api/settings/save', json={
        'provider': 'ollama',
        'fast_model': 'alice-model',
        'reasoning_model': 'alice-reason',
    })
    assert alice.status_code == 200

    _login(client, 2)
    bob_before = client.get('/api/settings').get_json()
    assert bob_before['fast_model'] != 'alice-model'
    bob = client.post('/api/settings/save', json={
        'provider': 'openrouter',
        'fast_model': 'bob-model',
        'reasoning_model': 'bob-reason',
    })
    assert bob.status_code == 200

    _login(client, 1)
    alice_after = client.get('/api/settings').get_json()
    assert alice_after['provider'] == 'ollama'
    assert alice_after['fast_model'] == 'alice-model'

    _login(client, 2)
    bob_after = client.get('/api/settings').get_json()
    assert bob_after['provider'] == 'openrouter'
    assert bob_after['fast_model'] == 'bob-model'

    s = session_factory()
    rows = {row.user_id: row for row in s.query(UserSettings).all()}
    s.close()
    assert rows[1].fast_model == 'alice-model'
    assert rows[2].fast_model == 'bob-model'


def test_get_settings_readable_for_signed_in_user(session_factory):
    app = _make_app(session_factory)
    client = CompatClient(app)
    _login(client, 1)
    resp = client.get('/api/settings')
    assert resp.status_code == 200
    payload = resp.get_json()
    assert 'provider' in payload
    assert 'min_grok' in payload
    assert 'presets' in payload


def test_invalid_base_url_is_rejected(session_factory):
    app = _make_app(session_factory)
    client = CompatClient(app)
    _login(client, 1)
    resp = client.post('/api/settings/save', json={
        'provider': 'custom',
        'base_url': 'file:///tmp/model',
        'fast_model': 'x',
    })
    assert resp.status_code == 400


def test_llm_key_accepts_non_xai_keys(session_factory):
    app = _make_app(session_factory)
    app.config['SECRET_KEY'] = 'test-secret'
    client = CompatClient(app)
    _login(client, 1)
    resp = client.post('/api/grok-key', json={'api_key': 'sk-or-not-an-xai-key'})
    assert resp.status_code == 200
    assert resp.get_json()['success'] is True


def test_tts_route_disabled_when_provider_is_none(session_factory):
    s = session_factory()
    s.add(Seed(id=1, user_id=1, current_turn=1,
               created_at=datetime.now(), updated_at=datetime.now()))
    s.add(TranscriptEntry(id=42, seed_id=1, kind='narration',
                          speaker='Narrator', text='Hello there.'))
    s.commit()
    s.close()

    app = _make_app(session_factory)
    app.config['tts_provider'] = 'none'
    client = CompatClient(app)
    _login(client, 1)
    resp = client.get('/api/tts/1/42')
    assert resp.status_code == 503
    assert resp.get_json()['tts_provider'] == 'none'


def test_tts_route_disabled_when_provider_is_browser(session_factory):
    s = session_factory()
    s.add(Seed(id=1, user_id=1, current_turn=1,
               created_at=datetime.now(), updated_at=datetime.now()))
    s.add(TranscriptEntry(id=42, seed_id=1, kind='narration',
                          speaker='Narrator', text='Hello there.'))
    s.commit()
    s.close()

    app = _make_app(session_factory)
    client = CompatClient(app)
    _login(client, 1)
    client.post('/api/settings/save', json={
        'provider': 'ollama',
        'fast_model': 'llama3.2',
        'tts_provider': 'browser',
    })
    resp = client.get('/api/tts/1/42')
    assert resp.status_code == 503
    assert resp.get_json()['tts_provider'] == 'browser'


def test_make_gpt_service_routes_to_custom_base_url(session_factory):
    app = _make_app(session_factory)
    client = CompatClient(app)
    _login(client, 1)
    client.post('/api/settings/save', json={
        'provider': 'custom',
        'base_url': 'http://127.0.0.1:9999/v1',
        'fast_model': 'custom-fast',
        'reasoning_model': 'custom-reason',
    })
    scope = {
        'type': 'http',
        'asgi': {'version': '3.0'},
        'http_version': '1.1',
        'method': 'GET',
        'scheme': 'http',
        'path': '/',
        'raw_path': b'/',
        'query_string': b'',
        'headers': [],
        'client': ('testclient', 50000),
        'server': ('testserver', 80),
    }
    request = Request(scope)
    request.state.cached_body = b''
    with bind_request(request, app, SessionDict({'user_id': 1})):
        from app.routes import _make_gpt_service, _resolve_request_llm_config
        config = _resolve_request_llm_config()
        assert config.base_url == 'http://127.0.0.1:9999/v1'
        service = _make_gpt_service()
        assert service.model == 'custom-fast'
        reasoning = _make_gpt_service(tier='reasoning')
        assert reasoning.model == 'custom-reason'
