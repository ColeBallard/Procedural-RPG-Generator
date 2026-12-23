import type { TurnResponse, TurnStreamEvent, WorldBuildEvent } from './types'

const CSRF_COOKIE = 'csrf_token'
const CSRF_HEADER = 'X-CSRF-Token'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export class ApiError extends Error {
  status: number
  payload: unknown

  constructor(message: string, status: number, payload: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

export function readCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function errorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback
  const data = payload as Record<string, unknown>
  const candidate = data.message ?? data.error ?? data.detail
  if (typeof candidate === 'string' && candidate.trim()) return candidate
  if (Array.isArray(candidate) && candidate.length) {
    const first = candidate[0]
    if (typeof first === 'string') return first
    if (first && typeof first === 'object' && 'msg' in first) {
      return String((first as { msg: unknown }).msg)
    }
  }
  return fallback
}

async function parseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      return await response.json()
    } catch {
      return null
    }
  }
  const text = await response.text()
  return text || null
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string
    body?: unknown
    headers?: Record<string, string>
  } = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const headers: Record<string, string> = { ...(options.headers || {}) }
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  if (!SAFE_METHODS.has(method)) {
    headers[CSRF_HEADER] = readCsrfToken()
  }

  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })

  const payload = await parseBody(response)
  if (!response.ok) {
    throw new ApiError(
      errorMessage(payload, `Request failed (${response.status})`),
      response.status,
      payload,
    )
  }
  return payload as T
}

export async function apiBlob(path: string): Promise<Blob> {
  const response = await fetch(path, {
    method: 'GET',
    credentials: 'include',
    headers: { [CSRF_HEADER]: readCsrfToken() },
  })
  if (!response.ok) {
    const payload = await parseBody(response)
    throw new ApiError(
      errorMessage(payload, `Request failed (${response.status})`),
      response.status,
      payload,
    )
  }
  return response.blob()
}

async function readSseStream<T>(
  response: Response,
  onEvent: (event: T) => void,
  emptyMessage: string,
): Promise<void> {
  if (!response.body) {
    throw new ApiError(emptyMessage, 500, null)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const chunks = buffer.split('\n\n')
    buffer = chunks.pop() || ''
    for (const chunk of chunks) {
      const dataLine = chunk
        .split('\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => line.slice(6))
        .join('')
      if (!dataLine) continue
      try {
        onEvent(JSON.parse(dataLine) as T)
      } catch {
        // Ignore malformed SSE frames; the stream continues.
      }
    }
  }
}

export async function streamWorldBuilding(
  seedId: number,
  seedData: unknown,
  onEvent: (event: WorldBuildEvent) => void,
): Promise<void> {
  const response = await fetch('/initialize_world_building_stream', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [CSRF_HEADER]: readCsrfToken(),
    },
    body: JSON.stringify({
      seed_id: seedId,
      seed_data: typeof seedData === 'string' ? seedData : JSON.stringify(seedData ?? {}),
    }),
  })

  if (!response.ok) {
    const payload = await parseBody(response)
    throw new ApiError(
      errorMessage(payload, 'Failed to start world building'),
      response.status,
      payload,
    )
  }
  await readSseStream(response, onEvent, 'World building stream was empty')
}

export async function streamTurn(
  seedId: number,
  action: string,
  onEvent?: (event: TurnStreamEvent) => void,
  seed_data = '',
): Promise<TurnResponse> {
  const response = await fetch(`/api/seed/${seedId}/turn/stream`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [CSRF_HEADER]: readCsrfToken(),
    },
    body: JSON.stringify({ action, seed_data }),
  })

  const contentType = response.headers.get('content-type') || ''
  if (!response.ok || contentType.includes('application/json')) {
    const payload = await parseBody(response)
    if (!response.ok) {
      throw new ApiError(
        errorMessage(payload, `Turn failed (${response.status})`),
        response.status,
        payload,
      )
    }
    return payload as TurnResponse
  }

  let complete: TurnResponse | null = null
  let streamError: ApiError | null = null
  await readSseStream<TurnStreamEvent>(
    response,
    (event) => {
      onEvent?.(event)
      if (event.type === 'complete') {
        complete = event as TurnResponse
      } else if (event.type === 'error') {
        streamError = new ApiError(
          event.message || 'Turn failed.',
          event.status || 502,
          event.payload ?? event,
        )
      }
    },
    'Turn stream was empty',
  )
  if (streamError) throw streamError
  if (!complete) {
    throw new ApiError('Turn stream ended without a result.', 502, null)
  }
  return complete
}

export { CSRF_COOKIE }
