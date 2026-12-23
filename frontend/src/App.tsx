import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { DropdownMenu } from 'radix-ui'
import { BookOpen, LogOut, Menu, Settings, Swords } from 'lucide-react'
import { api } from './api/endpoints'
import type { SeedData, SettingsPayload } from './api/types'
import { AuthScreen } from './components/AuthScreen'
import { GameHud } from './components/GameHud'
import { LoadGame } from './components/LoadGame'
import { MainMenu } from './components/MainMenu'
import { SettingsPanel } from './components/SettingsPanel'
import { WorldBuilder } from './components/WorldBuilder'
import { Button } from './components/ui/Button'
import { Hint } from './components/ui/Tooltip'
import { useAuth } from './hooks/useAuth'
import { fadeIn } from './lib/motion'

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
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <p className="font-display tracking-[0.18em] text-gold-bright uppercase">Opening the chronicle…</p>
      </div>
    )
  }

  return (
    <div className={`flex flex-col ${auth.username && view === 'game' ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
      <header className="sticky top-0 z-20 shrink-0 border-b border-line bg-obsidian/75 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/favicon.svg" alt="" className="size-9 shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm tracking-[0.16em] text-gold-bright uppercase sm:text-base">
                <span className="sm:hidden">RPG Chronicle</span>
                <span className="hidden sm:inline">Procedural RPG Generator</span>
              </h1>
              <p className="hidden text-xs text-muted sm:block">A tabletop chronicle, generated as you play</p>
            </div>
          </div>
          {auth.username && (
            <div className="flex items-center gap-2">
              <span className="hidden max-w-40 truncate text-sm text-muted md:inline">{auth.username}</span>
              {view === 'game' && (
                <div className="hidden sm:block">
                  <Hint label="Return to the main menu">
                    <Button variant="ghost" icon={<BookOpen className="size-4" />} onClick={() => setView('menu')}>
                      Main Menu
                    </Button>
                  </Hint>
                </div>
              )}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button variant="ghost" aria-label="Account menu" icon={<Menu className="size-4" />}>
                    <span className="hidden sm:inline">Account</span>
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 min-w-48 rounded-xl border border-line bg-panel p-1.5 shadow-xl"
                  >
                    <DropdownMenu.Label className="px-2.5 py-1.5 text-xs tracking-wide text-muted uppercase">
                      {auth.username}
                    </DropdownMenu.Label>
                    {view === 'game' && (
                      <DropdownMenu.Item
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-highlighted:bg-white/8"
                        onSelect={() => setView('menu')}
                      >
                        <BookOpen className="size-4 text-gold" /> Main Menu
                      </DropdownMenu.Item>
                    )}
                    <DropdownMenu.Item
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-highlighted:bg-white/8"
                      onSelect={() => setView('settings')}
                    >
                      <Settings className="size-4 text-gold" /> Settings
                    </DropdownMenu.Item>
                    {view !== 'game' && seedId && (
                      <DropdownMenu.Item
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-highlighted:bg-white/8"
                        onSelect={() => openGame(seedId, null, false)}
                      >
                        <Swords className="size-4 text-gold" /> Resume game
                      </DropdownMenu.Item>
                    )}
                    <DropdownMenu.Separator className="my-1 h-px bg-line" />
                    <DropdownMenu.Item
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-[#f0c2c2] outline-none data-highlighted:bg-danger/15"
                      onSelect={() => {
                        void auth.logout()
                        setView('menu')
                      }}
                    >
                      <LogOut className="size-4" /> Logout
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          )}
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.div
          key={!auth.username ? 'auth' : view}
          className="flex min-h-0 flex-1 flex-col"
          variants={fadeIn}
          initial="hidden"
          animate="show"
          exit="hidden"
          transition={{ duration: 0.22 }}
        >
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
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
