import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type {
  ClockPayload,
  SeedData,
  TranscriptEntry,
  TtsProvider,
  WorldMapPayload,
  WorldPayload,
} from '../api/types'
import { useTts } from '../hooks/useTts'
import { CharacterSheet } from './CharacterSheet'
import { ScenarioPanel } from './ScenarioPanel'
import { WorldMap } from './WorldMap'

interface Props {
  seedId: number
  seedData?: SeedData | null
  building: boolean
  ttsProvider: TtsProvider | string
  elevenLabsReady: boolean
  onWorldReady: () => void
}

const PAGE_SIZE = 25

export function GameHud({ seedId, seedData, building, ttsProvider, elevenLabsReady, onWorldReady }: Props) {
  const [world, setWorld] = useState<WorldPayload | null>(null)
  const [map, setMap] = useState<WorldMapPayload | null>(null)
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [action, setAction] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<string[]>([])
  const [dice, setDice] = useState<Record<string, unknown> | null>(null)
  const [leftTab, setLeftTab] = useState<'map' | 'places' | 'folk' | 'quests'>('map')
  const logRef = useRef<HTMLDivElement | null>(null)
  const tts = useTts(ttsProvider, elevenLabsReady)

  const visibleEntries = useMemo(
    () => transcript.slice(Math.max(0, transcript.length - visibleCount)),
    [transcript, visibleCount],
  )

  async function refreshWorld() {
    const payload = await api.getWorld(seedId)
    setWorld(payload)
    setTranscript(payload.transcript || [])
    setVisibleCount(PAGE_SIZE)
    try {
      setMap(await api.getWorldMap(seedId))
    } catch {
      setMap(null)
    }
    if (!payload.scenario) {
      try {
        const next = await api.getSuggestions(seedId)
        setSuggestions(next.suggestions || [])
      } catch {
        setSuggestions([])
      }
    } else {
      setSuggestions([])
    }
    onWorldReady()
  }

  useEffect(() => {
    let cancelled = false
    async function boot() {
      setError('')
      if (building && seedData) {
        setProgress(['Starting world building…'])
        setTranscript([])
        try {
          await api.streamWorld(seedId, seedData, (event) => {
            if (cancelled) return
            if (event.type === 'progress' && event.message) {
              setProgress((current) => [...current, event.message || ''])
            } else if (event.type === 'error') {
              setError(event.message || 'World building failed.')
            }
          })
          if (!cancelled) await refreshWorld()
        } catch (err) {
          if (!cancelled) setError(err instanceof ApiError ? err.message : 'World building failed.')
        }
        return
      }
      try {
        await refreshWorld()
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load world.')
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [seedId, building])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [transcript, progress])

  function appendEntries(entries: TranscriptEntry[] | undefined) {
    if (!entries?.length) return
    setTranscript((current) => [...current, ...entries])
    for (const entry of entries) {
      if (entry.kind === 'dice' && entry.meta) setDice(entry.meta)
      tts.enqueue(seedId, entry)
    }
    if (dice) {
      window.setTimeout(() => setDice(null), 1400)
    }
  }

  async function submitAction(text = action) {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api.submitTurn(seedId, trimmed)
      appendEntries(result.entries)
      setAction('')
      if (result.clock) setWorld((current) => current && { ...current, clock: result.clock as ClockPayload, scenario: result.scenario || null })
      if (result.scenario) {
        setWorld((current) => current && { ...current, scenario: result.scenario || null })
        setSuggestions([])
      } else {
        setSuggestions(result.suggestions || [])
        await refreshWorld()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Turn failed.')
    } finally {
      setBusy(false)
    }
  }

  async function travel(destinationId: number) {
    setBusy(true)
    setError('')
    try {
      const result = await api.travel(seedId, destinationId)
      appendEntries(result.entries)
      await refreshWorld()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Travel failed.')
    } finally {
      setBusy(false)
    }
  }

  async function scenarioAction(payload: Record<string, unknown>) {
    if (!world?.scenario) return
    setBusy(true)
    setError('')
    try {
      const result = await api.scenarioAction(seedId, world.scenario.id, payload)
      appendEntries(result.entries)
      if (result.resolved) {
        await refreshWorld()
      } else if (result.view) {
        setWorld((current) => current && { ...current, scenario: result.view || null })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Scenario action failed.')
    } finally {
      setBusy(false)
    }
  }

  async function abortScenario() {
    if (!world?.scenario) return
    try {
      await api.abortScenario(seedId, world.scenario.id)
    } finally {
      await refreshWorld()
    }
  }

  const knownFolk = (world?.characters || []).filter((npc) => npc.acquaintance_level !== 'unknown')
  const scenarioActive = world?.scenario?.status === 'active'

  return (
    <div className="hud">
      <aside className="hud-panel">
        <div className="chip-row" style={{ marginBottom: '0.7rem' }}>
          {(['map', 'places', 'folk', 'quests'] as const).map((tab) => (
            <button key={tab} className={`tab ${leftTab === tab ? 'active' : ''}`} onClick={() => setLeftTab(tab)}>{tab}</button>
          ))}
        </div>
        {leftTab === 'map' && (
          <WorldMap
            map={map}
            currentLocationId={world?.current_location?.id}
            destinations={scenarioActive ? [] : world?.destinations || []}
            onTravel={(id) => void travel(id)}
          />
        )}
        {leftTab === 'places' && (
          <div className="stack">
            <p className="muted">Now: {world?.current_location?.name || 'Unknown'}</p>
            {(world?.locations || []).map((loc) => (
              <div key={loc.id}><strong>{loc.name}</strong><div className="muted">{loc.description}</div></div>
            ))}
            {(world?.events || []).map((event) => (
              <div key={event.id}><strong>{event.name}</strong><div className="muted">{event.description}</div></div>
            ))}
          </div>
        )}
        {leftTab === 'folk' && (
          <div className="stack">
            {knownFolk.map((npc) => (
              <div key={npc.id}><strong>{npc.display_name || npc.name}</strong><div className="muted">{npc.description}</div></div>
            ))}
            {!knownFolk.length && <p className="muted">No acquaintances yet.</p>}
          </div>
        )}
        {leftTab === 'quests' && (
          <div className="stack">
            {(world?.quests || []).map((quest) => (
              <div key={quest.id}>
                <strong>{quest.name}</strong>
                <div className="muted">{quest.description}</div>
                <div className="muted">Reward: {quest.exp_reward ?? 0} XP · {quest.currency_reward ?? 0} coin</div>
              </div>
            ))}
            {!world?.quests?.length && <p className="muted">No quests recorded.</p>}
          </div>
        )}
      </aside>

      <section className="hud-panel">
        <div className="map-toolbar">
          <h3>Arbiter Log</h3>
          <div className="chip-row">
            {world?.clock?.display && <span className="clock">{world.clock.display}</span>}
            <label className="muted">
              <input
                type="checkbox"
                checked={tts.enabled}
                disabled={!tts.available && ttsProvider !== 'none'}
                onChange={(e) => tts.setEnabled(e.target.checked)}
              /> TTS
            </label>
          </div>
        </div>
        {building && progress.length > 0 && !world && (
          <div className="progress-log stack">
            {progress.map((line, index) => <div key={index} className="entry">{line}</div>)}
          </div>
        )}
        <div className="transcript" ref={logRef}>
          {transcript.length > visibleCount && (
            <button className="ghost-btn" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>Show earlier lines</button>
          )}
          {visibleEntries.map((entry) => (
            <article key={entry.id} className={`entry ${entry.kind}`}>
              {(entry.kind === 'narration' || entry.kind === 'dialogue') && (
                <button className="tts-btn" onClick={() => tts.toggleEntry(seedId, entry)} aria-label="Play line">
                  {tts.playingId === entry.id ? '■' : '▶'}
                </button>
              )}
              <div className="speaker">{entry.speaker || entry.kind}</div>
              <p>{entry.text}</p>
            </article>
          ))}
        </div>
        {error && <div className="error-banner">{error}</div>}
        {scenarioActive && world?.scenario ? (
          <ScenarioPanel
            view={world.scenario}
            items={world.items || []}
            busy={busy}
            error={error}
            onAction={(payload) => void scenarioAction(payload)}
            onAbort={() => void abortScenario()}
          />
        ) : (
          <div className="composer">
            <div className="chip-row">
              {suggestions.map((suggestion) => (
                <button key={suggestion} className="chip" onClick={() => void submitAction(suggestion)} disabled={busy || !world?.main_character}>
                  {suggestion}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="Declare your action… (Ctrl+Enter to submit)"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void submitAction()
                }
              }}
            />
            <button className="gold-btn" onClick={() => void submitAction()} disabled={busy || !action.trim() || !world?.main_character}>
              {busy ? 'The Arbiter is weighing…' : 'Submit action'}
            </button>
          </div>
        )}
      </section>

      <aside className="hud-panel">
        <h3>Character</h3>
        <CharacterSheet
          character={world?.main_character || null}
          stats={world?.stats || []}
          skills={world?.skills || []}
          statuses={world?.statuses || []}
          relationships={world?.relationships || []}
        />
        <h3 style={{ marginTop: '1rem' }}>Inventory</h3>
        <div className="stack">
          {(world?.items || []).map((item) => (
            <div key={item.id}><strong>{item.name}</strong><div className="muted">{item.description}</div></div>
          ))}
          {!world?.items?.length && <p className="muted">Pack is empty.</p>}
        </div>
      </aside>

      {dice && (
        <div className={`dice-overlay visible ${dice.success ? 'success' : 'failure'}`}>
          <div className="dice-card">
            <div className="dice-face">{String(dice.d20 ?? '?')}</div>
            <div>{String(dice.ability || 'check')} vs DC {String(dice.dc ?? '?')}</div>
            <div className="muted">Total {String(dice.total ?? '?')}</div>
          </div>
        </div>
      )}
    </div>
  )
}
