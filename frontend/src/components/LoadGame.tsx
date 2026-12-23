import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, FolderOpen, Scroll } from 'lucide-react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { SeedSummary } from '../api/types'
import { Button } from './ui/Button'
import { Banner } from './ui/Banner'
import { PageFrame, Panel } from './ui/Panel'
import { fadeUp } from '../lib/motion'

interface Props {
  onBack: () => void
  onLoad: (seedId: number) => void
}

function formatSaveDate(value: string | null) {
  if (!value) return 'Unknown date'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function LoadGame({ onBack, onLoad }: Props) {
  const [seeds, setSeeds] = useState<SeedSummary[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    void api.listSeeds()
      .then((result) => setSeeds(result.seeds || []))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load saves.'))
  }, [])

  return (
    <PageFrame>
      <Panel className="p-5 sm:p-7">
        <h2 className="font-display text-3xl tracking-wide text-gold-bright">Load Game</h2>
        <p className="mt-1 text-sm text-muted">Open a saved seed from your private chronicle.</p>
        {error && <Banner tone="error">{error}</Banner>}
        {!seeds.length && !error && <p className="mt-4 text-muted">No saved worlds yet.</p>}
        <div className="mt-4 flex flex-col gap-2.5">
          {seeds.map((seed, index) => (
            <motion.div
              key={seed.seed_id}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              transition={{ delay: index * 0.04 }}
              className="flex flex-col gap-3 rounded-2xl border border-line bg-ink/70 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <Scroll className="mt-0.5 size-5 text-gold" />
                <div>
                  <strong className="text-ivory">{seed.main_character_name || `Seed ${seed.seed_id}`}</strong>
                  <div className="text-sm text-muted">
                    Turn {seed.current_turn ?? 1} · {formatSaveDate(seed.updated_at || seed.created_at)}
                  </div>
                </div>
              </div>
              <Button variant="gold" icon={<FolderOpen className="size-4" />} onClick={() => onLoad(seed.seed_id)}>
                Open
              </Button>
            </motion.div>
          ))}
        </div>
        <div className="mt-5">
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
            Back to menu
          </Button>
        </div>
      </Panel>
    </PageFrame>
  )
}
