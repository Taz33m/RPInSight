import { places, type Place } from './campus'

export const breaks = [5, 10, 15, 20, 30]
export type Plan = { from?: Place; to?: Place; avoid: boolean; minutes: number }

export function readPlan(hash: string): Plan | undefined {
  if (hash !== '#walk' && !hash.startsWith('#walk?')) return
  const params = new URLSearchParams(hash.slice(6))
  const minutes = Number(params.get('minutes'))
  return {
    from: places.find((p) => p.id === params.get('from')),
    to: places.find((p) => p.id === params.get('to')),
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
