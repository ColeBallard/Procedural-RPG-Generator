"""Pluggable TTS provider names and availability helpers.

ElevenLabs remains an optional paid backend. ``browser`` means the frontend
uses the Web Speech API (zero cost, no server key). ``none`` disables TTS
entirely so the game runs without any speech service.
"""
from __future__ import annotations

from typing import Optional

from app.services.llm_provider import TTS_PROVIDERS, normalize_tts_provider

__all__ = [
    'TTS_PROVIDERS',
    'normalize_tts_provider',
    'tts_is_available',
]


def tts_is_available(provider: Optional[str], *, elevenlabs_key: Optional[str] = None) -> bool:
    """Whether the chosen TTS backend can speak a line right now."""
    name = normalize_tts_provider(provider)
    if name == 'none':
        return False
    if name == 'browser':
        return True
    if name == 'elevenlabs':
        return bool(elevenlabs_key)
    return False
