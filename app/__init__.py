import base64
import hashlib
import json
import logging
import os
import re
import secrets
import threading
import time
from datetime import timedelta
from pathlib import Path

import yaml
from cryptography.fernet import Fernet, InvalidToken
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from app.db import get_engine, get_session_factory, resolve_database_url
from app.orm import Base, Settings
from app.session_cookie import (
    SESSION_COOKIE_NAME,
    dump_session,
    load_session,
    session_max_age,
)
from app.startup import ensure_mysql_unsigned_ids, run_startup_tasks
from app.webctx import AppConfig, SessionDict, bind_request

# Double-submit-cookie CSRF: a non-HttpOnly cookie holds a per-browser token
# that the frontend echoes back in the X-CSRF-Token header on state-changing
# requests. Same-origin only, so SameSite=Lax cookies prevent cross-site
# attackers from reading the cookie and forging the header.
CSRF_COOKIE_NAME = 'csrf_token'
CSRF_HEADER_NAME = 'X-CSRF-Token'
_CSRF_SAFE_METHODS = {'GET', 'HEAD', 'OPTIONS'}

# Default request body cap. Large enough for a base64-encoded stereotype
# image upload, small enough to bound memory use. Override with
# MAX_CONTENT_LENGTH (bytes).
DEFAULT_MAX_CONTENT_LENGTH = 12 * 1024 * 1024

# --- Log scrubbing -----------------------------------------------------------
_REDACTED = '[REDACTED]'
_SCRUB_PATTERNS = [
    (re.compile(r'xai-[A-Za-z0-9_\-]{4,}'), 'xai-' + _REDACTED),
    (re.compile(r'sk-or-[A-Za-z0-9_\-]{4,}'), 'sk-or-' + _REDACTED),
    (re.compile(r'sk-[A-Za-z0-9_\-]{8,}'), 'sk-' + _REDACTED),
    (re.compile(r'(?i)(authorization\s*[:=]\s*bearer\s+)[A-Za-z0-9._\-]+'),
     r'\1' + _REDACTED),
    (re.compile(r'(?i)(x-grok-api-key\s*[:=]\s*)[^\s,;"\']+'),
     r'\1' + _REDACTED),
    (re.compile(r'(?i)(x-llm-api-key\s*[:=]\s*)[^\s,;"\']+'),
     r'\1' + _REDACTED),
    (re.compile(r'(?i)("?(?:grok_api_key|llm_api_key|api_key|password)"?\s*[:=]\s*"?)[^"\s,}]+'),
     r'\1' + _REDACTED),
]


def _scrub(text):
    if not isinstance(text, str) or not text:
        return text
    for pattern, replacement in _SCRUB_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


class SecretScrubFilter(logging.Filter):
    """Redact known secret shapes from log records before they're emitted."""

    def filter(self, record):
        try:
            record.msg = _scrub(record.msg) if isinstance(record.msg, str) else record.msg
            if record.args:
                if isinstance(record.args, tuple):
                    record.args = tuple(_scrub(a) if isinstance(a, str) else a
                                        for a in record.args)
                elif isinstance(record.args, dict):
                    record.args = {k: (_scrub(v) if isinstance(v, str) else v)
                                   for k, v in record.args.items()}
        except Exception:
            pass
        return True


def _install_log_scrubbing():
    """Attach SecretScrubFilter to every logger that currently has handlers."""
    targets = [logging.getLogger()]  # root
    for name in ('uvicorn', 'uvicorn.error', 'uvicorn.access',
                 'gunicorn', 'gunicorn.error', 'gunicorn.access',
                 'fastapi', 'app'):
        targets.append(logging.getLogger(name))
    for log in targets:
        if not any(isinstance(f, SecretScrubFilter) for f in log.filters):
            log.addFilter(SecretScrubFilter())
        for handler in log.handlers:
            if not any(isinstance(f, SecretScrubFilter) for f in handler.filters):
                handler.addFilter(SecretScrubFilter())


_CSP_DIRECTIVES = (
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
)
_CSP_HEADER_VALUE = '; '.join(_CSP_DIRECTIVES)


_DOCS_CSP = (
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://fastapi.tiangolo.com https://cdn.jsdelivr.net",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
)


def _apply_security_headers(response, app, path=''):
    if path.startswith('/docs') or path.startswith('/redoc'):
        response.headers.setdefault('Content-Security-Policy', '; '.join(_DOCS_CSP))
    else:
        response.headers.setdefault('Content-Security-Policy', _CSP_HEADER_VALUE)
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
    if app.config.get('SESSION_COOKIE_SECURE'):
        response.headers.setdefault(
            'Strict-Transport-Security',
            'max-age=31536000; includeSubDomains',
        )
    content_type = (response.headers.get('content-type') or '').lower()
    if 'application/json' in content_type or 'text/event-stream' in content_type:
        response.headers['Cache-Control'] = 'no-store'
        response.headers.setdefault('Pragma', 'no-cache')
    return response


# --- Rate limiting -----------------------------------------------------------
class RateLimiter:
    """In-memory per-route limiter keyed by user id or client IP."""

    def __init__(self):
        self._hits = {}
        self._lock = threading.Lock()
        self.enabled = False

    def init_app(self, app):
        self.enabled = True
        app.state.rate_limiter = self

    def _parse(self, spec):
        # "30 per hour" / "60 per minute"
        parts = spec.lower().split()
        count = int(parts[0])
        unit = parts[2] if len(parts) >= 3 else 'minute'
        window = {'second': 1, 'minute': 60, 'hour': 3600, 'day': 86400}.get(unit, 60)
        return count, window

    def check(self, spec, key):
        if not self.enabled:
            return True
        limit, window = self._parse(spec)
        now = time.time()
        bucket_key = (spec, key)
        with self._lock:
            stamps = [t for t in self._hits.get(bucket_key, []) if now - t < window]
            if len(stamps) >= limit:
                self._hits[bucket_key] = stamps
                return False
            stamps.append(now)
            self._hits[bucket_key] = stamps
            return True


limiter = RateLimiter()


def _rate_limit_key():
    from app.webctx import session, request
    user_id = session.get('user_id')
    if user_id:
        return f'user:{user_id}'
    req = None
    try:
        from app.webctx import get_bound_request
        req = get_bound_request()
    except Exception:
        req = None
    host = 'unknown'
    if req is not None and req.client:
        host = req.client.host
    return f'ip:{host}'


# --- Server-side, session-scoped LLM key storage ----------------------------
def _derive_fernet_key(secret):
    return base64.urlsafe_b64encode(hashlib.sha256(secret.encode('utf-8')).digest())


class GrokKeyStore:
    """Process-local, encrypted, TTL-bounded store of per-user LLM API keys."""

    def __init__(self):
        self._store = {}
        self._lock = threading.Lock()
        self._fernet = None

    def _secret(self):
        from app.webctx import current_app, get_bound_app
        app = get_bound_app()
        if app is not None:
            return app.config['SECRET_KEY']
        # Tests may call store helpers after constructing an app; fall back
        # to the last created app's secret when no request is bound.
        if _LAST_APP is not None:
            return _LAST_APP.config['SECRET_KEY']
        raise RuntimeError('SECRET_KEY is not available')

    def _f(self):
        secret = self._secret()
        # Recreate if SECRET_KEY changed between test apps.
        self._fernet = Fernet(_derive_fernet_key(secret))
        return self._fernet

    def _ttl_seconds(self):
        from app.webctx import get_bound_app
        app = get_bound_app() or _LAST_APP
        lifetime = None
        if app is not None:
            lifetime = app.config.get('PERMANENT_SESSION_LIFETIME')
        if isinstance(lifetime, timedelta):
            return lifetime.total_seconds()
        return float(lifetime or 86400)

    def set(self, user_id, key):
        token = self._f().encrypt(key.encode('utf-8'))
        expires_at = time.time() + self._ttl_seconds()
        with self._lock:
            self._store[str(user_id)] = (token, expires_at)

    def get(self, user_id):
        sid = str(user_id)
        with self._lock:
            rec = self._store.get(sid)
        if not rec:
            return None
        token, expires_at = rec
        if time.time() > expires_at:
            self.clear(user_id)
            return None
        try:
            return self._f().decrypt(token).decode('utf-8')
        except (InvalidToken, ValueError):
            self.clear(user_id)
            return None

    def has(self, user_id):
        return self.get(user_id) is not None

    def clear(self, user_id):
        with self._lock:
            self._store.pop(str(user_id), None)


grok_key_store = GrokKeyStore()
llm_key_store = grok_key_store


def _env_llm_api_key():
    """Return the first configured server-side LLM API key, if any."""
    for name in (
        'LLM_API_KEY',
        'OPENROUTER_API_KEY',
        'OPENAI_API_KEY',
        'GROK_API_KEY',
        'XAI_API_KEY',
    ):
        value = (os.getenv(name) or '').strip()
        if value:
            return value
    return None


def apply_dev_key_fallback(app):
    """Copy server-side API keys into app config only when explicitly opted in."""
    allow_dev_fallback = os.getenv('ALLOW_DEV_KEY_FALLBACK', '0') == '1'
    app.config['ALLOW_DEV_KEY_FALLBACK'] = allow_dev_fallback
    app.config['DEV_GROK_API_KEY'] = (
        _env_llm_api_key() if allow_dev_fallback else None
    )
    app.config['DEV_LLM_API_KEY'] = app.config['DEV_GROK_API_KEY']
    app.config['DEV_ELEVENLABS_API_KEY'] = (
        os.getenv('ELEVENLABS_API_KEY') if allow_dev_fallback else None
    )
    return allow_dev_fallback


class ElevenLabsKeyStore(GrokKeyStore):
    """Per-user encrypted, TTL-bounded store of ElevenLabs API keys."""


elevenlabs_key_store = ElevenLabsKeyStore()

_LAST_APP = None
PROJECT_ROOT = Path(__file__).resolve().parent.parent
APP_DIR = Path(__file__).resolve().parent


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Bind request/session context, enforce CSRF, body size, and headers."""

    def __init__(self, app, fastapi_app):
        super().__init__(app)
        self.fastapi_app = fastapi_app

    async def dispatch(self, request: Request, call_next):
        fastapi_app = self.fastapi_app
        config = fastapi_app.config

        max_len = int(config.get('MAX_CONTENT_LENGTH') or DEFAULT_MAX_CONTENT_LENGTH)
        content_length = request.headers.get('content-length')
        if content_length:
            try:
                if int(content_length) > max_len:
                    return JSONResponse(
                        {'success': False, 'message': 'Request body too large.'},
                        status_code=413,
                    )
            except ValueError:
                pass

        body = await request.body()
        if len(body) > max_len:
            return JSONResponse(
                {'success': False, 'message': 'Request body too large.'},
                status_code=413,
            )
        request.state.cached_body = body

        secret = config['SECRET_KEY']
        cookie_max_age = None
        lifetime = config.get('PERMANENT_SESSION_LIFETIME')
        if hasattr(lifetime, 'total_seconds'):
            cookie_max_age = int(lifetime.total_seconds())
        sess = load_session(secret, request.cookies.get(SESSION_COOKIE_NAME), cookie_max_age)

        if config.get('CSRF_ENABLED') and request.method not in _CSRF_SAFE_METHODS:
            cookie = request.cookies.get(CSRF_COOKIE_NAME)
            header = request.headers.get(CSRF_HEADER_NAME)
            if not cookie or not header or not secrets.compare_digest(cookie, header):
                return JSONResponse(
                    {'detail': 'CSRF token missing or invalid'},
                    status_code=403,
                )

        with bind_request(request, fastapi_app, sess):
            response = await call_next(request)

        # Persist session cookie when the handler mutated the session.
        if sess.modified or (SESSION_COOKIE_NAME not in request.cookies and dict(sess)):
            max_age = session_max_age(fastapi_app, sess)
            response.set_cookie(
                SESSION_COOKIE_NAME,
                dump_session(secret, sess),
                httponly=config.get('SESSION_COOKIE_HTTPONLY', True),
                samesite=str(config.get('SESSION_COOKIE_SAMESITE', 'Lax')).lower(),
                secure=bool(config.get('SESSION_COOKIE_SECURE', False)),
                max_age=max_age,
            )
        elif sess.modified is False and not dict(sess) and SESSION_COOKIE_NAME in request.cookies:
            # logout cleared the session
            if sess.modified:
                response.delete_cookie(SESSION_COOKIE_NAME)

        if sess.modified and not dict(sess):
            response.delete_cookie(SESSION_COOKIE_NAME)

        if config.get('CSRF_ENABLED') and not request.cookies.get(CSRF_COOKIE_NAME):
            response.set_cookie(
                CSRF_COOKIE_NAME, secrets.token_urlsafe(32),
                samesite='lax',
                secure=bool(config.get('SESSION_COOKIE_SECURE', False)),
                httponly=False,
            )

        return _apply_security_headers(response, fastapi_app, request.url.path)


def _load_settings(app, Session):
    session = Session()
    try:
        settings_record = session.query(Settings).first()

        if not settings_record:
            config_path = os.path.join(app.root_path, 'config', 'game_config.yaml')
            if os.path.exists(config_path):
                logging.info("Migrating settings from YAML to database...")
                with open(config_path, 'r') as config_file:
                    config_data = yaml.safe_load(config_file)

                settings_record = Settings(
                    min_grok=config_data.get('min_grok', 'grok-4-1-fast-non-reasoning'),
                    max_grok=config_data.get('max_grok', 'grok-4.3'),
                    emotional_attributes=json.dumps(config_data.get('emotional_attributes', {})),
                )
                session.add(settings_record)
                session.commit()
                logging.info("Settings migrated successfully")
            else:
                logging.info("Creating default settings...")
                settings_record = Settings(
                    min_grok='grok-4-1-fast-non-reasoning',
                    max_grok='grok-4.3',
                    emotional_attributes=json.dumps({}),
                )
                session.add(settings_record)
                session.commit()

        app.config['min_grok'] = settings_record.min_grok
        app.config['max_grok'] = settings_record.max_grok
        app.config['emotional_attributes'] = json.loads(settings_record.emotional_attributes) if settings_record.emotional_attributes else {}

        logging.info("Settings loaded from database")
    except Exception as e:
        logging.error(f"Error loading settings: {e}")
        app.config['min_grok'] = 'grok-4-1-fast-non-reasoning'
        app.config['max_grok'] = 'grok-4.3'
        app.config['emotional_attributes'] = {}
    finally:
        session.close()


def _apply_llm_defaults(app):
    from .services.llm_provider import env_provider_defaults
    env_defaults = env_provider_defaults()
    app.config['llm_provider'] = env_defaults['provider']
    app.config['llm_base_url'] = env_defaults['base_url']
    use_legacy_grok_models = env_defaults['provider'] == 'xai'
    if os.getenv('LLM_FAST_MODEL') or os.getenv('LLM_MODEL'):
        app.config['llm_fast_model'] = env_defaults['fast_model']
    elif use_legacy_grok_models:
        app.config['llm_fast_model'] = app.config.get('min_grok') or env_defaults['fast_model']
    else:
        app.config['llm_fast_model'] = env_defaults['fast_model']
    if os.getenv('LLM_REASONING_MODEL'):
        app.config['llm_reasoning_model'] = env_defaults['reasoning_model']
    elif use_legacy_grok_models:
        app.config['llm_reasoning_model'] = app.config.get('max_grok') or env_defaults['reasoning_model']
    else:
        app.config['llm_reasoning_model'] = env_defaults['reasoning_model']
    app.config['llm_vision_model'] = env_defaults['vision_model']
    app.config['tts_provider'] = env_defaults['tts_provider']


def createApp(*, testing=False, session_factory=None, config_overrides=None):
    """Application factory. Returns a FastAPI app (ASGI)."""
    global _LAST_APP
    load_dotenv()

    app = FastAPI(
        title='Procedural RPG Generator',
        docs_url='/docs',
        redoc_url='/redoc',
        openapi_url='/openapi.json',
    )
    app.config = AppConfig()
    # Filesystem path for templates/config. Do not assign FastAPI.root_path:
    # that attribute is the ASGI mount prefix, not a directory.
    app.state.root_path = str(APP_DIR)
    instance_path = str(PROJECT_ROOT / 'instance')
    os.makedirs(instance_path, exist_ok=True)
    app.state.instance_path = instance_path
    app.instance_path = instance_path

    secret_key = os.getenv('SECRET_KEY')
    env_name = (os.getenv('APP_ENV') or os.getenv('FLASK_ENV') or '').lower()
    if not secret_key:
        if env_name == 'production':
            raise RuntimeError(
                "SECRET_KEY environment variable is required in production"
            )
        secret_key = secrets.token_hex(32)
        if not testing:
            logging.warning(
                "SECRET_KEY not set; using an ephemeral random key. "
                "Sessions will be invalidated on every restart. Set SECRET_KEY in your .env."
            )
    if testing and not secret_key:
        secret_key = 'test-secret'
    app.config['SECRET_KEY'] = secret_key

    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = (
        os.getenv('SESSION_COOKIE_SECURE', '0') == '1'
    )

    try:
        remember_days = int(os.getenv('REMEMBER_ME_DAYS', '30'))
    except ValueError:
        remember_days = 30
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=remember_days)

    try:
        max_content = int(os.getenv('MAX_CONTENT_LENGTH', str(DEFAULT_MAX_CONTENT_LENGTH)))
    except ValueError:
        max_content = DEFAULT_MAX_CONTENT_LENGTH
    app.config['MAX_CONTENT_LENGTH'] = max_content

    # Production defaults: gates on. Test apps turn them off unless asked.
    app.config['CSRF_ENABLED'] = not testing
    app.config['LOGIN_REQUIRED'] = not testing
    app.config['GROK_API_KEY_REQUIRED'] = not testing
    app.config['LLM_API_KEY_REQUIRED'] = not testing
    app.config['RATE_LIMIT_ENABLED'] = not testing

    apply_dev_key_fallback(app)
    _install_log_scrubbing()

    if not testing:
        limiter.init_app(app)
    else:
        limiter.enabled = False

    if session_factory is None and not testing:
        engine = get_engine()
        # Legacy MySQL databases may still have signed INT keys. Convert
        # them before create_all so new unsigned FKs (UserSettings, …)
        # are accepted. No-op on SQLite and already-unsigned schemas.
        # AUTO_MIGRATE=0 skips this along with the other schema extras.
        if os.getenv('AUTO_MIGRATE', '1') != '0':
            ensure_mysql_unsigned_ids(engine)
        Base.metadata.create_all(engine)
        Session = get_session_factory()
        app.config['SESSION_FACTORY'] = Session
        app.config['DATABASE_URL'] = resolve_database_url()
        run_startup_tasks(engine, Session)
        _load_settings(app, Session)
        _apply_llm_defaults(app)
    else:
        if session_factory is not None:
            app.config['SESSION_FACTORY'] = session_factory
        app.config.setdefault('min_grok', 'mock-model')
        app.config.setdefault('max_grok', 'mock-model')
        app.config.setdefault('emotional_attributes', {})
        app.config.setdefault('llm_provider', 'xai')
        app.config.setdefault('tts_provider', 'none')

    if config_overrides:
        app.config.update(config_overrides)

    # Built React assets, when present. API / docs routes stay registered
    # separately so the SPA fallback cannot shadow them.
    from app.spa import FRONTEND_DIST, spa_fallback
    assets_dir = FRONTEND_DIST / 'assets'
    if assets_dir.is_dir():
        app.mount('/assets', StaticFiles(directory=str(assets_dir)), name='frontend-assets')

    from app.routers import register_routers
    register_routers(app)

    app.add_api_route(
        '/{full_path:path}',
        spa_fallback,
        methods=['GET'],
        include_in_schema=False,
        operation_id='spa_fallback',
    )

    app.add_middleware(RequestContextMiddleware, fastapi_app=app)

    @app.exception_handler(413)
    async def too_large_handler(request, exc):
        return JSONResponse(
            {'success': False, 'message': 'Request body too large.'},
            status_code=413,
        )

    from contextlib import contextmanager
    from app.webctx import bind_app

    @contextmanager
    def _app_context():
        with bind_app(app):
            yield app

    app.app_context = _app_context

    logging.info("App creation complete")
    _LAST_APP = app
    return app
