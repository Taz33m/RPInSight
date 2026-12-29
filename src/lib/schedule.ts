import type { Meeting } from './quacs-calendar'
import { walkPlaces, type Plan } from './plan'
import { walk, type WalkResult } from './walk'

// Match whole room prefixes from QuACS. Never guess from a partial department
// or instructor name, particularly for Sage Dining vs Russell Sage Laboratory.
const aliases: Record<string, string[]> = {
  'sage-lab': ['Russell Sage Laboratory', 'Russell Sage Lab', 'Sage Laboratory', 'SAGE'],
  dcc: ['Darrin Communications Center', 'DCC'],
  jec: ['Jonsson Engineering Center', 'J. Erik Jonsson Engineering Center', 'JEC'],
  cii: ['Low Center for Industrial Inn.', 'Low Center for Industrial Innovation', 'CII'],
  'science-center': ['Jonsson-Rowland Science Center', 'J-ROWL'],
  carnegie: ['Carnegie Building'],
  troy: ['Troy Building'],
  lally: ['Lally Hall'],
  'west-hall': ['West Hall'],
  walker: ['Walker Laboratory', 'Walker Lab'],
  pittsburgh: ['Pittsburgh Building'],
  ricketts: ['Ricketts Building'],
  'amos-eaton': ['Amos Eaton Hall'],
  greene: ['Greene Building'],
  'academy-lounge': ['Academy Hall'],
  vcc: ['Voorhees Computing Center', 'VCC'],
  mrc: ['Materials Research Center', 'MRC'],
  folsom: ['Folsom Library'],
  asrc: ['Alumni Sports and Rec Center', 'Alumni Sports and Recreation Center', 'ASRC'],
  cogswell: ['Cogswell Laboratory'],
  cbis: ['Center for Biotechnology and Interdisciplinary Studies', 'CBIS'],
}
const rooms = new Map(
  Object.entries(aliases).flatMap(([id, names]) =>
    names.map((name) => [name.toLowerCase(), walkPlaces.find((p) => p.id === id)] as const),
  ),
)

export function classroom(location: string) {
  const full = location.trim().replace(/\s+/g, ' ').toLowerCase()
  return (
    rooms.get(full) ?? rooms.get(full.replace(/ (?:room )?(?:[a-z0-9]{0,5}\d[a-z0-9]{0,5}|aud|stu|so)$/, ''))
  )
}

export type Transfer = Plan & { result?: WalkResult }
export type Schedule = {
  days: { date: string; meetings: Meeting[] }[]
  day: number
  active: number
  avoid: boolean
  sample: boolean
}

export function transfers(meetings: Meeting[], avoid: boolean): Transfer[] {
  // Keep unknown locations in sequence. A missing room must not produce
  // a fictional walk directly between the classes on either side of it.
  return meetings.slice(1).map((next, index) => {
    const prior = meetings[index]
    const minutes = next.start - prior.end
    const from = classroom(prior.location)
    const to = classroom(next.location)
    const result = from && to && minutes >= 0 ? walk(from, to, avoid) : undefined
    return { from, to, minutes, avoid, result }
  })
}

export function transferText({ minutes, result }: Transfer) {
  if (minutes < 0) return 'Classes overlap by ' + Math.abs(minutes) + ' min'
  if (!result || result.status === 'unmapped') return 'Location unknown or outside the map'
  if (result.status === 'same') return 'Same building · Indoor walk unknown'
  if (result.status !== 'ok') return 'No connected path with these settings'
  const duration = Math.ceil(result.route.duration / 60)
  const margin = minutes - duration
  return (
    duration +
    ' min walk · ' +
    (margin < 0 ? -margin + ' min over' : margin === 0 ? 'Under 1 min left' : margin + ' min left')
  )
}
