import { useState } from 'react'
import { Handshake, MessageCircle, Minus, Plus, Shield, Swords } from 'lucide-react'
import type { ItemInfo, ScenarioView, TradeSide } from '../api/types'
import { Button } from './ui/Button'
import { Banner } from './ui/Banner'
import { TextArea, TextInput, TextSelect } from './ui/Field'
import { MarkdownProse } from './ui/MarkdownProse'
import { cn } from '../lib/cn'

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

const TAB = 'rounded-full border border-line px-3 py-1.5 text-sm capitalize text-muted'
const TAB_ACTIVE = 'border-gold bg-gold text-[#1a1208]'

export function ScenarioPanel({ view, items, busy, error, onAction, onAbort }: Props) {
  if (view.kind === 'battle') return <BattleView view={view} busy={busy} error={error} onAction={onAction} onAbort={onAbort} />
  if (view.kind === 'dialogue') return <DialogueView view={view} items={items} busy={busy} error={error} onAction={onAction} />
  if (view.kind === 'trade') return <TradeView view={view} busy={busy} error={error} onAction={onAction} />
  return (
    <div className="rounded-2xl border border-line bg-ink/80 p-4">
      <h4 className="font-display text-gold-bright">Unknown scenario: {view.kind}</h4>
      <Button variant="ghost" className="mt-3" onClick={onAbort}>Leave</Button>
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
    <div className="rounded-2xl border border-ember/40 bg-ink/85 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="inline-flex items-center gap-2 font-display tracking-wide text-gold-bright">
          <Swords className="size-4 text-ember" /> Combat with {opponent?.name || 'Opponent'}
        </h4>
        <Button variant="ghost" className="px-3 py-1.5" onClick={onAbort}>Leave</Button>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <p className="text-sm text-muted">Round {view.round || 1} · {playerTurn ? 'Your turn' : `${opponent?.name || 'Opponent'}'s turn`}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {player && (
          <div className="rounded-xl border border-line bg-white/3 p-3">
            <strong>{player.name}</strong>
            <div className="hp-bar mt-2"><span style={{ width: `${(player.hp / Math.max(1, player.max_hp)) * 100}%` }} /></div>
            <div className="mt-1 text-sm text-muted">{player.hp}/{player.max_hp}{player.guarding ? ' · Guarding' : ''}</div>
          </div>
        )}
        {opponent && (
          <div className="rounded-xl border border-line bg-white/3 p-3">
            <strong>{opponent.name}</strong>
            <div className="hp-bar mt-2"><span style={{ width: `${(opponent.hp / Math.max(1, opponent.max_hp)) * 100}%` }} /></div>
            <div className="mt-1 text-sm text-muted">{opponent.hp}/{opponent.max_hp}{opponent.guarding ? ' · Guarding' : ''}</div>
          </div>
        )}
      </div>
      {playerTurn && (
        <>
          <div className="my-3 flex flex-wrap gap-2">
            {(view.verbs || ['attack', 'defend', 'flee']).map((item) => (
              <button key={item} className={cn(TAB, verb === item && TAB_ACTIVE)} onClick={() => setVerb(item)}>{item}</button>
            ))}
          </div>
          {suggestion?.text && (
            <div className="mb-3 rounded-xl border border-line bg-white/4 p-3">
              <div className="text-xs tracking-wide text-gold uppercase">Coach</div>
              <MarkdownProse text={suggestion.text} />
              {suggestion.hint && <p className="mt-1 text-sm text-muted">{suggestion.hint}</p>}
              <Button variant="ghost" className="mt-2" onClick={() => setText(suggestion.text || '')}>Use this tactic</Button>
            </div>
          )}
          <TextArea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Declare your move…" />
          <Button variant="gold" className="mt-2" disabled={busy} icon={<Swords className="size-4" />} onClick={() => onAction({ verb, text })}>
            Commit
          </Button>
        </>
      )}
      <div className="mt-3 flex flex-col gap-1.5">
        {(view.log || []).slice(-8).map((line, index) => (
          <div key={index} className="text-sm text-muted">{line.actor}: {line.text}</div>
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
    <div className="rounded-2xl border border-moss/40 bg-ink/85 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="inline-flex items-center gap-2 font-display tracking-wide text-gold-bright">
          <MessageCircle className="size-4 text-moss-bright" /> Conversation
        </h4>
        <Button variant="ghost" className="px-3 py-1.5" onClick={() => onAction({ verb: 'leave' })}>Leave</Button>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="flex flex-wrap gap-2">
        {(view.npcs || []).map((npc) => (
          <button key={npc.id} className={cn(TAB, npcId === npc.id && TAB_ACTIVE)} onClick={() => setNpcId(npc.id)}>
            {npc.name}
          </button>
        ))}
      </div>
      <div className="my-3 flex flex-col gap-2">
        {(view.history || []).slice(-8).map((line, index) => (
          <div key={index} className="rounded-xl border border-line/60 bg-white/3 p-2.5">
            <span className="text-xs tracking-wide text-gold uppercase">{line.speaker}</span>
            <MarkdownProse text={line.text || ''} className="text-[0.98rem]" />
          </div>
        ))}
      </div>
      <div className="mb-2 flex flex-wrap gap-2">
        {(view.verbs || ['say', 'persuade', 'intimidate', 'flirt', 'gift']).filter((item) => item !== 'leave').map((item) => (
          <button key={item} className={cn(TAB, verb === item && TAB_ACTIVE)} onClick={() => setVerb(item)}>{item}</button>
        ))}
      </div>
      {verb === 'gift' && (
        <TextSelect className="mb-2" value={itemId} onChange={(e) => setItemId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Choose a gift</option>
          {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </TextSelect>
      )}
      <TextArea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Speak your line…" />
      <Button
        variant="gold"
        className="mt-2"
        disabled={busy}
        icon={<MessageCircle className="size-4" />}
        onClick={() => onAction({ verb, text, npc_id: npcId, item_id: itemId || undefined })}
      >
        Speak
      </Button>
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
    <div className="rounded-2xl border border-gold/40 bg-ink/85 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="inline-flex items-center gap-2 font-display tracking-wide text-gold-bright">
          <Handshake className="size-4 text-gold" /> Trading with {merchant?.name || 'Merchant'}
        </h4>
        <Button variant="ghost" className="px-3 py-1.5" onClick={() => onAction({ verb: 'leave' })}>Leave</Button>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <p className="text-sm text-muted">Offer {playerVal} ⇄ {merchantVal}</p>
      {view.last_haggle && (
        <Banner tone={view.last_haggle.accept ? 'ok' : 'error'}>
          {view.last_haggle.reply || (view.last_haggle.accept ? 'Accepted' : 'Refused')}
        </Banner>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {player && <TradeSideView side={player} role="player" busy={busy} onAction={onAction} />}
        {merchant && <TradeSideView side={merchant} role="merchant" busy={busy} onAction={onAction} />}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <TextInput value={pitch} onChange={(e) => setPitch(e.target.value)} placeholder="Make your case…" />
        <Button variant="ghost" disabled={busy} onClick={() => onAction({ verb: 'haggle', pitch })}>Haggle</Button>
        <Button variant="gold" disabled={busy} icon={<Shield className="size-4" />} onClick={() => onAction({ verb: 'propose' })}>Propose</Button>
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
    <div className="rounded-xl border border-line bg-white/3 p-3">
      <strong>{side.name}</strong>
      <div className="text-sm text-muted">Coin {side.currency}</div>
      <TextInput
        className="mt-2"
        type="number"
        min={0}
        max={side.currency}
        defaultValue={side.currency_offered}
        onBlur={(e) => onAction({ verb: 'set_currency', side: role, amount: Number(e.target.value) || 0 })}
      />
      {side.inventory.map((item) => (
        <div key={item.character_item_id} className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-line/60 px-2 py-1.5 text-sm">
          <span>{item.name} ×{item.quantity} · basket {item.in_basket}</span>
          <span className="flex gap-1">
            <Button variant="ghost" className="px-2 py-1" disabled={busy || item.in_basket <= 0} onClick={() => onAction({ verb: 'remove', side: role, character_item_id: item.character_item_id, quantity: 1 })} aria-label={`Remove ${item.name}`}>
              <Minus className="size-3.5" />
            </Button>
            <Button variant="ghost" className="px-2 py-1" disabled={busy || item.in_basket >= item.quantity} onClick={() => onAction({ verb: 'add', side: role, character_item_id: item.character_item_id, quantity: 1 })} aria-label={`Add ${item.name}`}>
              <Plus className="size-3.5" />
            </Button>
          </span>
        </div>
      ))}
    </div>
  )
}
