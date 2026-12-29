// Usage: tsx --require ./tests/geojson.cjs scripts/measure-quacs.ts <courses.json>
import { readFileSync } from 'node:fs'
import { classroom } from '../src/lib/schedule'

const departments = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const unknown = new Map<string, number>()
let timed = 0,
  matched = 0,
  missing = 0
for (const department of departments) {
  for (const course of department.courses) {
    for (const section of course.sections) {
      for (const slot of section.timeslots) {
        if (!slot.days.length || slot.timeStart < 0 || slot.timeEnd < 0) continue
        timed++
        if (!slot.location || slot.location === 'TBA') missing++
        else if (classroom(slot.location)) matched++
        else unknown.set(slot.location, (unknown.get(slot.location) ?? 0) + 1)
      }
    }
  }
}
console.log({ timed, matched, missing, unknown: Object.fromEntries(unknown) })
