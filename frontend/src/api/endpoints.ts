import { apiBlob, apiRequest, streamTurn, streamWorldBuilding } from './client'
import type {
  AuthCheck,
  AuthProviders,
  AuthResult,
  CreateSeedResponse,
  ElevenLabsKeyStatus,
  LlmKeyStatus,
  ProviderPreset,
  ScenarioActionResponse,
  ScenarioView,
  SeedData,
  SeedSummary,
  SettingsPayload,
  StereotypeResult,
  TravelResponse,
  TurnResponse,
  TurnStreamEvent,
  WorldBuildEvent,
  WorldMapPayload,
  WorldPayload,
} from './types'

export const api = {
  checkAuth: () => apiRequest<AuthCheck>('/auth/check'),
  authProviders: () => apiRequest<AuthProviders>('/auth/providers'),
  signup: (username: string, email: string, password: string) =>
    apiRequest<AuthResult>('/auth/signup', {
      method: 'POST',
      body: { username, email, password },
    }),
  login: (username: string, password: string, remember: boolean) =>
    apiRequest<AuthResult>('/auth/login', {
      method: 'POST',
      body: { username, password, remember },
    }),
  logout: () => apiRequest<AuthResult>('/auth/logout', { method: 'POST' }),

  getSettings: () => apiRequest<SettingsPayload>('/api/settings'),
  saveSettings: (payload: Partial<SettingsPayload>) =>
    apiRequest<{ status: string; message?: string; settings?: SettingsPayload }>(
      '/api/settings/save',
      { method: 'POST', body: payload },
    ),
  getPresets: () => apiRequest<{ presets: ProviderPreset[] }>('/api/llm/presets'),

  getLlmKeyStatus: () => apiRequest<LlmKeyStatus>('/api/llm-key'),
  setLlmKey: (api_key: string) =>
    apiRequest<LlmKeyStatus>('/api/llm-key', { method: 'POST', body: { api_key } }),
  clearLlmKey: () => apiRequest<LlmKeyStatus>('/api/llm-key', { method: 'DELETE' }),

  getElevenLabsKeyStatus: () => apiRequest<ElevenLabsKeyStatus>('/api/elevenlabs-key'),
  setElevenLabsKey: (api_key: string) =>
    apiRequest<ElevenLabsKeyStatus>('/api/elevenlabs-key', {
      method: 'POST',
      body: { api_key },
    }),
  clearElevenLabsKey: () =>
    apiRequest<ElevenLabsKeyStatus>('/api/elevenlabs-key', { method: 'DELETE' }),

  listSeeds: () => apiRequest<{ seeds: SeedSummary[] }>('/api/seeds'),
  createSeed: () => apiRequest<CreateSeedResponse>('/create_seed', { method: 'POST' }),
  initializeWorld: (seed_id: number, seed_data: SeedData | string) =>
    apiRequest<Record<string, unknown>>('/initialize_world_building', {
      method: 'POST',
      body: {
        seed_id,
        seed_data: typeof seed_data === 'string' ? seed_data : JSON.stringify(seed_data),
      },
    }),
  streamWorld: (
    seedId: number,
    seedData: SeedData,
    onEvent: (event: WorldBuildEvent) => void,
  ) => streamWorldBuilding(seedId, seedData, onEvent),

  getWorld: (seedId: number) => apiRequest<WorldPayload>(`/api/world/${seedId}`),
  getWorldMap: (seedId: number) => apiRequest<WorldMapPayload>(`/api/world/${seedId}/map`),
  getSuggestions: (seedId: number) =>
    apiRequest<{ suggestions: string[] }>(`/api/seed/${seedId}/suggestions`),
  submitTurn: (seedId: number, action: string, seed_data = '') =>
    apiRequest<TurnResponse>(`/api/seed/${seedId}/turn`, {
      method: 'POST',
      body: { action, seed_data },
    }),
  streamTurn: (
    seedId: number,
    action: string,
    onEvent?: (event: TurnStreamEvent) => void,
    seed_data = '',
  ) => streamTurn(seedId, action, onEvent, seed_data),
  travel: (seedId: number, destination_id: number) =>
    apiRequest<TravelResponse>(`/api/seed/${seedId}/travel`, {
      method: 'POST',
      body: { destination_id },
    }),

  getScenario: (seedId: number) =>
    apiRequest<{ scenario: ScenarioView | null }>(`/api/seed/${seedId}/scenario`),
  scenarioAction: (seedId: number, scenarioId: number, payload: Record<string, unknown>) =>
    apiRequest<ScenarioActionResponse>(
      `/api/seed/${seedId}/scenario/${scenarioId}/action`,
      { method: 'POST', body: payload },
    ),
  abortScenario: (seedId: number, scenarioId: number) =>
    apiRequest<ScenarioActionResponse>(
      `/api/seed/${seedId}/scenario/${scenarioId}/abort`,
      { method: 'POST' },
    ),

  ttsAudio: (seedId: number, entryId: number) => apiBlob(`/api/tts/${seedId}/${entryId}`),
  analyzeStereotype: (image_data: string) =>
    apiRequest<StereotypeResult>('/analyze_stereotype', {
      method: 'POST',
      body: { image_data },
    }),
}
