import { motion } from 'motion/react'
import { BookMarked, Play, Plus, Settings } from 'lucide-react'
import { Banner } from './ui/Banner'
import { PageFrame, Panel } from './ui/Panel'
import { fadeUp } from '../lib/motion'
import { cn } from '../lib/cn'

interface Props {
  username: string
  llmReady: boolean
  canResume: boolean
  onNewGame: () => void
  onLoadGame: () => void
  onResume: () => void
  onSettings: () => void
}

export function MainMenu({ username, llmReady, canResume, onNewGame, onLoadGame, onResume, onSettings }: Props) {
  const tiles = [
    canResume && {
      key: 'resume',
      title: 'Resume Game',
      copy: 'Return to the last seed you opened.',
      icon: Play,
      onClick: onResume,
      disabled: !llmReady,
    },
    {
      key: 'new',
      title: 'New Game',
      copy: 'Name a hero and let the world assemble itself.',
      icon: Plus,
      onClick: onNewGame,
      disabled: !llmReady,
    },
    {
      key: 'load',
      title: 'Load Game',
      copy: 'Open a saved seed from your chronicle.',
      icon: BookMarked,
      onClick: onLoadGame,
      disabled: !llmReady,
    },
    {
      key: 'settings',
      title: 'Settings',
      copy: 'AI provider, models, keys, and text-to-speech.',
      icon: Settings,
      onClick: onSettings,
      disabled: false,
    },
  ].filter(Boolean) as Array<{
    key: string
    title: string
    copy: string
    icon: typeof Play
    onClick: () => void
    disabled: boolean
  }>

  return (
    <PageFrame>
      <Panel className="p-5 sm:p-7">
        <p className="text-sm text-muted">Welcome, {username}.</p>
        <h2 className="mt-1 font-display text-3xl tracking-wide text-gold-bright">Campaign Hall</h2>
        {!llmReady && (
          <Banner tone="error">
            Configure an AI provider in Settings before starting a game. Local Ollama and LM Studio can run with no API key.
          </Banner>
        )}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {tiles.map((tile, index) => (
            <motion.button
              key={tile.key}
              type="button"
              variants={fadeUp}
              initial="hidden"
              animate="show"
              transition={{ delay: index * 0.05 }}
              whileHover={tile.disabled ? undefined : { y: -3 }}
              className={cn(
                'rounded-2xl border border-line bg-linear-to-b from-[#24303a]/90 to-[#10171c]/95 p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-45',
                !tile.disabled && 'hover:border-gold/70 hover:shadow-[0_12px_30px_rgb(0_0_0_/_0.35)]',
              )}
              onClick={tile.onClick}
              disabled={tile.disabled}
            >
              <tile.icon className="mb-3 size-6 text-gold" />
              <strong className="block font-display tracking-wide text-gold-bright">{tile.title}</strong>
              <span className="mt-1 block text-sm text-muted">{tile.copy}</span>
            </motion.button>
          ))}
        </div>
      </Panel>
    </PageFrame>
  )
}
