import { readFileSync, writeFileSync } from 'node:fs'
import { walkPlaces as places } from '../src/lib/plan'
import { meters } from '../src/lib/geo'
import { walk, WALK_METERS_PER_SECOND } from '../src/lib/walk'

const file = 'docs/walks.csv'
const rows = [
  'from,to,status,from_pin_gap_m,to_pin_gap_m,direct_between_endpoints_m,walk_m,minutes,stair_sections,avoid_status,avoid_m,avoid_minutes',
]
let tooFar = 0,
  longer = 0,
  missing = 0,
  same = 0,
  usesSteps = 0,
  overBreak = 0
const limit = 10 * 60 * WALK_METERS_PER_SECOND
for (const [i, from] of places.entries()) {
  for (const to of places.slice(i + 1)) {
    const a = walk(from, to)
    const b = walk(from, to, true)
    const row: (number | string)[] = [from.id, to.id, a.status]
    if (a.status === 'ok') {
      const points = a.route.geometry.coordinates
      const direct = meters(points[0], points[points.length - 1])
      if (a.stairs.length) usesSteps++
      if (direct <= limit && a.route.distance > limit) tooFar++
      row.push(
        Math.round(a.fromGap),
        Math.round(a.toGap),
        Math.round(direct),
        Math.round(a.route.distance),
        Math.ceil(a.route.duration / 60),
        a.stairs.length,
      )
      if (b.status === 'ok') {
        if (b.route.distance > a.route.distance + 1e-6) longer++
        if (a.route.distance <= limit && b.route.distance > limit) overBreak++
      } else missing++
    } else {
      if (a.status === 'same') same++
      row.push('', '', '', '', '', '')
    }
    row.push(b.status)
    if (b.status === 'ok') row.push(Math.round(b.route.distance), Math.ceil(b.route.duration / 60))
    else row.push('', '')
    rows.push(row.join(','))
  }
}
const csv = rows.join('\n') + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== csv)
    throw Error('Walking results changed. Run npm run benchmark to review.')
} else writeFileSync(file, csv)
console.table({
  pairs: rows.length - 1,
  same,
  usesSteps,
  longer,
  missing,
  directUnder10WalkOver10: tooFar,
  avoidingCrosses10: overBreak,
})
