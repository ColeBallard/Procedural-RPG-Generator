import { useState } from 'react'
import type { ItemInfo, ScenarioView, TradeSide } from '../api/types'

interface Props {
  view: ScenarioView
  items: ItemInfo[]
  busy: boolean
  error: string
  onAction: (payload: Record<string, unknown>) => void
  onAbort: () => void
}

function isTradeSide(value: unknown): value is TradeSide {
  return !!value && typeof value === 'object' && 'inventory' in value && 'currency' in value
}

export function ScenarioPanel({ view, items, busy, error, onAction, onAbort }: Props) {
  if (view.kind === 'battle') return <BattleView view={view} busy={busy} error={error} onAction={onAction} onAbort={onAbort} />
  if (view.kind === 'dialogue') return <DialogueView view={view} items={items} busy={busy} error={error} onAction={onAction} />
  if (view.kind === 'trade') return <TradeView view={view} busy={busy} error={error} onAction={onAction} />
  return (
    <div className="scenario">
      <h4>Unknown scenario: {view.kind}</h4>
      <button className="ghost-btn" onClick={onAbort}>Leave</button>
    </div>
  )
}

function BattleView({ view, busy, error, onAction, onAbort }: Omit<Props, 'items'>) {
  const [verb, setVerb] = useState('attack')
  const [text, setText] = useState('')
  const playerTurn = view.active_id === (view.player && 'id' in view.player ? view.player.id : undefined)
  const suggestion = view.suggestions?.[verb]
  const player = view.player && 'hp' in view.player ? view.player : null
  const opponent = view.opponent

  return (
    <div className="scenario">
      <div className="map-toolbar">
        <h4>Combat with {opponent?.name || 'Opponent'}</h4>
        <button className="ghost-btn" onClick={onAbort}>Leave</button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <p className="muted">Round {view.round || 1} · {playerTurn ? 'Your turn' : `${opponent?.name || 'Opponent'}'s turn`}</p>
      <div className="combatants">
        {player && (
          <div>
            <strong>{player.name}</strong>
            <div className="hp-bar"><span style={{ width: `${(player.hp / Math.max(1, player.max_hp)) * 100}%` }} /></div>
            <div className="muted">{player.hp}/{player.max_hp}{player.guarding ? ' · Guarding' : ''}</div>
          </div>
        )}
        {opponent && (
          <div>
            <strong>{opponent.name}</strong>
            <div className="hp-bar"><span style={{ width: `${(opponent.hp / Math.max(1, opponent.max_hp)) * 100}%` }} /></div>
            <div className="muted">{opponent.hp}/{opponent.max_hp}{opponent.guarding ? ' · Guarding' : ''}</div>
          </div>
        )}
      </div>
      {playerTurn && (
        <>
          <div className="chip-row" style={{ margin: '0.7rem 0' }}>
            {(view.verbs || ['attack', 'defend', 'flee']).map((item) => (
              <button key={item} className={`tab ${verb === item ? 'active' : ''}`} onClick={() => setVerb(item)}>{item}</button>
            ))}
          </div>
          {suggestion?.text && (
            <div className="entry">
              <div className="speaker">Coach</div>
              <p>{suggestion.text}</p>
              {suggestion.hint && <p className="muted">{suggestion.hint}</p>}
              <button className="ghost-btn" onClick={() => setText(suggestion.text || '')}>Use this tactic</button>
            </div>
          )}
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Declare your move…" />
          <button className="gold-btn" disabled={busy} onClick={() => onAction({ verb, text })}>Commit</button>
        </>
      )}
      <div className="stack" style={{ marginTop: '0.7rem' }}>
        {(view.log || []).slice(-8).map((line, index) => (
          <div key={index} className="muted">{line.actor}: {line.text}</div>
        ))}
      </div>
    </div>
  )
}

function DialogueView({ view, items, busy, error, onAction }: Omit<Props, 'onAbort'>) {
  const [verb, setVerb] = useState('say')
  const [text, setText] = useState('')
  const [npcId, setNpcId] = useState<number | null>(view.current_npc_id ?? view.npcs?.[0]?.id ?? null)
  const [itemId, setItemId] = useState<number | ''>('')

  return (
    <div className="scenario">
      <div className="map-toolbar">
        <h4>Conversation</h4>
        <button className="ghost-btn" onClick={() => onAction({ verb: 'leave' })}>Leave</button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <div className="chip-row">
        {(view.npcs || []).map((npc) => (
          <button key={npc.id} className={`tab ${npcId === npc.id ? 'active' : ''}`} onClick={() => setNpcId(npc.id)}>
            {npc.name}
          </button>
        ))}
      </div>
      <div className="stack" style={{ margin: '0.6rem 0' }}>
        {(view.history || []).slice(-8).map((line, index) => (
          <div key={index}><span className="speaker">{line.speaker}</span><div>{line.text}</div></div>
        ))}
      </div>
      <div className="chip-row">
        {(view.verbs || ['say', 'persuade', 'intimidate', 'flirt', 'gift']).filter((item) => item !== 'leave').map((item) => (
          <button key={item} className={`tab ${verb === item ? 'active' : ''}`} onClick={() => setVerb(item)}>{item}</button>
        ))}
      </div>
      {verb === 'gift' && (
        <select value={itemId} onChange={(e) => setItemId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Choose a gift</option>
          {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      )}
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Speak your line…" />
      <button
        className="gold-btn"
        disabled={busy}
        onClick={() => onAction({ verb, text, npc_id: npcId, item_id: itemId || undefined })}
      >
        Speak
      </button>
    </div>
  )
}

function TradeView({ view, busy, error, onAction }: Omit<Props, 'items' | 'onAbort'>) {
  const [pitch, setPitch] = useState('')
  const player = isTradeSide(view.player) ? view.player : null
  const merchant = view.merchant
  const playerVal = view.basket_value?.player ?? 0
  const merchantVal = view.basket_value?.merchant ?? 0

  return (
    <div className="scenario">
      <div className="map-toolbar">
        <h4>Trading with {merchant?.name || 'Merchant'}</h4>
        <button className="ghost-btn" onClick={() => onAction({ verb: 'leave' })}>Leave</button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <p className="muted">Offer {playerVal} ⇄ {merchantVal}</p>
      {view.last_haggle && (
        <p className={view.last_haggle.accept ? 'ok-banner' : 'error-banner'}>
          {view.last_haggle.reply || (view.last_haggle.accept ? 'Accepted' : 'Refused')}
        </p>
      )}
      <div className="trade-sides">
        {player && <TradeSideView side={player} role="player" busy={busy} onAction={onAction} />}
        {merchant && <TradeSideView side={merchant} role="merchant" busy={busy} onAction={onAction} />}
      </div>
      <div className="composer-row" style={{ marginTop: '0.7rem' }}>
        <input value={pitch} onChange={(e) => setPitch(e.target.value)} placeholder="Make your case…" />
        <button className="ghost-btn" disabled={busy} onClick={() => onAction({ verb: 'haggle', pitch })}>Haggle</button>
        <button className="gold-btn" disabled={busy} onClick={() => onAction({ verb: 'propose' })}>Propose</button>
      </div>
    </div>
  )
}

function TradeSideView({
  side, role, busy, onAction,
}: {
  side: TradeSide
  role: 'player' | 'merchant'
  busy: boolean
  onAction: (payload: Record<string, unknown>) => void
}) {
  return (
    <div>
      <strong>{side.name}</strong>
      <div className="muted">Coin {side.currency}</div>
      <input
        type="number"
        min={0}
        max={side.currency}
        defaultValue={side.currency_offered}
        onBlur={(e) => onAction({ verb: 'set_currency', side: role, amount: Number(e.target.value) || 0 })}
      />
      {side.inventory.map((item) => (
        <div key={item.character_item_id} className="seed-item">
          <span>{item.name} ×{item.quantity} · basket {item.in_basket}</span>
          <span>
            <button className="ghost-btn" disabled={busy || item.in_basket <= 0} onClick={() => onAction({ verb: 'remove', side: role, character_item_id: item.character_item_id, quantity: 1 })}>−</button>
            <button className="ghost-btn" disabled={busy || item.in_basket >= item.quantity} onClick={() => onAction({ verb: 'add', side: role, character_item_id: item.character_item_id, quantity: 1 })}>+</button>
          </span>
        </div>
      ))}
    </div>
  )
}
