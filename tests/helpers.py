"""FastAPI test helpers that keep the old Flask-style call sites short."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app import createApp
from app.session_cookie import SESSION_COOKIE_NAME, dump_session
from app.webctx import SessionDict


class CompatResponse:
    """Wrap a Starlette response with Flask TestClient attribute names."""

    def __init__(self, response):
        self._response = response

    def __getattr__(self, name):
        return getattr(self._response, name)

    def get_json(self):
        return self._response.json()

    def get_data(self, as_text=False):
        if as_text:
            return self._response.text
        return self._response.content

    @property
    def data(self):
        return self._response.content

    @property
    def mimetype(self):
        content_type = self._response.headers.get('content-type', '')
        return content_type.split(';')[0].strip()


class CompatClient:
    """TestClient wrapper accepting Flask-style ``content_type=`` kwargs."""

    def __init__(self, app):
        self.app = app
        self._client = TestClient(app)

    def _normalize(self, kwargs):
        content_type = kwargs.pop('content_type', None)
        data = kwargs.pop('data', None)
        headers = dict(kwargs.pop('headers', None) or {})
        if content_type:
            headers.setdefault('Content-Type', content_type)
        if data is not None and 'json' not in kwargs and 'content' not in kwargs:
            kwargs['content'] = data
        if headers:
            kwargs['headers'] = headers
        return kwargs

    def get(self, url, **kwargs):
        return CompatResponse(self._client.get(url, **self._normalize(kwargs)))

    def post(self, url, **kwargs):
        return CompatResponse(self._client.post(url, **self._normalize(kwargs)))

    def delete(self, url, **kwargs):
        return CompatResponse(self._client.delete(url, **self._normalize(kwargs)))

    def request(self, method, url, **kwargs):
        return CompatResponse(self._client.request(method, url, **self._normalize(kwargs)))

    def login(self, user_id, username=None):
        sess = SessionDict({'user_id': user_id, 'username': username or f'user{user_id}'})
        cookie = dump_session(self.app.config['SECRET_KEY'], sess)
        self._client.cookies.set(SESSION_COOKIE_NAME, cookie)

    def close(self):
        self._client.close()


def make_app(session_factory=None, **config):
    overrides = dict(config)
    if session_factory is not None:
        overrides.setdefault('SESSION_FACTORY', session_factory)
    app = createApp(testing=True, session_factory=session_factory, config_overrides=overrides or None)
    if session_factory is not None:
        app.config['SESSION_FACTORY'] = session_factory
    for key, value in config.items():
        app.config[key] = value
    return app


def make_client(session_factory=None, **config):
    return CompatClient(make_app(session_factory, **config))
