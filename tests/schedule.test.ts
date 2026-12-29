import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readQuacs } from '../src/lib/quacs-calendar'
import { classroom, transferText, transfers } from '../src/lib/schedule'

test('real QuACS room formats resolve to a specific building or stay unknown', () => {
  for (const [room, id] of [
    ['Russell Sage Laboratory 1W01', 'sage-lab'],
    ['Low Center for Industrial Inn. 4050', 'cii'],
    ['JEC 3207', 'jec'],
    ['Jonsson-Rowland Science Center 2C13', 'science-center'],
    ['Darrin Communications Center 318', 'dcc'],
    ['Academy Hall AUD', 'academy-lounge'],
    ['Greene Building STU', 'greene'],
    ['Alumni Sports and Rec Center', 'asrc'],
    ['West Hall 210', 'west-hall'],
  ])
    assert.equal(classroom(room)?.id, id)
  for (const room of ['', 'TBA', 'Online', 'Sage Dining', 'DCC Annex 2', 'Peoples Ave Complex J 3402'])
    assert.equal(classroom(room), undefined)
})

test('the exported example has a zero-minute gap, then ten minutes to get to JEC', () => {
  const { days } = readQuacs(readFileSync('public/quacs-example.ics', 'utf8'))
  assert.equal(days.length, 16)
  assert.equal(days[0].date, '2027-01-13')
  assert.equal(days.at(-1)?.date, '2027-04-28')
  for (const avoid of [true, false]) {
    const legs = transfers(days[0].meetings, avoid)
    assert.deepEqual(
      legs.map((leg) => leg.minutes),
      [0, 10],
    )
    assert.deepEqual(legs.map(transferText), ['5 min walk · 5 min over', '3 min walk · 7 min left'])
    assert.deepEqual(
      legs.map((leg) => leg.result?.status === 'ok' && Math.round(leg.result.route.distance)),
      avoid ? [366, 158] : [363, 156],
    )
  }
})

test('unknown rooms, overlapping classes and shared buildings never fabricate a walk', () => {
  const meeting = (location: string, start: number) => ({ title: 'Class', location, start, end: start + 60 })
  const legs = transfers(
    [
      meeting('DCC 301', 480),
      meeting('', 550),
      meeting('JEC 123', 620),
      meeting('DCC 403', 670),
      meeting('DCC 101', 745),
    ],
    false,
  )
  assert.equal(legs.length, 4)
  assert.deepEqual(
    legs.map((leg) => leg.result?.status),
    [undefined, undefined, undefined, 'same'],
  )
  assert.match(transferText(legs[2]), /overlap by 10 min/)
  assert.match(transferText(legs[3]), /Same building/)
})
