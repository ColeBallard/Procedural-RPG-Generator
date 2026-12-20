"""Jinja template rendering for the existing web UI."""
from pathlib import Path

from starlette.templating import Jinja2Templates

from app.webctx import get_bound_request

_TEMPLATES_DIR = Path(__file__).resolve().parent / 'templates'
templates = Jinja2Templates(directory=str(_TEMPLATES_DIR))


def _url_for(name, **kwargs):
    if name == 'static':
        filename = kwargs.get('filename', '')
        return f'/static/{filename}'
    return '/'


templates.env.globals['url_for'] = _url_for


def render_template(name, **context):
    request = get_bound_request()
    if request is None:
        raise RuntimeError('render_template requires a bound request')
    context.setdefault('request', request)
    return templates.TemplateResponse(request, name, context)
