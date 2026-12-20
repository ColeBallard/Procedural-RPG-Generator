"""Serve the built React SPA from frontend/dist in production."""
from __future__ import annotations

from pathlib import Path

from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = PROJECT_ROOT / 'frontend' / 'dist'

_RESERVED_PREFIXES = (
    'api/',
    'auth/',
    'docs',
    'redoc',
    'openapi.json',
    'create_seed',
    'initialize_world_building',
    'initialize_world_building_stream',
    'analyze_stereotype',
    'static/',
    'templates/',
)

_FALLBACK_HTML = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Procedural RPG Generator</title>
  </head>
  <body>
    <p>The React frontend has not been built yet. From the repository root:</p>
    <pre>cd frontend && npm ci && npm run build</pre>
  </body>
</html>
"""


def dist_ready() -> bool:
    return (FRONTEND_DIST / 'index.html').is_file()


def spa_index():
    index = FRONTEND_DIST / 'index.html'
    if index.is_file():
        return FileResponse(index)
    return HTMLResponse(_FALLBACK_HTML, status_code=200)


def spa_fallback(full_path: str):
    cleaned = (full_path or '').lstrip('/')
    if any(cleaned == prefix.rstrip('/') or cleaned.startswith(prefix) for prefix in _RESERVED_PREFIXES):
        return JSONResponse({'detail': 'Not Found'}, status_code=404)

    if cleaned:
        candidate = (FRONTEND_DIST / cleaned).resolve()
        dist_root = FRONTEND_DIST.resolve()
        if candidate.is_file() and (candidate == dist_root or dist_root in candidate.parents):
            return FileResponse(candidate)

    return spa_index()
