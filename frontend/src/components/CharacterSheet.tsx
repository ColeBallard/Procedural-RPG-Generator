import type { MainCharacter, NamedEntity, SkillInfo, StatInfo, StatusInfo } from '../api/types'

interface Props {
  character: MainCharacter | null
  stats: StatInfo[]
  skills: SkillInfo[]
  statuses: StatusInfo[]
  relationships: Array<NamedEntity & { familiarity?: number; acquaintance_level?: string }>
}

export function CharacterSheet({ character, stats, skills, statuses, relationships }: Props) {
  if (!character) {
    return <p className="muted">No character loaded.</p>
  }
  const hp = character.current_health ?? 0
  const maxHp = character.max_health || 1
  return (
    <div className="stack">
      <div>
        <strong>{character.name}</strong>
        <div className="muted">{character.race || 'Unknown race'} · Level {character.level ?? 1}</div>
      </div>
      <div>
        <div className="muted">Health {hp}/{character.max_health ?? '?'}</div>
        <div className="hp-bar"><span style={{ width: `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%` }} /></div>
      </div>
      <div className="muted">Coin {character.current_currency ?? 0} · XP {character.exp_points ?? 0}</div>
      <div className="stat-grid">
        {stats.map((stat) => (
          <div className="stat" key={stat.id}>
            <span className="muted">{stat.name}</span>
            <b>{stat.description}</b>
          </div>
        ))}
      </div>
      <div>
        <h3>Skills</h3>
        {skills.length ? skills.map((skill) => (
          <div key={skill.id}><strong>{skill.name}</strong><div className="muted">{skill.description}</div></div>
        )) : <p className="muted">No skills yet.</p>}
      </div>
      <div>
        <h3>Statuses</h3>
        {statuses.length ? statuses.map((status) => (
          <div key={status.id}><strong>{status.name}</strong><div className="muted">{status.description}</div></div>
        )) : <p className="muted">No statuses.</p>}
      </div>
      <div>
        <h3>Relationships</h3>
        {relationships.length ? relationships.map((rel) => (
          <div key={rel.id}><strong>{rel.name}</strong><div className="muted">{rel.description}</div></div>
        )) : <p className="muted">No relationships yet.</p>}
      </div>
    </div>
  )
}
