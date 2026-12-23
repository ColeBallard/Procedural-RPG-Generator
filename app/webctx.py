"""Request-scoped Flask-like helpers for the FastAPI migration.

Route handlers and shared helpers still read ``current_app``, ``request``,
and ``session``. Middleware binds those proxies to the active Starlette
request so the game-engine code does not need a Flask application context.
"""
from __future__ import annotations

import json
import logging
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any

from fastapi.responses import JSONResponse
from starlette.requests import Request
from starlette.responses import Response

_request_var: ContextVar[Request | None] = ContextVar("rpg_request", default=None)
_app_var: ContextVar[Any] = ContextVar("rpg_app", default=None)
_session_var: ContextVar["SessionDict | None"] = ContextVar("rpg_session", default=None)


class AppConfig(dict):
    """Dict config with Flask-style ``.get`` (already provided by dict)."""


class _AppProxy:
    """Stand-in for Flask's ``current_app``."""

    @property
    def config(self):
        app = _app_var.get()
        if app is None:
            raise RuntimeError("No application bound to the current context")
        return app.config

    @property
    def logger(self):
        return logging.getLogger("app")

    @property
    def root_path(self):
        app = _app_var.get()
        if app is None:
            raise RuntimeError("No application bound to the current context")
        return getattr(app, "root_path", None) or app.state.root_path

    @property
    def instance_path(self):
        app = _app_var.get()
        if app is None:
            raise RuntimeError("No application bound to the current context")
        return app.state.instance_path

    def _get_current_object(self):
        app = _app_var.get()
        if app is None:
            raise RuntimeError("No application bound to the current context")
        return app

    def app_context(self):
        app = _app_var.get()
        return bind_app(app)


current_app = _AppProxy()


class SessionDict(dict):
    """Mutable session mapping with Flask's ``permanent`` flag."""

    def __init__(self, initial=None, permanent=False):
        super().__init__(initial or {})
        self.permanent = bool(permanent)
        self.modified = False

    def __setitem__(self, key, value):
        self.modified = True
        super().__setitem__(key, value)

    def __delitem__(self, key):
        self.modified = True
        super().__delitem__(key)

    def clear(self):
        self.modified = True
        super().clear()

    def pop(self, *args, **kwargs):
        self.modified = True
        return super().pop(*args, **kwargs)

    def update(self, *args, **kwargs):
        self.modified = True
        return super().update(*args, **kwargs)


class _SessionProxy:
    def _get(self) -> SessionDict:
        sess = _session_var.get()
        if sess is None:
            raise RuntimeError("No session bound to the current context")
        return sess

    def __getitem__(self, key):
        return self._get()[key]

    def __setitem__(self, key, value):
        self._get()[key] = value

    def __delitem__(self, key):
        del self._get()[key]

    def __contains__(self, key):
        sess = _session_var.get()
        if sess is None:
            return False
        return key in sess

    def get(self, key, default=None):
        sess = _session_var.get()
        if sess is None:
            return default
        return sess.get(key, default)

    def clear(self):
        self._get().clear()

    def pop(self, *args, **kwargs):
        return self._get().pop(*args, **kwargs)

    @property
    def permanent(self):
        sess = _session_var.get()
        return bool(sess.permanent) if sess is not None else False

    @permanent.setter
    def permanent(self, value):
        self._get().permanent = bool(value)


session = _SessionProxy()


class _RequestProxy:
    """Stand-in for Flask's ``request``."""

    def _get(self) -> Request:
        req = _request_var.get()
        if req is None:
            raise RuntimeError("No request bound to the current context")
        return req

    @property
    def method(self):
        return self._get().method

    @property
    def headers(self):
        return self._get().headers

    @property
    def cookies(self):
        return self._get().cookies

    @property
    def path(self):
        return self._get().url.path

    def get_json(self, silent=True):
        req = self._get()
        raw = getattr(req.state, "cached_body", None)
        if raw is None:
            # Body may not have been cached (GET / empty). Treat as missing.
            return None if silent else (_ for _ in ()).throw(ValueError("no json"))
        if not raw:
            return {} if silent else None
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            if silent:
                return None
            raise


request = _RequestProxy()


def jsonify(payload, status_code=200):
    return JSONResponse(content=payload, status_code=status_code)


def abort(status_code, description=None):
    from fastapi import HTTPException
    raise HTTPException(status_code=status_code, detail=description or "")


@contextmanager
def bind_app(app):
    token = _app_var.set(app)
    try:
        yield app
    finally:
        _app_var.reset(token)


@contextmanager
def bind_session(sess: SessionDict | None = None):
    """Bind a session mapping for background work that outlives the request."""
    token = _session_var.set(sess if sess is not None else SessionDict())
    try:
        yield
    finally:
        _session_var.reset(token)


@contextmanager
def bind_request(req: Request, app, sess: SessionDict | None = None):
    req_token = _request_var.set(req)
    app_token = _app_var.set(app)
    sess_token = _session_var.set(sess if sess is not None else SessionDict())
    try:
        yield
    finally:
        _session_var.reset(sess_token)
        _app_var.reset(app_token)
        _request_var.reset(req_token)


def get_bound_request() -> Request | None:
    return _request_var.get()


def get_bound_session() -> SessionDict | None:
    return _session_var.get()


def get_bound_app():
    return _app_var.get()
