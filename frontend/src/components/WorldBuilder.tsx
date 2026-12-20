import { useState } from 'react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { SeedData } from '../api/types'

interface Props {
  onCancel: () => void
  onStarted: (seedId: number, seedData: SeedData) => void
}

const NAMES = ['Aerin', 'Bram', 'Caelia', 'Doran', 'Elowen', 'Faelan', 'Gwyn', 'Hale']
const GENDERS = ['male', 'female', 'other']

export function WorldBuilder({ onCancel, onStarted }: Props) {
  const [tab, setTab] = useState<'basic' | 'freeform' | 'stereotype'>('basic')
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [inspiration, setInspiration] = useState('')
  const [imageData, setImageData] = useState('')
  const [build, setBuild] = useState<SeedData | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function analyze() {
    if (!imageData) return
    setBusy(true)
    setError('')
    setStatus('Analyzing portrait…')
    try {
      const result = await api.analyzeStereotype(imageData)
      setBuild(result as SeedData)
      setStatus('Build generated. Create the adventure to use it.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Image analysis failed.')
    } finally {
      setBusy(false)
    }
  }

  async function create() {
    setBusy(true)
    setError('')
    try {
      const seed = await api.createSeed()
      if (!seed.seed_id) throw new Error('Seed was not created')
      const seedData: SeedData = build || {
        character_name: name,
        character_age: age,
        character_gender: gender,
        story_inspiration: inspiration,
      }
      onStarted(seed.seed_id, seedData)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create a new seed.')
      setBusy(false)
    }
  }

  return (
    <div className="panel-page">
      <div className="sheet" style={{ padding: '1.4rem' }}>
        <h2>New Adventure</h2>
        <div className="chip-row" style={{ marginBottom: '1rem' }}>
          <button className={`tab ${tab === 'basic' ? 'active' : ''}`} onClick={() => setTab('basic')}>Basic</button>
          <button className={`tab ${tab === 'freeform' ? 'active' : ''}`} onClick={() => setTab('freeform')}>Freeform</button>
          <button className={`tab ${tab === 'stereotype' ? 'active' : ''}`} onClick={() => setTab('stereotype')}>Portrait</button>
        </div>

        {tab === 'basic' && (
          <>
            <div className="field">
              <label htmlFor="hero-name">Character name</label>
              <div className="composer-row">
                <input id="hero-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
                <button className="ghost-btn" type="button" onClick={() => setName(NAMES[Math.floor(Math.random() * NAMES.length)])}>Random</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="hero-age">Age</label>
              <div className="composer-row">
                <input id="hero-age" type="number" min={1} max={999} value={age} onChange={(e) => setAge(e.target.value)} />
                <button className="ghost-btn" type="button" onClick={() => setAge(String(16 + Math.floor(Math.random() * 40)))}>Random</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="hero-gender">Gender</label>
              <div className="composer-row">
                <select id="hero-gender" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Optional</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
                <button className="ghost-btn" type="button" onClick={() => setGender(GENDERS[Math.floor(Math.random() * GENDERS.length)])}>Random</button>
              </div>
            </div>
          </>
        )}

        {tab === 'freeform' && (
          <div className="field">
            <label htmlFor="inspiration">Story inspiration</label>
            <textarea id="inspiration" rows={8} value={inspiration} onChange={(e) => setInspiration(e.target.value)} placeholder="World, tone, themes, or a first scene…" />
          </div>
        )}

        {tab === 'stereotype' && (
          <>
            <p className="muted">Upload a portrait and let the vision model draft a character build.</p>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => setImageData(String(reader.result || ''))
                reader.readAsDataURL(file)
              }}
            />
            {imageData && <img src={imageData} alt="Portrait preview" style={{ maxWidth: '180px', marginTop: '0.8rem', borderRadius: 12 }} />}
            <div style={{ marginTop: '0.8rem' }}>
              <button className="ghost-btn" onClick={() => void analyze()} disabled={!imageData || busy}>Analyze portrait</button>
            </div>
            {status && <p className="muted">{status}</p>}
            {build && <pre className="muted" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(build, null, 2)}</pre>}
          </>
        )}

        {error && <div className="error-banner">{error}</div>}
        <div className="chip-row" style={{ marginTop: '1rem' }}>
          <button className="gold-btn" onClick={() => void create()} disabled={busy}>Create adventure</button>
          <button className="ghost-btn" onClick={onCancel}>Back</button>
        </div>
      </div>
    </div>
  )
}
