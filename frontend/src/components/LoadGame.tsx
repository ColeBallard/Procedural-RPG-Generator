import { useEffect, useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { SeedSummary } from '../api/types'

interface Props {
  onBack: () => void
  onLoad: (seedId: number) => void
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
    <div className="panel-page">
      <div className="sheet" style={{ padding: '1.4rem' }}>
        <h2>Load Game</h2>
        {error && <div className="error-banner">{error}</div>}
        {!seeds.length && !error && <p className="muted">No saved worlds yet.</p>}
        <div className="seed-list">
          {seeds.map((seed) => (
            <div className="seed-item" key={seed.seed_id}>
              <div>
                <strong>{seed.main_character_name || `Seed ${seed.seed_id}`}</strong>
                <div className="muted">Turn {seed.current_turn ?? 1} · {seed.updated_at || seed.created_at || 'Unknown date'}</div>
              </div>
              <button className="gold-btn" onClick={() => onLoad(seed.seed_id)}>Open</button>
            </div>
          ))}
        </div>
        <div style={{ marginTop: '1rem' }}>
          <button className="ghost-btn" onClick={onBack}>Back to menu</button>
        </div>
      </div>
    </div>
  )
}
