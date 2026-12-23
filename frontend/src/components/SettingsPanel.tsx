import { useEffect, useMemo, useState } from 'react'
import { Tabs } from 'radix-ui'
import { ArrowLeft, KeyRound, Save, Volume2, WandSparkles } from 'lucide-react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { LlmKeyStatus, ProviderPreset, SettingsPayload, TtsProvider } from '../api/types'
import { Button } from './ui/Button'
import { Banner } from './ui/Banner'
import { Field, TextInput, TextSelect } from './ui/Field'
import { PageFrame, Panel } from './ui/Panel'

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
      <PageFrame>
        <Panel className="p-6">
          <h2 className="font-display text-3xl tracking-wide text-gold-bright">Settings</h2>
          {error ? <Banner tone="error">{error}</Banner> : <p className="mt-3 text-muted">Loading…</p>}
          <Button variant="ghost" className="mt-4" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
            Back to menu
          </Button>
        </Panel>
      </PageFrame>
    )
  }

  return (
    <PageFrame>
      <Panel className="p-5 sm:p-7">
        <h2 className="font-display text-3xl tracking-wide text-gold-bright">Settings</h2>
        <p className="mt-1 text-sm text-muted">These choices apply only to your account. Local runtimes do not need an API key.</p>
        {error && <Banner tone="error">{error}</Banner>}
        {message && <Banner tone="ok">{message}</Banner>}

        <Tabs.Root defaultValue="provider" className="mt-5">
          <Tabs.List className="mb-5 flex flex-wrap gap-2">
            <Tabs.Trigger value="provider" className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              <WandSparkles className="size-4" /> AI provider
            </Tabs.Trigger>
            <Tabs.Trigger value="speech" className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              <Volume2 className="size-4" /> Speech
            </Tabs.Trigger>
            <Tabs.Trigger value="keys" className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              <KeyRound className="size-4" /> API keys
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="provider">
            <Field label="AI provider" htmlFor="provider">
              <TextSelect id="provider" value={settings.provider} onChange={(e) => applyProvider(e.target.value)}>
                {presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.label}</option>
                ))}
              </TextSelect>
            </Field>
            <Field label="Base URL" htmlFor="base-url">
              <TextInput id="base-url" value={settings.base_url} onChange={(e) => setSettings({ ...settings, base_url: e.target.value })} placeholder="https://openrouter.ai/api/v1" />
            </Field>
            <Field label="Fast model" htmlFor="fast-model">
              <TextInput id="fast-model" value={settings.fast_model} onChange={(e) => setSettings({ ...settings, fast_model: e.target.value })} />
            </Field>
            <Field label="Reasoning / world-building model" htmlFor="reasoning-model">
              <TextInput id="reasoning-model" value={settings.reasoning_model} onChange={(e) => setSettings({ ...settings, reasoning_model: e.target.value })} />
            </Field>
            <Field label="Vision model" htmlFor="vision-model">
              <TextInput id="vision-model" value={settings.vision_model} onChange={(e) => setSettings({ ...settings, vision_model: e.target.value })} />
            </Field>
            <Button variant="gold" icon={<Save className="size-4" />} onClick={() => void save()} disabled={busy}>
              Save settings
            </Button>
          </Tabs.Content>

          <Tabs.Content value="speech">
            <Field label="Text-to-speech" htmlFor="tts-provider">
              <TextSelect
                id="tts-provider"
                value={settings.tts_provider}
                onChange={(e) => setSettings({ ...settings, tts_provider: e.target.value as TtsProvider })}
              >
                <option value="none">Disabled</option>
                <option value="browser">Browser speech (Web Speech API)</option>
                <option value="elevenlabs">ElevenLabs</option>
              </TextSelect>
            </Field>
            <Button variant="gold" icon={<Save className="size-4" />} onClick={() => void save()} disabled={busy}>
              Save settings
            </Button>
            <form className="mt-6" onSubmit={(event) => { event.preventDefault(); void saveElevenKey() }}>
              <Field label="ElevenLabs API key" htmlFor="eleven-key">
                <TextInput id="eleven-key" type="password" autoComplete="off" value={elevenKey} onChange={(e) => setElevenKey(e.target.value)} />
              </Field>
            </form>
            <Banner tone={elevenPresent ? 'ok' : 'muted'}>
              {elevenPresent ? 'ElevenLabs key is configured.' : 'No ElevenLabs key configured.'}
            </Banner>
            <div className="flex flex-wrap gap-2">
              <Button variant="gold" onClick={() => void saveElevenKey()} disabled={busy || !elevenKey.trim()}>Save ElevenLabs key</Button>
              <Button variant="ghost" onClick={() => void api.clearElevenLabsKey().then(() => { setElevenPresent(false); onChanged() })} disabled={!elevenPresent}>
                Clear ElevenLabs key
              </Button>
            </div>
          </Tabs.Content>

          <Tabs.Content value="keys">
            <p className="mb-3 text-sm text-muted">
              {selectedPreset?.requires_api_key
                ? 'This provider needs a key. It is stored encrypted in server memory for your session and never returned to the browser.'
                : 'This provider can run without a key. You may still paste one if your local server expects it.'}
            </p>
            <form onSubmit={(event) => { event.preventDefault(); void saveLlmKey() }}>
              <Field label="AI provider API key" htmlFor="llm-key">
                <TextInput id="llm-key" type="password" autoComplete="off" value={llmKey} onChange={(e) => setLlmKey(e.target.value)} placeholder="Optional for Ollama / LM Studio" />
              </Field>
            </form>
            <Banner tone={llmStatus?.present ? 'ok' : 'error'}>
              {llmStatus?.present ? 'Provider is ready to play.' : 'Provider is not ready yet.'}
              {llmStatus?.key_bound ? ' A key is bound to this session.' : ''}
            </Banner>
            <div className="flex flex-wrap gap-2">
              <Button variant="gold" onClick={() => void saveLlmKey()} disabled={busy || !llmKey.trim()}>Save key</Button>
              <Button variant="ghost" onClick={() => void clearLlmKey()} disabled={!llmStatus?.key_bound}>Clear key</Button>
            </div>
          </Tabs.Content>
        </Tabs.Root>

        <div className="mt-6">
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
            Back to menu
          </Button>
        </div>
      </Panel>
    </PageFrame>
  )
}
