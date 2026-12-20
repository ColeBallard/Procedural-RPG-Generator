import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { LlmKeyStatus, ProviderPreset, SettingsPayload, TtsProvider } from '../api/types'

interface Props {
  onBack: () => void
  onChanged: () => void
}

const FALLBACK_PRESETS: ProviderPreset[] = [
  { id: 'openrouter', label: 'OpenRouter', base_url: 'https://openrouter.ai/api/v1', requires_api_key: true, default_fast_model: 'openrouter/free', default_reasoning_model: 'openrouter/free', default_vision_model: 'openrouter/free' },
  { id: 'ollama', label: 'Ollama (local)', base_url: 'http://localhost:11434/v1', requires_api_key: false, default_fast_model: 'llama3.2', default_reasoning_model: 'llama3.2', default_vision_model: 'llama3.2' },
  { id: 'lmstudio', label: 'LM Studio (local)', base_url: 'http://localhost:1234/v1', requires_api_key: false, default_fast_model: 'local-model', default_reasoning_model: 'local-model', default_vision_model: 'local-model' },
  { id: 'openai', label: 'OpenAI', base_url: 'https://api.openai.com/v1', requires_api_key: true, default_fast_model: 'gpt-4o-mini', default_reasoning_model: 'gpt-4o', default_vision_model: 'gpt-4o' },
  { id: 'xai', label: 'xAI (Grok)', base_url: 'https://api.x.ai/v1', requires_api_key: true, default_fast_model: 'grok-4-1-fast-non-reasoning', default_reasoning_model: 'grok-4.3', default_vision_model: 'grok-2-vision-1212' },
  { id: 'custom', label: 'Custom OpenAI-compatible', base_url: '', requires_api_key: false, default_fast_model: '', default_reasoning_model: '', default_vision_model: '' },
]

export function SettingsPanel({ onBack, onChanged }: Props) {
  const [settings, setSettings] = useState<SettingsPayload | null>(null)
  const [presets, setPresets] = useState<ProviderPreset[]>(FALLBACK_PRESETS)
  const [llmKey, setLlmKey] = useState('')
  const [elevenKey, setElevenKey] = useState('')
  const [llmStatus, setLlmStatus] = useState<LlmKeyStatus | null>(null)
  const [elevenPresent, setElevenPresent] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const selectedPreset = useMemo(
    () => presets.find((preset) => preset.id === settings?.provider) || presets[0],
    [presets, settings?.provider],
  )

  useEffect(() => {
    void (async () => {
      try {
        const [loaded, keyStatus, eleven] = await Promise.all([
          api.getSettings(),
          api.getLlmKeyStatus(),
          api.getElevenLabsKeyStatus(),
        ])
        setSettings(loaded)
        if (loaded.presets?.length) setPresets(loaded.presets)
        setLlmStatus(keyStatus)
        setElevenPresent(!!eleven.present)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load settings.')
      }
    })()
  }, [])

  function applyProvider(provider: string) {
    const preset = presets.find((item) => item.id === provider)
    setSettings((current) => current && {
      ...current,
      provider,
      base_url: preset?.base_url || current.base_url,
      fast_model: preset?.default_fast_model || current.fast_model,
      reasoning_model: preset?.default_reasoning_model || current.reasoning_model,
      vision_model: preset?.default_vision_model || current.vision_model,
      requires_api_key: preset?.requires_api_key ?? current.requires_api_key,
    })
  }

  async function save() {
    if (!settings) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api.saveSettings({
        provider: settings.provider,
        base_url: settings.base_url,
        fast_model: settings.fast_model,
        reasoning_model: settings.reasoning_model,
        vision_model: settings.vision_model,
        tts_provider: settings.tts_provider,
      })
      if (result.settings) setSettings(result.settings)
      setMessage(result.message || 'Settings saved.')
      const status = await api.getLlmKeyStatus()
      setLlmStatus(status)
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings.')
    } finally {
      setBusy(false)
    }
  }

  async function saveLlmKey() {
    setBusy(true)
    setError('')
    try {
      const status = await api.setLlmKey(llmKey)
      setLlmStatus(status)
      setLlmKey('')
      setMessage('API key saved on the server for this session.')
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save API key.')
    } finally {
      setBusy(false)
    }
  }

  async function clearLlmKey() {
    const status = await api.clearLlmKey()
    setLlmStatus(status)
    onChanged()
  }

  async function saveElevenKey() {
    setBusy(true)
    setError('')
    try {
      const status = await api.setElevenLabsKey(elevenKey)
      setElevenPresent(!!status.present)
      setElevenKey('')
      setMessage('ElevenLabs key saved.')
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save ElevenLabs key.')
    } finally {
      setBusy(false)
    }
  }

  if (!settings) {
    return (
      <div className="panel-page">
        <div className="sheet" style={{ padding: '1.4rem' }}>
          <h2>Settings</h2>
          {error ? <div className="error-banner">{error}</div> : <p className="muted">Loading…</p>}
          <button className="ghost-btn" onClick={onBack}>Back to menu</button>
        </div>
      </div>
    )
  }

  return (
    <div className="panel-page">
      <div className="sheet" style={{ padding: '1.4rem' }}>
        <h2>Settings</h2>
        <p className="muted">These choices apply only to your account. Local runtimes do not need an API key.</p>
        {error && <div className="error-banner">{error}</div>}
        {message && <div className="ok-banner">{message}</div>}

        <div className="field">
          <label htmlFor="provider">AI provider</label>
          <select id="provider" value={settings.provider} onChange={(e) => applyProvider(e.target.value)}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="base-url">Base URL</label>
          <input id="base-url" value={settings.base_url} onChange={(e) => setSettings({ ...settings, base_url: e.target.value })} placeholder="https://openrouter.ai/api/v1" />
        </div>
        <div className="field">
          <label htmlFor="fast-model">Fast model</label>
          <input id="fast-model" value={settings.fast_model} onChange={(e) => setSettings({ ...settings, fast_model: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="reasoning-model">Reasoning / world-building model</label>
          <input id="reasoning-model" value={settings.reasoning_model} onChange={(e) => setSettings({ ...settings, reasoning_model: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="vision-model">Vision model</label>
          <input id="vision-model" value={settings.vision_model} onChange={(e) => setSettings({ ...settings, vision_model: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="tts-provider">Text-to-speech</label>
          <select
            id="tts-provider"
            value={settings.tts_provider}
            onChange={(e) => setSettings({ ...settings, tts_provider: e.target.value as TtsProvider })}
          >
            <option value="none">Disabled</option>
            <option value="browser">Browser speech (Web Speech API)</option>
            <option value="elevenlabs">ElevenLabs</option>
          </select>
        </div>
        <button className="gold-btn" onClick={() => void save()} disabled={busy}>Save settings</button>

        <h3 style={{ marginTop: '1.6rem' }}>API keys</h3>
        <p className="muted">
          {selectedPreset?.requires_api_key
            ? 'This provider needs a key. It is stored encrypted in server memory for your session and never returned to the browser.'
            : 'This provider can run without a key. You may still paste one if your local server expects it.'}
        </p>
        <form className="field" onSubmit={(event) => { event.preventDefault(); void saveLlmKey() }}>
          <label htmlFor="llm-key">AI provider API key</label>
          <input id="llm-key" type="password" autoComplete="off" value={llmKey} onChange={(e) => setLlmKey(e.target.value)} placeholder="Optional for Ollama / LM Studio" />
        </form>
        <p className={llmStatus?.present ? 'ok-banner' : 'error-banner'}>
          {llmStatus?.present ? 'Provider is ready to play.' : 'Provider is not ready yet.'}
          {llmStatus?.key_bound ? ' A key is bound to this session.' : ''}
        </p>
        <div className="chip-row">
          <button className="gold-btn" onClick={() => void saveLlmKey()} disabled={busy || !llmKey.trim()}>Save key</button>
          <button className="ghost-btn" onClick={() => void clearLlmKey()} disabled={!llmStatus?.key_bound}>Clear key</button>
        </div>

        <form className="field" style={{ marginTop: '1.2rem' }} onSubmit={(event) => { event.preventDefault(); void saveElevenKey() }}>
          <label htmlFor="eleven-key">ElevenLabs API key</label>
          <input id="eleven-key" type="password" autoComplete="off" value={elevenKey} onChange={(e) => setElevenKey(e.target.value)} />
        </form>
        <p className={elevenPresent ? 'ok-banner' : 'muted'}>
          {elevenPresent ? 'ElevenLabs key is configured.' : 'No ElevenLabs key configured.'}
        </p>
        <div className="chip-row">
          <button className="gold-btn" onClick={() => void saveElevenKey()} disabled={busy || !elevenKey.trim()}>Save ElevenLabs key</button>
          <button className="ghost-btn" onClick={() => void api.clearElevenLabsKey().then(() => { setElevenPresent(false); onChanged() })} disabled={!elevenPresent}>Clear ElevenLabs key</button>
        </div>

        <div style={{ marginTop: '1.4rem' }}>
          <button className="ghost-btn" onClick={onBack}>Back to menu</button>
        </div>
      </div>
    </div>
  )
}
