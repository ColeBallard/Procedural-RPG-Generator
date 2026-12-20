"""Signed cookie sessions compatible with the existing browser UI."""
from __future__ import annotations

import json
from typing import Any

from itsdangerous import BadSignature, URLSafeTimedSerializer

from app.webctx import SessionDict

SESSION_COOKIE_NAME = "session"
SESSION_SALT = "rpg-session"


def _serializer(secret_key: str) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(secret_key, salt=SESSION_SALT)


def load_session(secret_key: str, cookie_value: str | None, max_age: int | None) -> SessionDict:
    if not cookie_value:
        return SessionDict()
    try:
        data = _serializer(secret_key).loads(cookie_value, max_age=max_age)
    except (BadSignature, Exception):
        return SessionDict()
    if not isinstance(data, dict):
        return SessionDict()
    permanent = bool(data.pop("_permanent", False))
    return SessionDict(data, permanent=permanent)


def dump_session(secret_key: str, sess: SessionDict | dict) -> str:
    payload: dict[str, Any] = dict(sess)
    permanent = bool(getattr(sess, "permanent", False) or payload.pop("_permanent", False))
    payload["_permanent"] = permanent
    return _serializer(secret_key).dumps(payload)


def session_max_age(app, sess: SessionDict) -> int | None:
    if not sess.permanent:
        return None
    lifetime = app.config.get("PERMANENT_SESSION_LIFETIME")
    if hasattr(lifetime, "total_seconds"):
        return int(lifetime.total_seconds())
    try:
        return int(lifetime or 0) or None
    except (TypeError, ValueError):
        return None
