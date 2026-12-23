import { useState } from 'react'
import { Tabs } from 'radix-ui'
import { ArrowLeft, Dices, ImagePlus, Sparkles, Wand2 } from 'lucide-react'
import { api } from '../api/endpoints'
import { ApiError } from '../api/client'
import type { SeedData } from '../api/types'
import { Button } from './ui/Button'
import { Banner } from './ui/Banner'
import { Field, TextArea, TextInput, TextSelect } from './ui/Field'
import { PageFrame, Panel } from './ui/Panel'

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
    <PageFrame>
      <Panel className="p-5 sm:p-7">
        <h2 className="font-display text-3xl tracking-wide text-gold-bright">New Adventure</h2>
        <p className="mt-1 mb-4 text-sm text-muted">Choose a path, then let the world assemble itself.</p>

        <Tabs.Root value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
          <Tabs.List className="mb-5 flex flex-wrap gap-2">
            <Tabs.Trigger value="basic" className="rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              Basic
            </Tabs.Trigger>
            <Tabs.Trigger value="freeform" className="rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              Freeform
            </Tabs.Trigger>
            <Tabs.Trigger value="stereotype" className="rounded-full border border-line px-3 py-1.5 text-sm text-muted data-[state=active]:border-gold data-[state=active]:bg-gold data-[state=active]:text-[#1a1208]">
              Portrait
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="basic">
            <Field label="Character name" htmlFor="hero-name">
              <div className="flex gap-2">
                <TextInput id="hero-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
                <Button variant="ghost" icon={<Dices className="size-4" />} onClick={() => setName(NAMES[Math.floor(Math.random() * NAMES.length)])}>
                  Random
                </Button>
              </div>
            </Field>
            <Field label="Age" htmlFor="hero-age">
              <div className="flex gap-2">
                <TextInput id="hero-age" type="number" min={1} max={999} value={age} onChange={(e) => setAge(e.target.value)} />
                <Button variant="ghost" icon={<Dices className="size-4" />} onClick={() => setAge(String(16 + Math.floor(Math.random() * 40)))}>
                  Random
                </Button>
              </div>
            </Field>
            <Field label="Gender" htmlFor="hero-gender">
              <div className="flex gap-2">
                <TextSelect id="hero-gender" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">Optional</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </TextSelect>
                <Button variant="ghost" icon={<Dices className="size-4" />} onClick={() => setGender(GENDERS[Math.floor(Math.random() * GENDERS.length)])}>
                  Random
                </Button>
              </div>
            </Field>
          </Tabs.Content>

          <Tabs.Content value="freeform">
            <Field label="Story inspiration" htmlFor="inspiration">
              <TextArea id="inspiration" rows={8} value={inspiration} onChange={(e) => setInspiration(e.target.value)} placeholder="World, tone, themes, or a first scene…" />
            </Field>
          </Tabs.Content>

          <Tabs.Content value="stereotype">
            <p className="mb-3 text-sm text-muted">Upload a portrait and let the vision model draft a character build.</p>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line bg-ink/60 px-4 py-3 text-sm text-muted hover:border-gold/60">
              <ImagePlus className="size-4 text-gold" />
              Choose portrait
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => setImageData(String(reader.result || ''))
                  reader.readAsDataURL(file)
                }}
              />
            </label>
            {imageData && <img src={imageData} alt="Portrait preview" className="mt-3 max-w-[180px] rounded-xl border border-line" />}
            <div className="mt-3">
              <Button variant="ghost" icon={<Wand2 className="size-4" />} onClick={() => void analyze()} disabled={!imageData || busy}>
                Analyze portrait
              </Button>
            </div>
            {status && <p className="mt-2 text-sm text-muted">{status}</p>}
            {build && <pre className="mt-2 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-ink p-3 text-sm text-muted">{JSON.stringify(build, null, 2)}</pre>}
          </Tabs.Content>
        </Tabs.Root>

        {error && <Banner tone="error">{error}</Banner>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="gold" icon={<Sparkles className="size-4" />} onClick={() => void create()} disabled={busy}>
            Create adventure
          </Button>
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={onCancel}>
            Back
          </Button>
        </div>
      </Panel>
    </PageFrame>
  )
}
