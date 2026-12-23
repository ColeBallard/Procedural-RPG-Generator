import { Coins, Heart, Sparkles, Swords, UserRound } from 'lucide-react'
import type { MainCharacter, NamedEntity, SkillInfo, StatInfo, StatusInfo } from '../api/types'
import { SectionTitle } from './ui/Panel'

interface Props {
  character: MainCharacter | null
  stats: StatInfo[]
  skills: SkillInfo[]
  statuses: StatusInfo[]
  relationships: Array<NamedEntity & { familiarity?: number; acquaintance_level?: string }>
}

export function CharacterSheet({ character, stats, skills, statuses, relationships }: Props) {
  if (!character) {
    return <p className="text-sm text-muted">No character loaded.</p>
  }
  const hp = character.current_health ?? 0
  const maxHp = character.max_health || 1
  const activeStatuses = statuses.filter((status) => status.active !== false)
  const abilityStats = stats.filter((stat) =>
    ['strength', 'speed', 'agility', 'intelligence', 'wisdom', 'charisma'].includes(stat.id),
  )
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-line bg-ink/70 p-3">
        <div className="flex items-start gap-2">
          <UserRound className="mt-0.5 size-5 text-gold" />
          <div>
            <strong className="font-display tracking-wide text-gold-bright">{character.name}</strong>
            <div className="text-sm text-muted">{character.race || 'Unknown race'} · Level {character.level ?? 1}</div>
          </div>
        </div>
        <div className="mt-3">
          <div className="mb-1 flex items-center gap-1.5 text-sm text-muted">
            <Heart className="size-3.5 text-danger" /> Health {hp}/{character.max_health ?? '?'}
          </div>
          <div className="hp-bar"><span style={{ width: `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%` }} /></div>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted">
          <span className="inline-flex items-center gap-1"><Coins className="size-3.5 text-gold" /> {character.current_currency ?? 0}</span>
          <span className="inline-flex items-center gap-1"><Sparkles className="size-3.5 text-gold" /> {character.exp_points ?? 0} XP</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {abilityStats.map((stat) => (
          <div className="min-w-0 rounded-xl border border-line/70 bg-ink/80 p-2 text-center" key={stat.id}>
            <span className="block truncate text-xs tracking-wide text-muted uppercase">{stat.name}</span>
            <b className="block break-words text-gold-bright">{stat.description}</b>
          </div>
        ))}
      </div>
      <div>
        <SectionTitle className="inline-flex items-center gap-2"><Swords className="size-3.5" /> Skills</SectionTitle>
        {skills.length ? skills.map((skill) => (
          <div key={skill.id} className="mb-2 rounded-xl border border-line/60 bg-white/3 p-2.5">
            <strong>{skill.name}</strong>
            <div className="text-sm text-muted">{skill.description}</div>
          </div>
        )) : <p className="text-sm text-muted">No skills yet.</p>}
      </div>
      <div>
        <SectionTitle>Statuses</SectionTitle>
        {activeStatuses.length ? activeStatuses.map((status) => (
          <div key={status.id} className="mb-2 rounded-xl border border-line/60 bg-white/3 p-2.5">
            <strong>{status.name}</strong>
            <div className="text-sm text-muted">{status.description}</div>
          </div>
        )) : <p className="text-sm text-muted">No active statuses.</p>}
      </div>
      <div>
        <SectionTitle>Relationships</SectionTitle>
        {relationships.length ? relationships.map((rel) => (
          <div key={rel.id} className="mb-2 rounded-xl border border-line/60 bg-white/3 p-2.5">
            <strong>{rel.name}</strong>
            <div className="text-sm text-muted">{rel.description}</div>
          </div>
        )) : <p className="text-sm text-muted">No relationships yet.</p>}
      </div>
    </div>
  )
}
