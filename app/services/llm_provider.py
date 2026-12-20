"""OpenAI-compatible LLM provider configuration and client factory.

Every narrative, world-building, scenario, and vision call goes through an
OpenAI-compatible ``/v1/chat/completions`` endpoint. Built-in presets cover
OpenRouter, local runtimes (Ollama, LM Studio), OpenAI, and xAI; ``custom``
accepts any other compatible ``base_url``.

Local providers do not require an API key. The OpenAI SDK still wants a
non-empty ``api_key`` string, so a placeholder is supplied when the caller
has none.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any, Mapping, Optional
from urllib.parse import urlparse

from openai import OpenAI

# Placeholder the OpenAI SDK accepts when a local runtime ignores auth.
LOCAL_API_KEY_PLACEHOLDER = 'not-needed'

PROVIDER_PRESETS: dict[str, dict[str, Any]] = {
    'openrouter': {
        'label': 'OpenRouter',
        'base_url': 'https://openrouter.ai/api/v1',
        'requires_api_key': True,
        'default_model': 'openrouter/free',
        'default_fast_model': 'openrouter/free',
        'default_reasoning_model': 'openrouter/free',
        'default_vision_model': 'openrouter/free',
        'openrouter_headers': True,
    },
    'ollama': {
        'label': 'Ollama (local)',
        'base_url': 'http://localhost:11434/v1',
        'requires_api_key': False,
        'default_model': 'llama3.2',
        'default_fast_model': 'llama3.2',
        'default_reasoning_model': 'llama3.2',
        'default_vision_model': 'llama3.2',
        'openrouter_headers': False,
    },
    'lmstudio': {
        'label': 'LM Studio (local)',
        'base_url': 'http://localhost:1234/v1',
        'requires_api_key': False,
        'default_model': 'local-model',
        'default_fast_model': 'local-model',
        'default_reasoning_model': 'local-model',
        'default_vision_model': 'local-model',
        'openrouter_headers': False,
    },
    'openai': {
        'label': 'OpenAI',
        'base_url': 'https://api.openai.com/v1',
        'requires_api_key': True,
        'default_model': 'gpt-4o-mini',
        'default_fast_model': 'gpt-4o-mini',
        'default_reasoning_model': 'gpt-4o',
        'default_vision_model': 'gpt-4o',
        'openrouter_headers': False,
    },
    'xai': {
        'label': 'xAI (Grok)',
        'base_url': 'https://api.x.ai/v1',
        'requires_api_key': True,
        'default_model': 'grok-4-1-fast-non-reasoning',
        'default_fast_model': 'grok-4-1-fast-non-reasoning',
        'default_reasoning_model': 'grok-4.3',
        'default_vision_model': 'grok-2-vision-1212',
        'openrouter_headers': False,
    },
    'custom': {
        'label': 'Custom OpenAI-compatible',
        'base_url': '',
        'requires_api_key': False,
        'default_model': '',
        'default_fast_model': '',
        'default_reasoning_model': '',
        'default_vision_model': '',
        'openrouter_headers': False,
    },
}

KNOWN_PROVIDERS = tuple(PROVIDER_PRESETS.keys())
TTS_PROVIDERS = ('none', 'browser', 'elevenlabs')
DEFAULT_PROVIDER = 'xai'
DEFAULT_TTS_PROVIDER = 'none'


@dataclass
class LLMConfig:
    """Resolved provider settings for one request / user."""

    provider: str = DEFAULT_PROVIDER
    base_url: str = PROVIDER_PRESETS[DEFAULT_PROVIDER]['base_url']
    fast_model: str = PROVIDER_PRESETS[DEFAULT_PROVIDER]['default_fast_model']
    reasoning_model: str = PROVIDER_PRESETS[DEFAULT_PROVIDER]['default_reasoning_model']
    vision_model: str = PROVIDER_PRESETS[DEFAULT_PROVIDER]['default_vision_model']
    tts_provider: str = DEFAULT_TTS_PROVIDER
    requires_api_key: bool = True
    extra_headers: dict[str, str] = field(default_factory=dict)

    @property
    def model(self) -> str:
        """Alias used by callers that still speak in a single-model world."""
        return self.fast_model

    def model_for_tier(self, tier: str = 'fast') -> str:
        if tier == 'reasoning':
            return self.reasoning_model or self.fast_model
        if tier == 'vision':
            return self.vision_model or self.reasoning_model or self.fast_model
        return self.fast_model

    def to_public_dict(self) -> dict[str, Any]:
        return {
            'provider': self.provider,
            'base_url': self.base_url,
            'model': self.fast_model,
            'fast_model': self.fast_model,
            'reasoning_model': self.reasoning_model,
            'vision_model': self.vision_model,
            'tts_provider': self.tts_provider,
            'requires_api_key': self.requires_api_key,
            # Backward-compatible aliases for the previous Grok-only UI.
            'min_grok': self.fast_model,
            'max_grok': self.reasoning_model,
        }


def normalize_provider(value: Optional[str]) -> str:
    name = (value or '').strip().lower()
    if name in PROVIDER_PRESETS:
        return name
    return DEFAULT_PROVIDER


def normalize_tts_provider(value: Optional[str]) -> str:
    name = (value or '').strip().lower()
    if name in TTS_PROVIDERS:
        return name
    return DEFAULT_TTS_PROVIDER


def preset_for(provider: str) -> dict[str, Any]:
    return PROVIDER_PRESETS[normalize_provider(provider)]


def is_local_provider(provider: str) -> bool:
    return not preset_for(provider).get('requires_api_key', True)


def validate_base_url(base_url: str) -> str:
    """Return a cleaned http(s) base URL or raise ``ValueError``."""
    cleaned = (base_url or '').strip().rstrip('/')
    if not cleaned:
        raise ValueError('base_url is required')
    parsed = urlparse(cleaned)
    if parsed.scheme not in ('http', 'https') or not parsed.netloc:
        raise ValueError('base_url must be an http or https URL')
    return cleaned


def openrouter_headers() -> dict[str, str]:
    referer = (
        os.getenv('OPENROUTER_HTTP_REFERER')
        or os.getenv('LLM_HTTP_REFERER')
        or 'https://github.com/ColeBallard/Procedural-RPG-Generator'
    )
    title = (
        os.getenv('OPENROUTER_X_TITLE')
        or os.getenv('LLM_APP_TITLE')
        or 'Procedural RPG Generator'
    )
    return {
        'HTTP-Referer': referer,
        'X-Title': title,
    }


def env_provider_defaults() -> dict[str, str]:
    """Server-wide defaults from the environment (not secrets)."""
    provider = normalize_provider(os.getenv('LLM_PROVIDER') or DEFAULT_PROVIDER)
    preset = preset_for(provider)
    fast = (
        os.getenv('LLM_FAST_MODEL')
        or os.getenv('LLM_MODEL')
        or preset['default_fast_model']
    )
    reasoning = (
        os.getenv('LLM_REASONING_MODEL')
        or preset['default_reasoning_model']
        or fast
    )
    vision = (
        os.getenv('LLM_VISION_MODEL')
        or preset['default_vision_model']
        or reasoning
        or fast
    )
    base_url = (os.getenv('LLM_BASE_URL') or preset['base_url'] or '').strip()
    tts = normalize_tts_provider(os.getenv('TTS_PROVIDER') or DEFAULT_TTS_PROVIDER)
    return {
        'provider': provider,
        'base_url': base_url,
        'fast_model': fast,
        'reasoning_model': reasoning,
        'vision_model': vision,
        'tts_provider': tts,
    }


def _first_text(mapping: Optional[Mapping[str, Any]], *keys: str) -> Optional[str]:
    if not mapping:
        return None
    for key in keys:
        value = mapping.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
        if value not in (None, '') and not isinstance(value, str):
            text = str(value).strip()
            if text:
                return text
    return None


def resolve_llm_config(
    overrides: Optional[Mapping[str, Any]] = None,
    *,
    fallback: Optional[Mapping[str, Any]] = None,
) -> LLMConfig:
    """Merge env defaults, optional global fallback, and per-user overrides.

    When the caller selects a provider, that preset's base URL and default
    models are used unless the same layer also supplied explicit values.
    This stops a leftover xAI ``LLM_BASE_URL`` / ``min_grok`` from sticking
    to an Ollama or OpenRouter selection.
    """
    env = env_provider_defaults()
    override_provider = _first_text(overrides, 'provider')
    fallback_provider = _first_text(fallback, 'provider')
    provider = normalize_provider(
        override_provider or fallback_provider or env.get('provider')
    )
    preset = preset_for(provider)
    provider_switched = bool(
        (override_provider and normalize_provider(override_provider) != env.get('provider'))
        or (
            not override_provider
            and fallback_provider
            and normalize_provider(fallback_provider) != env.get('provider')
        )
    )

    def _pick(*candidates, default=''):
        for value in candidates:
            if isinstance(value, str) and value.strip():
                return value.strip()
        return default

    fast = _pick(
        _first_text(overrides, 'fast_model', 'model', 'min_grok'),
        None if (override_provider or provider_switched) else _first_text(
            fallback, 'fast_model', 'model', 'min_grok'
        ),
        None if provider_switched else env.get('fast_model'),
        preset['default_fast_model'],
    )
    reasoning = _pick(
        _first_text(overrides, 'reasoning_model', 'max_grok'),
        None if (override_provider or provider_switched) else _first_text(
            fallback, 'reasoning_model', 'max_grok'
        ),
        None if provider_switched else env.get('reasoning_model'),
        preset['default_reasoning_model'],
        fast,
    )
    vision = _pick(
        _first_text(overrides, 'vision_model'),
        None if (override_provider or provider_switched) else _first_text(
            fallback, 'vision_model'
        ),
        None if provider_switched else env.get('vision_model'),
        preset['default_vision_model'],
        reasoning,
        fast,
    )
    tts = normalize_tts_provider(
        _first_text(overrides, 'tts_provider')
        or _first_text(fallback, 'tts_provider')
        or env.get('tts_provider')
    )

    raw_base = _pick(
        _first_text(overrides, 'base_url'),
        None if (override_provider or provider_switched) else _first_text(
            fallback, 'base_url'
        ),
        None if provider_switched else env.get('base_url'),
        preset['base_url'],
    )
    if raw_base:
        try:
            base_url = validate_base_url(raw_base)
        except ValueError:
            base_url = preset['base_url'] or raw_base
    else:
        base_url = preset['base_url'] or ''

    extra = openrouter_headers() if (
        preset.get('openrouter_headers')
        or 'openrouter.ai' in (base_url or '')
    ) else {}

    return LLMConfig(
        provider=provider,
        base_url=base_url,
        fast_model=str(fast).strip(),
        reasoning_model=str(reasoning).strip(),
        vision_model=str(vision).strip(),
        tts_provider=tts,
        requires_api_key=bool(preset.get('requires_api_key', True)),
        extra_headers=extra,
    )


def llm_is_ready(config: LLMConfig, api_key: Optional[str]) -> bool:
    """True when the resolved config can issue a chat completion."""
    if not config.base_url or not config.fast_model:
        return False
    if config.requires_api_key and not (api_key or '').strip():
        return False
    return True


def make_openai_client(config: LLMConfig, api_key: Optional[str] = None) -> OpenAI:
    """Build a per-request OpenAI-compatible client for ``config``."""
    key = (api_key or '').strip() or LOCAL_API_KEY_PLACEHOLDER
    kwargs: dict[str, Any] = {
        'api_key': key,
        'base_url': config.base_url,
    }
    if config.extra_headers:
        kwargs['default_headers'] = dict(config.extra_headers)
    return OpenAI(**kwargs)


def public_presets() -> list[dict[str, Any]]:
    """JSON-serializable preset catalog for the settings UI."""
    out = []
    for name, preset in PROVIDER_PRESETS.items():
        out.append({
            'id': name,
            'label': preset['label'],
            'base_url': preset['base_url'],
            'requires_api_key': preset['requires_api_key'],
            'default_fast_model': preset['default_fast_model'],
            'default_reasoning_model': preset['default_reasoning_model'],
            'default_vision_model': preset['default_vision_model'],
        })
    return out
