export type ProviderId = 'openrouter' | 'ollama' | 'lmstudio' | 'openai' | 'xai' | 'custom'
export type TtsProvider = 'none' | 'browser' | 'elevenlabs'

export interface AuthCheck {
  authenticated: boolean
  username?: string
}

export interface AuthResult {
  success: boolean
  message?: string
  username?: string
}

export interface AuthProviders {
  google: boolean
}

export interface ProviderPreset {
  id: ProviderId | string
  label: string
  base_url: string
  requires_api_key: boolean
  default_fast_model: string
  default_reasoning_model: string
  default_vision_model: string
}

export interface SettingsPayload {
  provider: string
  base_url: string
  model: string
  fast_model: string
  reasoning_model: string
  vision_model: string
  tts_provider: TtsProvider | string
  requires_api_key: boolean
  min_grok?: string
  max_grok?: string
  emotional_attributes?: Record<string, unknown>
  presets?: ProviderPreset[]
  llm_ready?: boolean
  tts_available?: boolean
}

export interface LlmKeyStatus {
  present: boolean
  key_bound?: boolean
  ready?: boolean
  provider?: string
  requires_api_key?: boolean
  base_url?: string
  success?: boolean
  message?: string
}

export interface ElevenLabsKeyStatus {
  present: boolean
  success?: boolean
  message?: string
}

export interface SeedSummary {
  seed_id: number
  created_at: string | null
  updated_at: string | null
  current_turn: number | null
  main_character_name: string | null
}

export interface CreateSeedResponse {
  message: string
  status: string
  seed_id: number | null
}

export interface SeedData {
  character_name?: string
  character_age?: string | number
  character_gender?: string
  story_inspiration?: string
  [key: string]: unknown
}

export interface ClockPayload {
  iso: string | null
  display: string
  time_of_day: string
  minute_of_day: number | null
  day_of_year: number | null
}

export interface NamedEntity {
  id: number
  name: string
  description?: string
}

export interface LocationInfo extends NamedEntity {
  type?: string | null
  climate?: string | null
  terrain?: string | null
  parent_id?: number | null
}

export interface EventInfo extends NamedEntity {
  type?: string | null
  location_id?: number | null
  start_turn?: number | null
  end_turn?: number | null
}

export interface RelationshipInfo {
  relationship_type?: string | null
  attraction?: number | null
  respect?: number | null
  trust?: number | null
  familiarity?: number | null
  anger?: number | null
  fear?: number | null
  description?: string
}

export interface NpcInfo {
  id: number
  name: string
  display_name?: string
  display_icon?: string
  description?: string
  race?: string | null
  level?: number | null
  alive?: boolean
  familiarity?: number
  acquaintance_level?: string
  relationship?: RelationshipInfo | null
}

export interface MainCharacter {
  id: number
  name: string
  race?: string | null
  level?: number | null
  exp_points?: number | null
  current_health?: number | null
  max_health?: number | null
  current_currency?: number | null
}

export interface StatInfo {
  id: string
  name: string
  description: string
}

export interface ItemInfo extends NamedEntity {}
export interface SkillInfo extends NamedEntity {}
export interface StatusInfo extends NamedEntity {
  active?: boolean
}

export interface QuestInfo extends NamedEntity {
  currency_reward?: number | null
  exp_reward?: number | null
}

export interface TranscriptEntry {
  id: number
  turn?: number | null
  kind: string
  speaker?: string | null
  text: string
  meta?: Record<string, unknown> | null
  created_at?: string | null
}

export interface Destination {
  id: number
  name: string
  type?: string | null
  terrain?: string | null
  minutes: number
}

export interface CurrentLocation {
  id: number
  name: string
  type?: string | null
  terrain?: string | null
  parent_id?: number | null
}

export interface CombatantView {
  id: number
  name: string
  race?: string | null
  level?: number | null
  hp: number
  max_hp: number
  guarding?: boolean
  inventory?: Array<{ id?: number; name: string; quantity?: number }>
}

export interface BattleSuggestion {
  text?: string
  hint?: string
}

export interface ScenarioView {
  id: number
  kind: 'battle' | 'dialogue' | 'trade' | string
  status: string
  summary?: string
  verbs?: string[]
  round?: number
  active_id?: number | null
  log?: Array<{ actor?: string; verb?: string; text?: string }>
  player?: CombatantView | TradeSide | { id: number; name: string; race?: string | null; level?: number | null } | null
  opponent?: CombatantView | null
  suggestions?: Record<string, BattleSuggestion>
  npcs?: DialogueNpc[]
  current_npc_id?: number | null
  history?: Array<{ speaker?: string; text?: string; verb?: string }>
  merchant?: TradeSide | null
  basket_value?: { player?: number; merchant?: number }
  last_haggle?: { accept?: boolean; price_adjustment?: number; reply?: string } | null
}

export interface DialogueNpc {
  id: number
  name: string
  race?: string | null
  level?: number | null
  current?: boolean
  relationship?: RelationshipInfo | null
}

export interface TradeItem {
  character_item_id: number
  item_id: number
  name: string
  quantity: number
  value: number
  in_basket: number
}

export interface TradeSide {
  id: number
  name: string
  race?: string | null
  level?: number | null
  currency: number
  currency_offered: number
  inventory: TradeItem[]
}

export interface WorldPayload {
  seed_id: number
  current_turn: number | null
  clock: ClockPayload
  main_character: MainCharacter | null
  locations: LocationInfo[]
  events: EventInfo[]
  characters: NpcInfo[]
  items: ItemInfo[]
  skills: SkillInfo[]
  statuses: StatusInfo[]
  relationships: Array<NamedEntity & { familiarity?: number; acquaintance_level?: string }>
  stats: StatInfo[]
  quests: QuestInfo[]
  transcript: TranscriptEntry[]
  scenario: ScenarioView | null
  current_location: CurrentLocation | null
  destinations: Destination[]
}

export interface MapLocation extends LocationInfo {
  longitude?: number | null
  latitude?: number | null
}

export interface MapConnection {
  id: number
  from_location_id: number
  to_location_id: number
  name?: string
  type?: string
}

export interface MapFeature {
  id: number
  name: string
  type: string
  description?: string
  points: number[][]
  closed?: boolean
}

export interface WorldMapPayload {
  seed_id: number
  locations: MapLocation[]
  connections: MapConnection[]
  features: MapFeature[]
}

export interface TurnResponse {
  success: boolean
  message?: string
  narration?: string
  narration_id?: number | null
  entries?: TranscriptEntry[]
  new_characters?: Array<{ id: number; name: string; race?: string | null }>
  suggestions?: string[]
  turn?: number
  clock?: ClockPayload
  scenario?: ScenarioView | null
}

export interface TravelResponse {
  success: boolean
  message?: string
  minutes?: number
  clock?: ClockPayload
  current_location?: CurrentLocation
  destinations?: Destination[]
  entries?: TranscriptEntry[]
}

export interface ScenarioActionResponse {
  success: boolean
  message?: string
  error?: string
  view?: ScenarioView
  entries?: TranscriptEntry[]
  resolved?: boolean
  summary?: string
}

export interface WorldBuildEvent {
  type: 'progress' | 'complete' | 'error'
  message?: string
  results?: Record<string, unknown>
}

export interface TurnStreamEvent extends Partial<TurnResponse> {
  type: 'progress' | 'keepalive' | 'complete' | 'error'
  message?: string
  status?: number
  payload?: TurnResponse
}

export interface StereotypeResult {
  success?: boolean
  message?: string
  [key: string]: unknown
}
