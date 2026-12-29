import { places, type Place } from './campus'

import classrooms from '@/data/classrooms.json'
import type { Point } from './geo'

// Classroom-only endpoints have no dining, opening hours or parking records.
export const walkPlaces: Place[] = [
  ...places,
  ...classrooms.map((room): Place => ({
    ...room,
    coordinates: room.coordinates as Point,
    category: 'lecture',
    adjusted: false,
    approximate: false,
    location: room.name,
    notes: 'Classroom building',
  })),
]

export const breaks = [5, 10, 15, 20, 30]
export type Plan = { from?: Place; to?: Place; avoid: boolean; minutes: number }

export function readPlan(hash: string): Plan | undefined {
  if (hash !== '#walk' && !hash.startsWith('#walk?')) return
  const params = new URLSearchParams(hash.slice(6))
  const minutes = Number(params.get('minutes'))
  return {
    from: walkPlaces.find((p) => p.id === params.get('from')),
    to: walkPlaces.find((p) => p.id === params.get('to')),
    avoid: params.get('avoid') === '1',
    minutes: breaks.includes(minutes) ? minutes : 10,
  }
}

export function planHash(plan: Plan) {
  const params = new URLSearchParams()
  if (plan.from) params.set('from', plan.from.id)
  if (plan.to) params.set('to', plan.to.id)
  if (plan.avoid) params.set('avoid', '1')
  params.set('minutes', String(plan.minutes))
  return '#walk?' + params
}
