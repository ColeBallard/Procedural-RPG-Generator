import { useCallback, useEffect, useState } from 'react'
import { api } from './api/endpoints'
import type { SeedData, SettingsPayload } from './api/types'
import { AuthScreen } from './components/AuthScreen'
import { GameHud } from './components/GameHud'
import { LoadGame } from './components/LoadGame'
import { MainMenu } from './components/MainMenu'
import { SettingsPanel } from './components/SettingsPanel'
import { WorldBuilder } from './components/WorldBuilder'
import { useAuth } from './hooks/useAuth'

type View = 'menu' | 'new' | 'load' | 'settings' | 'game'

const SEED_KEY = 'current-seed-id'

export default function App() {
  const auth = useAuth()
  const [view, setView] = useState<View>('menu')
  const [settings, setSettings] = useState<SettingsPayload | null>(null)
  const [llmReady, setLlmReady] = useState(false)
  const [elevenReady, setElevenReady] = useState(false)
  const [seedId, setSeedId] = useState<number | null>(() => {
    const raw = localStorage.getItem(SEED_KEY)
    return raw ? Number(raw) : null
  })
  const [seedData, setSeedData] = useState<SeedData | null>(null)
  const [building, setBuilding] = useState(false)

  const refreshSessionMeta = useCallback(async () => {
    if (!auth.username) return
    try {
      const [loaded, keyStatus, eleven] = await Promise.all([
        api.getSettings(),
        api.getLlmKeyStatus(),
        api.getElevenLabsKeyStatus(),
      ])
      setSettings(loaded)
      setLlmReady(!!(keyStatus.present || keyStatus.ready || loaded.llm_ready))
      setElevenReady(!!eleven.present)
    } catch {
      setLlmReady(false)
    }
  }, [auth.username])

  useEffect(() => {
    void refreshSessionMeta()
  }, [refreshSessionMeta])

  function openGame(id: number, nextSeedData: SeedData | null, isBuilding: boolean) {
    localStorage.setItem(SEED_KEY, String(id))
    setSeedId(id)
    setSeedData(nextSeedData)
    setBuilding(isBuilding)
    setView('game')
  }

  if (!auth.ready) {
    return <div className="auth-card"><p className="muted">Checking the gate…</p></div>
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <h1>Procedural RPG Generator</h1>
        </div>
        {auth.username && (
          <div className="topbar-actions">
            <span className="muted">{auth.username}</span>
            {view === 'game' && <button className="ghost-btn" onClick={() => setView('menu')}>Main Menu</button>}
            <button className="ghost-btn" onClick={() => { void auth.logout(); setView('menu') }}>Logout</button>
          </div>
        )}
      </header>

      {!auth.username ? (
        <AuthScreen
          error={auth.error}
          googleEnabled={auth.googleEnabled}
          onLogin={auth.login}
          onSignup={auth.signup}
        />
      ) : view === 'menu' ? (
        <MainMenu
          username={auth.username}
          llmReady={llmReady}
          canResume={!!seedId}
          onNewGame={() => setView('new')}
          onLoadGame={() => setView('load')}
          onResume={() => seedId && openGame(seedId, null, false)}
          onSettings={() => setView('settings')}
        />
      ) : view === 'settings' ? (
        <SettingsPanel onBack={() => setView('menu')} onChanged={() => void refreshSessionMeta()} />
      ) : view === 'new' ? (
        <WorldBuilder onCancel={() => setView('menu')} onStarted={(id, data) => openGame(id, data, true)} />
      ) : view === 'load' ? (
        <LoadGame onBack={() => setView('menu')} onLoad={(id) => openGame(id, null, false)} />
      ) : seedId ? (
        <GameHud
          seedId={seedId}
          seedData={seedData}
          building={building}
          ttsProvider={settings?.tts_provider || 'none'}
          elevenLabsReady={elevenReady}
          onWorldReady={() => setBuilding(false)}
        />
      ) : null}
    </div>
  )
}
