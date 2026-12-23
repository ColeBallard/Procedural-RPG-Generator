import { useMemo, useState } from 'react'
import { ArrowLeft, Footprints, MapPinned } from 'lucide-react'
import type { Destination, MapLocation, WorldMapPayload } from '../api/types'
import { Button } from './ui/Button'

interface Props {
  map: WorldMapPayload | null
  currentLocationId?: number | null
  destinations: Destination[]
  onTravel: (destinationId: number) => void
}

const FEATURE_FILL: Record<string, string> = {
  forest: '#1f6b45',
  mountain_range: '#6b6258',
  hills: '#8a6a2f',
  plains: '#6f8f3a',
  desert: '#b0893a',
  swamp: '#3d5a2a',
  lake: '#2a6f8f',
  river: '#3aa0c8',
  coast: '#2f7ea3',
}

function formatTravel(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) return rest ? `${hours}h ${rest}m` : `${hours}h`
  const days = Math.floor(hours / 24)
  const hourRest = hours % 24
  return hourRest ? `${days}d ${hourRest}h` : `${days}d`
}

function project(locations: MapLocation[]) {
  const pts = locations.filter((loc) => loc.longitude != null && loc.latitude != null)
  const xs = pts.map((loc) => Number(loc.longitude))
  const ys = pts.map((loc) => Number(loc.latitude))
  const minX = Math.min(...xs, -10)
  const maxX = Math.max(...xs, 10)
  const minY = Math.min(...ys, -10)
  const maxY = Math.max(...ys, 10)
  const pad = 8
  return {
    x: (lon: number) => pad + ((lon - minX) / Math.max(1, maxX - minX)) * (100 - pad * 2),
    y: (lat: number) => pad + ((maxY - lat) / Math.max(1, maxY - minY)) * (100 - pad * 2),
  }
}

export function WorldMap({ map, currentLocationId, destinations, onTravel }: Props) {
  const [focusId, setFocusId] = useState<number | null>(null)
  const reachable = useMemo(() => new Set(destinations.map((d) => d.id)), [destinations])

  const locations = map?.locations || []
  const focused = locations.find((loc) => loc.id === focusId) || null
  const visible = focused
    ? locations.filter((loc) => loc.id === focused.id || loc.parent_id === focused.id)
    : locations.filter((loc) => loc.parent_id == null)
  const proj = project(visible.length ? visible : locations)
  const byId = new Map(locations.map((loc) => [loc.id, loc]))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-2 font-display text-sm tracking-wide text-gold-bright">
          <MapPinned className="size-4 text-gold" />
          {focused ? focused.name : 'World map'}
        </strong>
        {focused && (
          <Button variant="ghost" className="px-3 py-1.5" icon={<ArrowLeft className="size-4" />} onClick={() => setFocusId(null)}>
            Back
          </Button>
        )}
      </div>
      <div className="map-wrap">
        <svg viewBox="0 0 100 100" role="img" aria-label="World map">
          {(map?.features || []).map((feature) => {
            const points = (feature.points || [])
              .map((pair) => `${proj.x(Number(pair[0] ?? pair[1] ?? 0))},${proj.y(Number(pair[1] ?? pair[0] ?? 0))}`)
              .join(' ')
            if (!points) return null
            const fill = FEATURE_FILL[feature.type] || '#334155'
            return feature.closed ? (
              <polygon key={feature.id} points={points} fill={fill} opacity={0.35} stroke={fill} />
            ) : (
              <polyline key={feature.id} points={points} fill="none" stroke={fill} strokeWidth={0.8} />
            )
          })}
          {(map?.connections || []).map((conn) => {
            const from = byId.get(conn.from_location_id)
            const to = byId.get(conn.to_location_id)
            if (!from || !to || from.longitude == null || to.longitude == null) return null
            if (focused && from.parent_id !== focused.id && to.parent_id !== focused.id && from.id !== focused.id && to.id !== focused.id) {
              return null
            }
            return (
              <line
                key={conn.id}
                x1={proj.x(Number(from.longitude))}
                y1={proj.y(Number(from.latitude))}
                x2={proj.x(Number(to.longitude))}
                y2={proj.y(Number(to.latitude))}
                stroke="#e8d5a3"
                strokeWidth={0.4}
                opacity={0.55}
              />
            )
          })}
          {visible.map((loc) => {
            if (loc.longitude == null || loc.latitude == null) return null
            const current = loc.id === currentLocationId
            const canTravel = reachable.has(loc.id)
            return (
              <g
                key={loc.id}
                onClick={() => {
                  if (!focused && loc.parent_id == null) setFocusId(loc.id)
                  if (canTravel) onTravel(loc.id)
                }}
                style={{ cursor: 'pointer' }}
              >
                <circle
                  cx={proj.x(Number(loc.longitude))}
                  cy={proj.y(Number(loc.latitude))}
                  r={current ? 2.4 : 1.7}
                  fill={current ? '#f0d7a2' : canTravel ? '#7dcea0' : '#d4af6a'}
                  stroke="#0b1014"
                  strokeWidth={0.4}
                />
                <title>{loc.name}</title>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="mt-2.5 flex flex-col gap-2">
        {destinations.map((dest) => (
          <Button key={dest.id} variant="ghost" className="justify-start" icon={<Footprints className="size-4" />} onClick={() => onTravel(dest.id)}>
            Travel to {dest.name} · {formatTravel(dest.minutes)}
          </Button>
        ))}
      </div>
    </div>
  )
}
