"""SPA fallback must not shadow API docs or auth routes."""
from tests.helpers import make_client


def test_root_serves_html(session_factory):
    client = make_client(session_factory)
    resp = client.get('/')
    assert resp.status_code == 200
    assert 'text/html' in (resp.headers.get('content-type') or '')
    body = resp.get_data(as_text=True)
    assert 'Procedural RPG Generator' in body or 'root' in body


def test_docs_and_auth_survive_spa_fallback(session_factory):
    client = make_client(session_factory)
    docs = client.get('/docs')
    assert docs.status_code == 200
    spec = client.get('/openapi.json')
    assert spec.status_code == 200
    check = client.get('/auth/check')
    assert check.status_code == 200
    assert check.get_json()['authenticated'] is False


def test_unknown_api_path_is_not_spa_html(session_factory):
    client = make_client(session_factory)
    resp = client.get('/api/does-not-exist')
    assert resp.status_code == 404
    assert 'text/html' not in (resp.headers.get('content-type') or '')
