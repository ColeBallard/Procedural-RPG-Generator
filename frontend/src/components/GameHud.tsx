import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Tabs } from 'radix-ui'
import {
  Backpack,
  Clock3,
  Dices,
  Map,
  Pause,
  Play,
  ScrollText,
  Send,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react'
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
import { Banner } from './ui/Banner'
import { Button } from './ui/Button'
import { TextArea } from './ui/Field'
import { MarkdownProse } from './ui/MarkdownProse'
import { SectionTitle } from './ui/Panel'
import { Hint } from './ui/Tooltip'
import { cn } from '../lib/cn'
import { fadeUp } from '../lib/motion'

interface Props {
  seedId: number
  seedData?: SeedData | null
  building: boolean
  ttsProvider: TtsProvider | string
  elevenLabsReady: boolean
  onWorldReady: () => void
}

const PAGE_SIZE = 25

const KIND_BORDER: Record<string, string> = {
  narration: 'border-l-gold',
  dialogue: 'border-l-moss-bright',
  player_input: 'border-l-[#7aa2c8]',
  dice: 'border-l-ember',
  arbiter: 'border-l-ember',
  combat: 'border-l-ember',
}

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
  const [mobilePane, setMobilePane] = useState<'world' | 'chronicle' | 'hero'>('chronicle')
  const logRef = useRef<HTMLDivElement | null>(null)
  const suggestionsInFlight = useRef<Promise<string[]> | null>(null)
  const skipNextBoot = useRef(false)
  const tts = useTts(ttsProvider, elevenLabsReady)

  const visibleEntries = useMemo(
    () => transcript.slice(Math.max(0, transcript.length - visibleCount)),
    [transcript, visibleCount],
  )

  function storyTranscript(entries: TranscriptEntry[] | undefined) {
    return (entries || []).filter((entry) => entry.kind !== 'world_building')
  }

  async function loadSuggestions() {
    if (suggestionsInFlight.current) {
      return suggestionsInFlight.current
    }
    const pending = api.getSuggestions(seedId)
      .then((next) => next.suggestions || [])
      .catch(() => [] as string[])
    suggestionsInFlight.current = pending
    try {
      return await pending
    } finally {
      if (suggestionsInFlight.current === pending) {
        suggestionsInFlight.current = null
      }
    }
  }

  async function refreshWorld(options: { fetchSuggestions?: boolean } = {}) {
    const fetchSuggestions = options.fetchSuggestions !== false
    const payload = await api.getWorld(seedId)
    setWorld(payload)
    setTranscript(storyTranscript(payload.transcript))
    setVisibleCount(PAGE_SIZE)
    try {
      setMap(await api.getWorldMap(seedId))
    } catch {
      setMap(null)
    }
    if (!payload.scenario && fetchSuggestions) {
      setSuggestions(await loadSuggestions())
    } else if (payload.scenario) {
      setSuggestions([])
    }
    onWorldReady()
  }

  useEffect(() => {
    let cancelled = false
    async function boot() {
      if (skipNextBoot.current) {
        skipNextBoot.current = false
        return
      }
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
          if (!cancelled) {
            skipNextBoot.current = true
            await refreshWorld()
            setProgress([])
          }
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
    setProgress(['The Arbiter is weighing your action…'])
    try {
      const result = await api.streamTurn(seedId, trimmed, (event) => {
        if (event.type === 'progress' && event.message) {
          setProgress((current) => [...current, event.message || ''])
        }
      })
      appendEntries(result.entries)
      setAction('')
      setProgress([])
      if (result.clock) setWorld((current) => current && { ...current, clock: result.clock as ClockPayload, scenario: result.scenario || null })
      if (result.scenario) {
        setWorld((current) => current && { ...current, scenario: result.scenario || null })
        setSuggestions([])
      } else {
        setSuggestions(result.suggestions || [])
        await refreshWorld({ fetchSuggestions: false })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Turn failed.')
    } finally {
      setBusy(false)
      setProgress([])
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

  const worldPanel = (
    <aside className="panel-ornate flex h-full min-h-0 flex-col overflow-auto rounded-2xl p-4 lg:max-h-[calc(100dvh-96px)]">
      <Tabs.Root value={leftTab} onValueChange={(value) => setLeftTab(value as typeof leftTab)}>
        <Tabs.List className="mb-3 flex flex-wrap gap-1.5">
          {([
            ['map', 'Map', Map],
            ['places', 'Places', Map],
            ['folk', 'Folk', Users],
            ['quests', 'Quests', ScrollText],
          ] as const).map(([id, label, Icon]) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs tracking-wide text-muted uppercase data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]"
            >
              <Icon className="size-3.5" /> {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="map">
          <WorldMap
            map={map}
            currentLocationId={world?.current_location?.id}
            destinations={scenarioActive ? [] : world?.destinations || []}
            onTravel={(id) => void travel(id)}
          />
        </Tabs.Content>
        <Tabs.Content value="places">
          <div className="flex flex-col gap-2.5">
            <p className="text-sm text-muted">Now: {world?.current_location?.name || 'Unknown'}</p>
            {(world?.locations || []).map((loc) => (
              <div key={loc.id} className="rounded-xl border border-line/60 bg-white/3 p-2.5">
                <strong>{loc.name}</strong>
                <div className="text-sm text-muted">{loc.description}</div>
              </div>
            ))}
            {(world?.events || []).map((event) => (
              <div key={event.id} className="rounded-xl border border-ember/30 bg-ember/8 p-2.5">
                <strong>{event.name}</strong>
                <div className="text-sm text-muted">{event.description}</div>
              </div>
            ))}
          </div>
        </Tabs.Content>
        <Tabs.Content value="folk">
          <div className="flex flex-col gap-2.5">
            {knownFolk.map((npc) => (
              <div key={npc.id} className="rounded-xl border border-line/60 bg-white/3 p-2.5">
                <strong>{npc.display_name || npc.name}</strong>
                <div className="text-sm text-muted">{npc.description}</div>
              </div>
            ))}
            {!knownFolk.length && <p className="text-sm text-muted">No acquaintances yet.</p>}
          </div>
        </Tabs.Content>
        <Tabs.Content value="quests">
          <div className="flex flex-col gap-2.5">
            {(world?.quests || []).map((quest) => (
              <div key={quest.id} className="rounded-xl border border-line/60 bg-white/3 p-2.5">
                <strong>{quest.name}</strong>
                <div className="text-sm text-muted">{quest.description}</div>
                <div className="text-sm text-muted">Reward: {quest.exp_reward ?? 0} XP · {quest.currency_reward ?? 0} coin</div>
              </div>
            ))}
            {!world?.quests?.length && <p className="text-sm text-muted">No quests recorded.</p>}
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  )

  const chroniclePanel = (
    <section className="panel-ornate flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-4 lg:max-h-[calc(100dvh-96px)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SectionTitle className="mb-0 inline-flex items-center gap-2">
          <ScrollText className="size-3.5" /> Arbiter Log
        </SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          {world?.clock?.display && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-sm text-gold-bright">
              <Clock3 className="size-3.5" /> {world.clock.display}
            </span>
          )}
          <Hint label={tts.enabled ? 'Disable spoken narration' : 'Enable spoken narration'}>
            <button
              type="button"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm',
                tts.enabled ? 'border-gold bg-gold text-[#1a1208]' : 'border-line text-muted',
              )}
              disabled={!tts.available && ttsProvider !== 'none'}
              onClick={() => tts.setEnabled(!tts.enabled)}
            >
              {tts.enabled ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
              TTS
            </button>
          </Hint>
        </div>
      </div>
      {progress.length > 0 && (building || busy) && (
        <div className="mb-3 max-h-64 overflow-auto">
          {progress.map((line, index) => (
            <div key={index} className="mb-2 rounded-xl border border-line/60 bg-white/3 p-2.5 text-sm text-muted">{line}</div>
          ))}
        </div>
      )}
      <div className="flex min-h-[280px] flex-1 flex-col gap-2 overflow-auto pr-1" ref={logRef}>
        {transcript.length > visibleCount && (
          <Button variant="ghost" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>Show earlier lines</Button>
        )}
        <AnimatePresence initial={false}>
          {visibleEntries.map((entry) => (
            <motion.article
              key={entry.id}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className={cn(
                'rounded-xl border border-white/5 border-l-[3px] bg-white/3 p-3',
                KIND_BORDER[entry.kind] || 'border-l-line',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs tracking-[0.12em] text-gold uppercase">{entry.speaker || entry.kind}</div>
                {(entry.kind === 'narration' || entry.kind === 'dialogue') && (
                  <Hint label={tts.playingId === entry.id ? 'Stop line' : 'Play line'}>
                    <button
                      type="button"
                      className="text-muted hover:text-gold-bright"
                      onClick={() => tts.toggleEntry(seedId, entry)}
                      aria-label="Play line"
                    >
                      {tts.playingId === entry.id ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </button>
                  </Hint>
                )}
              </div>
              <MarkdownProse text={entry.text} className="mt-1" />
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {scenarioActive && world?.scenario ? (
        <div className="mt-3">
          <ScenarioPanel
            view={world.scenario}
            items={world.items || []}
            busy={busy}
            error={error}
            onAction={(payload) => void scenarioAction(payload)}
            onAbort={() => void abortScenario()}
          />
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                className="rounded-full border border-line bg-ink px-3 py-1 text-sm text-muted hover:border-gold/60 hover:text-ivory disabled:opacity-45"
                onClick={() => void submitAction(suggestion)}
                disabled={busy || !world?.main_character}
              >
                {suggestion}
              </button>
            ))}
          </div>
          <TextArea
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
          <Button
            variant="gold"
            icon={<Send className="size-4" />}
            onClick={() => void submitAction()}
            disabled={busy || !action.trim() || !world?.main_character}
          >
            {busy ? 'The Arbiter is weighing…' : 'Submit action'}
          </Button>
        </div>
      )}
    </section>
  )

  const heroPanel = (
    <aside className="panel-ornate h-full min-h-0 overflow-auto rounded-2xl p-4 lg:max-h-[calc(100dvh-96px)]">
      <SectionTitle>Character</SectionTitle>
      <CharacterSheet
        character={world?.main_character || null}
        stats={world?.stats || []}
        skills={world?.skills || []}
        statuses={world?.statuses || []}
        relationships={world?.relationships || []}
      />
      <SectionTitle className="mt-4 inline-flex items-center gap-2">
        <Backpack className="size-3.5" /> Inventory
      </SectionTitle>
      <div className="flex flex-col gap-2">
        {(world?.items || []).map((item) => (
          <div key={item.id} className="rounded-xl border border-line/60 bg-white/3 p-2.5">
            <strong>{item.name}</strong>
            <div className="text-sm text-muted">{item.description}</div>
          </div>
        ))}
        {!world?.items?.length && <p className="text-sm text-muted">Pack is empty.</p>}
      </div>
    </aside>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(220px,260px)_minmax(0,1fr)_minmax(260px,340px)]">
        <div className={cn('min-h-0', mobilePane !== 'world' && 'hidden lg:block')}>{worldPanel}</div>
        <div className={cn('min-h-0', mobilePane !== 'chronicle' && 'hidden lg:block')}>{chroniclePanel}</div>
        <div className={cn('min-h-0', mobilePane !== 'hero' && 'hidden lg:block')}>{heroPanel}</div>
      </div>

      <div className="shrink-0 lg:hidden">
        <nav className="grid grid-cols-3 border-t border-line bg-obsidian/90 backdrop-blur-md">
          {([
            ['world', 'World', Map],
            ['chronicle', 'Transcript', ScrollText],
            ['hero', 'Character', Users],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              className={cn(
                'flex flex-col items-center gap-1 py-2.5 text-xs tracking-wide uppercase',
                mobilePane === id ? 'text-gold-bright' : 'text-muted',
              )}
              onClick={() => setMobilePane(id)}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      <AnimatePresence>
        {dice && (
          <motion.div
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-black/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="min-w-[220px] rounded-2xl border border-gold bg-panel px-5 py-4 text-center shadow-2xl"
            >
              <Dices className="mx-auto mb-1 size-5 text-gold" />
              <div className="font-display text-4xl text-gold-bright">{String(dice.d20 ?? '?')}</div>
              <div className="mt-1 text-sm">{String(dice.ability || 'check')} vs DC {String(dice.dc ?? '?')}</div>
              <div className="text-sm text-muted">Total {String(dice.total ?? '?')}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
