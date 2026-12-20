"""Dev API-key fallback is opt-in via ALLOW_DEV_KEY_FALLBACK."""
from starlette.requests import Request

from app import apply_dev_key_fallback
from app.routes import _extract_llm_api_key, _extract_elevenlabs_api_key
from app.webctx import SessionDict, bind_request
from tests.helpers import make_app


def _dummy_request():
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
    return request


def test_fallback_off_by_default_even_when_flask_env_is_development(monkeypatch):
    monkeypatch.delenv('ALLOW_DEV_KEY_FALLBACK', raising=False)
    monkeypatch.setenv('FLASK_ENV', 'development')
    monkeypatch.setenv('GROK_API_KEY', 'xai-server-dev-key')
    monkeypatch.setenv('ELEVENLABS_API_KEY', 'el-server-dev-key-1234')
    app = make_app()
    apply_dev_key_fallback(app)
    assert app.config['ALLOW_DEV_KEY_FALLBACK'] is False
    assert app.config['DEV_LLM_API_KEY'] is None
    assert app.config['DEV_GROK_API_KEY'] is None
    assert app.config['DEV_ELEVENLABS_API_KEY'] is None


def test_fallback_off_when_flask_env_unset(monkeypatch):
    monkeypatch.delenv('ALLOW_DEV_KEY_FALLBACK', raising=False)
    monkeypatch.delenv('FLASK_ENV', raising=False)
    monkeypatch.setenv('GROK_API_KEY', 'xai-server-dev-key')
    app = make_app()
    apply_dev_key_fallback(app)
    assert app.config['DEV_LLM_API_KEY'] is None


def test_fallback_on_when_flag_set(monkeypatch):
    monkeypatch.setenv('ALLOW_DEV_KEY_FALLBACK', '1')
    monkeypatch.setenv('LLM_API_KEY', 'sk-or-dev-fallback')
    monkeypatch.setenv('ELEVENLABS_API_KEY', 'el-server-dev-key-1234')
    app = make_app()
    apply_dev_key_fallback(app)
    assert app.config['ALLOW_DEV_KEY_FALLBACK'] is True
    assert app.config['DEV_LLM_API_KEY'] == 'sk-or-dev-fallback'
    assert app.config['DEV_ELEVENLABS_API_KEY'] == 'el-server-dev-key-1234'


def test_user_key_takes_precedence_over_dev_fallback(monkeypatch):
    monkeypatch.setenv('ALLOW_DEV_KEY_FALLBACK', '1')
    monkeypatch.setenv('LLM_API_KEY', 'server-fallback-key')
    app = make_app(SECRET_KEY='test-secret', LLM_API_KEY_REQUIRED=True)
    apply_dev_key_fallback(app)

    from app import llm_key_store
    llm_key_store.clear(1)
    with bind_request(_dummy_request(), app, SessionDict({'user_id': 1})):
        assert _extract_llm_api_key() == 'server-fallback-key'
        llm_key_store.set(1, 'user-owned-key')
        assert _extract_llm_api_key() == 'user-owned-key'
        assert _extract_elevenlabs_api_key() is None
    llm_key_store.clear(1)


def test_user_without_key_does_not_receive_server_key_when_flag_unset(monkeypatch):
    monkeypatch.delenv('ALLOW_DEV_KEY_FALLBACK', raising=False)
    monkeypatch.setenv('FLASK_ENV', 'development')
    monkeypatch.setenv('GROK_API_KEY', 'xai-server-dev-key')
    app = make_app(SECRET_KEY='test-secret', LLM_API_KEY_REQUIRED=True)
    apply_dev_key_fallback(app)
    with bind_request(_dummy_request(), app, SessionDict({'user_id': 1})):
        assert _extract_llm_api_key() == ''
