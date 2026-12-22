"""Optional Google OAuth 2.0 authorization-code flow.

Google sign-in is enabled only when both ``GOOGLE_CLIENT_ID`` and
``GOOGLE_CLIENT_SECRET`` are set. Password auth continues to work either way.
"""
from __future__ import annotations

import os
import re
import secrets
from urllib.parse import urlencode

import httpx
from fastapi import Request
from fastapi.responses import RedirectResponse
from sqlalchemy import func

from app.orm import UNUSABLE_PASSWORD_HASH, User
from app.webctx import current_app, jsonify, session

GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo'
GOOGLE_SCOPES = 'openid email profile'
OAUTH_STATE_KEY = 'google_oauth_state'
OAUTH_REDIRECT_KEY = 'google_oauth_redirect_uri'
HTTP_TIMEOUT = 10.0

_USERNAME_SAFE = re.compile(r'[^A-Za-z0-9_]+')


def _env(name: str) -> str:
    return (os.getenv(name) or '').strip()


def google_configured() -> bool:
    return bool(_env('GOOGLE_CLIENT_ID') and _env('GOOGLE_CLIENT_SECRET'))


def public_request_origin(request: Request) -> str:
    """Return the browser-facing origin, honoring reverse-proxy headers."""
    headers = request.headers
    proto = (headers.get('x-forwarded-proto') or request.url.scheme or 'http')
    proto = proto.split(',')[0].strip() or 'http'
    host = (
        headers.get('x-forwarded-host')
        or headers.get('host')
        or request.url.netloc
    )
    host = (host or '').split(',')[0].strip()
    return f'{proto}://{host}'


def google_redirect_uri(request: Request) -> str:
    explicit = _env('GOOGLE_REDIRECT_URI')
    if explicit:
        return explicit
    return f'{public_request_origin(request)}/auth/google/callback'


def _auth_error_redirect(code: str) -> RedirectResponse:
    return RedirectResponse(url=f'/?auth_error={code}', status_code=302)


def _email_verified(value) -> bool:
    if value is True:
        return True
    if isinstance(value, str) and value.strip().lower() in {'true', '1', 'yes'}:
        return True
    return False


def username_base_from_profile(profile: dict) -> str:
    raw = (profile.get('name') or '').strip()
    if not raw:
        email = (profile.get('email') or '').strip()
        raw = email.split('@', 1)[0] if email else ''
    cleaned = _USERNAME_SAFE.sub('_', raw).strip('_')
    cleaned = re.sub(r'_+', '_', cleaned)
    if not cleaned:
        cleaned = 'adventurer'
    return cleaned[:64]


def allocate_username(db_session, base: str) -> str:
    candidate = (base or 'adventurer')[:64]
    if db_session.query(User).filter(User.username == candidate).first() is None:
        return candidate
    n = 2
    while n < 100000:
        suffix = str(n)
        trimmed = candidate[: max(1, 64 - len(suffix))]
        next_name = f'{trimmed}{suffix}'
        if db_session.query(User).filter(User.username == next_name).first() is None:
            return next_name
        n += 1
    raise RuntimeError('Could not allocate a unique username')


def exchange_code_for_tokens(code: str, redirect_uri: str) -> dict:
    response = httpx.post(
        GOOGLE_TOKEN_URL,
        data={
            'code': code,
            'client_id': _env('GOOGLE_CLIENT_ID'),
            'client_secret': _env('GOOGLE_CLIENT_SECRET'),
            'redirect_uri': redirect_uri,
            'grant_type': 'authorization_code',
        },
        headers={'Accept': 'application/json'},
        timeout=HTTP_TIMEOUT,
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict) or not payload.get('access_token'):
        raise ValueError('Google token response missing access_token')
    return payload


def fetch_google_userinfo(access_token: str) -> dict:
    response = httpx.get(
        GOOGLE_USERINFO_URL,
        headers={'Authorization': f'Bearer {access_token}', 'Accept': 'application/json'},
        timeout=HTTP_TIMEOUT,
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict):
        raise ValueError('Google userinfo response was not an object')
    return payload


def _login_user(user: User) -> None:
    session['user_id'] = user.id
    session['username'] = user.username


def resolve_google_user(db_session, profile: dict) -> tuple[User | None, str | None]:
    """Find, link, or create the local user for a Google profile.

    Returns ``(user, None)`` on success or ``(None, auth_error_code)``.
    """
    google_id = str(profile.get('sub') or '').strip()
    email = str(profile.get('email') or '').strip()
    verified = _email_verified(profile.get('email_verified'))

    if not google_id:
        return None, 'oauth_failed'
    if not email:
        return None, 'missing_email'

    user = db_session.query(User).filter(User.google_id == google_id).first()
    if user is not None:
        return user, None

    existing_email = (
        db_session.query(User)
        .filter(func.lower(User.email) == email.lower())
        .first()
    )
    if existing_email is not None:
        if not verified:
            return None, 'unverified_email'
        if existing_email.google_id and existing_email.google_id != google_id:
            return None, 'account_conflict'
        existing_email.google_id = google_id
        db_session.commit()
        return existing_email, None

    if not verified:
        return None, 'unverified_email'

    username = allocate_username(db_session, username_base_from_profile(profile))
    user = User(
        username=username,
        email=email,
        password_hash=UNUSABLE_PASSWORD_HASH,
        google_id=google_id,
    )
    db_session.add(user)
    db_session.commit()
    return user, None


def auth_providers():
    return jsonify({'google': google_configured()})


def google_login(request: Request):
    if not google_configured():
        return jsonify(
            {'success': False, 'message': 'Google sign-in is not configured.'},
            503,
        )

    state = secrets.token_urlsafe(32)
    redirect_uri = google_redirect_uri(request)
    session[OAUTH_STATE_KEY] = state
    session[OAUTH_REDIRECT_KEY] = redirect_uri

    params = {
        'client_id': _env('GOOGLE_CLIENT_ID'),
        'redirect_uri': redirect_uri,
        'response_type': 'code',
        'scope': GOOGLE_SCOPES,
        'state': state,
        'prompt': 'select_account',
    }
    return RedirectResponse(url=f'{GOOGLE_AUTH_URL}?{urlencode(params)}', status_code=302)


def google_callback(request: Request):
    if not google_configured():
        return jsonify(
            {'success': False, 'message': 'Google sign-in is not configured.'},
            503,
        )

    error = request.query_params.get('error')
    if error:
        session.pop(OAUTH_STATE_KEY, None)
        session.pop(OAUTH_REDIRECT_KEY, None)
        code = 'access_denied' if error == 'access_denied' else 'oauth_failed'
        return _auth_error_redirect(code)

    expected_state = session.pop(OAUTH_STATE_KEY, None)
    redirect_uri = session.pop(OAUTH_REDIRECT_KEY, None) or google_redirect_uri(request)
    received_state = request.query_params.get('state') or ''
    if (
        not expected_state
        or not received_state
        or not secrets.compare_digest(str(expected_state), str(received_state))
    ):
        return _auth_error_redirect('invalid_state')

    code = request.query_params.get('code')
    if not code:
        return _auth_error_redirect('missing_code')

    try:
        tokens = exchange_code_for_tokens(code, redirect_uri)
        profile = fetch_google_userinfo(tokens['access_token'])
    except Exception:
        current_app.logger.exception('Google OAuth token or userinfo request failed')
        return _auth_error_redirect('oauth_failed')

    Session = current_app.config['SESSION_FACTORY']
    db_session = Session()
    try:
        user, error_code = resolve_google_user(db_session, profile)
        if error_code or user is None:
            db_session.rollback()
            return _auth_error_redirect(error_code or 'oauth_failed')
        _login_user(user)
        return RedirectResponse(url='/', status_code=302)
    except Exception:
        db_session.rollback()
        current_app.logger.exception('Google OAuth account resolution failed')
        return _auth_error_redirect('oauth_failed')
    finally:
        db_session.close()
