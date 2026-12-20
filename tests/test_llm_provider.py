"""Unit tests for the OpenAI-compatible provider layer."""
from unittest.mock import patch

import pytest

from app.services.llm_provider import (
    LOCAL_API_KEY_PLACEHOLDER,
    LLMConfig,
    llm_is_ready,
    make_openai_client,
    public_presets,
    resolve_llm_config,
    validate_base_url,
)
from app.services.tts_provider import tts_is_available


def test_openrouter_preset_sets_base_url_and_headers():
    config = resolve_llm_config({'provider': 'openrouter', 'fast_model': 'openrouter/free'})
    assert config.provider == 'openrouter'
    assert config.base_url == 'https://openrouter.ai/api/v1'
    assert config.requires_api_key is True
    assert config.extra_headers['HTTP-Referer']
    assert config.extra_headers['X-Title']


def test_ollama_preset_is_key_optional_and_local():
    config = resolve_llm_config({'provider': 'ollama'})
    assert config.base_url == 'http://localhost:11434/v1'
    assert config.requires_api_key is False
    assert llm_is_ready(config, api_key='') is True
    assert config.extra_headers == {}


def test_lmstudio_preset_uses_local_endpoint():
    config = resolve_llm_config({'provider': 'lmstudio'})
    assert config.base_url == 'http://localhost:1234/v1'
    assert llm_is_ready(config, None) is True


def test_custom_base_url_is_honoured():
    config = resolve_llm_config({
        'provider': 'custom',
        'base_url': 'http://127.0.0.1:8080/v1',
        'fast_model': 'my-model',
    })
    assert config.base_url == 'http://127.0.0.1:8080/v1'
    assert config.fast_model == 'my-model'
    assert llm_is_ready(config, '') is True


def test_custom_provider_without_model_is_not_ready():
    config = resolve_llm_config({
        'provider': 'custom',
        'base_url': 'http://127.0.0.1:8080/v1',
        'fast_model': '',
        'model': '',
        'min_grok': '',
    })
    # Empty overrides fall through to env/preset defaults; force a blank
    # model on the resolved object to assert the readiness check itself.
    config.fast_model = ''
    assert llm_is_ready(config, 'abcd') is False


def test_remote_provider_requires_api_key():
    config = resolve_llm_config({'provider': 'openai', 'fast_model': 'gpt-4o-mini'})
    assert llm_is_ready(config, '') is False
    assert llm_is_ready(config, 'sk-test-key') is True


def test_legacy_min_max_grok_aliases_map_to_tiers():
    config = resolve_llm_config({
        'provider': 'xai',
        'min_grok': 'fast-legacy',
        'max_grok': 'reason-legacy',
    })
    assert config.fast_model == 'fast-legacy'
    assert config.reasoning_model == 'reason-legacy'
    assert config.model_for_tier('fast') == 'fast-legacy'
    assert config.model_for_tier('reasoning') == 'reason-legacy'


def test_validate_base_url_rejects_non_http():
    with pytest.raises(ValueError):
        validate_base_url('file:///etc/passwd')
    with pytest.raises(ValueError):
        validate_base_url('')


def test_make_openai_client_uses_placeholder_key_for_local():
    config = resolve_llm_config({'provider': 'ollama'})
    with patch('app.services.llm_provider.OpenAI') as ctor:
        make_openai_client(config, api_key='')
    kwargs = ctor.call_args.kwargs
    assert kwargs['api_key'] == LOCAL_API_KEY_PLACEHOLDER
    assert kwargs['base_url'] == 'http://localhost:11434/v1'
    assert 'default_headers' not in kwargs


def test_make_openai_client_sends_openrouter_headers():
    config = resolve_llm_config({'provider': 'openrouter'})
    with patch('app.services.llm_provider.OpenAI') as ctor:
        make_openai_client(config, api_key='sk-or-test')
    kwargs = ctor.call_args.kwargs
    assert kwargs['api_key'] == 'sk-or-test'
    assert kwargs['base_url'] == 'https://openrouter.ai/api/v1'
    assert 'HTTP-Referer' in kwargs['default_headers']
    assert 'X-Title' in kwargs['default_headers']


def test_public_presets_include_required_ids():
    ids = {p['id'] for p in public_presets()}
    assert ids == {'openrouter', 'ollama', 'lmstudio', 'openai', 'xai', 'custom'}


def test_tts_availability_matrix():
    assert tts_is_available('none') is False
    assert tts_is_available('browser') is True
    assert tts_is_available('elevenlabs', elevenlabs_key=None) is False
    assert tts_is_available('elevenlabs', elevenlabs_key='el-key-1234567890') is True


def test_llm_config_public_dict_keeps_legacy_aliases():
    config = LLMConfig(fast_model='fast', reasoning_model='reason')
    payload = config.to_public_dict()
    assert payload['min_grok'] == 'fast'
    assert payload['max_grok'] == 'reason'
