import assert from 'node:assert/strict'
import test from 'node:test'
import { readQuacs } from '../src/lib/quacs-calendar'

// Header and event layout from QuACS Schedule.vue and its pinned ics 2.31.0 formatter.
function calendar(...events: string[]) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'PRODID:adamgibbons/ics',
    'METHOD:PUBLISH',
    'X-PUBLISHED-TTL:PT1H',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

const lecture = [
  'BEGIN:VEVENT',
  'UID:example-lecture',
  'SUMMARY:Data Structures',
  'DTSTAMP:20260110T163000Z',
  'DTSTART;TZID=America/New_York:20260302T090000',
  'DTEND;TZID=America/New_York:20260302T105000',
  'LOCATION:DARRIN COMMUNICATIONS CENTER 308',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;INTERVAL=1;UNTIL=20260311',
  'END:VEVENT',
].join('\r\n')

test('expand actual weekdays in campus time through spring DST, excluding the QuACS UNTIL date', () => {
  const { days, skipped } = readQuacs(calendar(lecture))
  assert.equal(skipped, 0)
  assert.deepEqual(
    days.map((day) => day.date),
    ['2026-03-02', '2026-03-04', '2026-03-09'],
  )
  for (const { meetings } of days) {
    assert.deepEqual(meetings, [
      { title: 'Data Structures', location: 'DARRIN COMMUNICATIONS CENTER 308', start: 540, end: 650 },
    ])
  }
})

test('sort cross-year sessions and include the last class before the cutoff', () => {
  const winter = lecture.replaceAll('20260302', '20261228').replace('20260311', '20270105')
  const { days } = readQuacs(calendar(winter))
  assert.deepEqual(
    days.map((day) => day.date),
    ['2026-12-28', '2026-12-30', '2027-01-04'],
  )
})

test('preserve wall-clock minutes across fall DST and sort TBA classes between known locations', () => {
  const morning = lecture.replaceAll('20260302', '20261026').replace('20260311', '20261103')
  const tba = morning
    .replace('example-lecture', 'example-lab')
    .replace('Data Structures', 'Lab')
    .replace(/LOCATION:.*\r\n/, '')
    .replace('T090000', 'T110000')
    .replace('T105000', 'T115000')
  const afternoon = morning
    .replace('example-lecture', 'example-seminar')
    .replace('Data Structures', 'Seminar')
    .replace('T090000', 'T120000')
    .replace('T105000', 'T135000')
  const { days } = readQuacs(calendar(afternoon, tba, morning))
  assert.deepEqual(
    days.map((day) => day.date),
    ['2026-10-26', '2026-10-28', '2026-11-02'],
  )
  for (const { meetings } of days) {
    assert.deepEqual(
      meetings.map((m) => m.start),
      [540, 660, 720],
    )
    assert.deepEqual(meetings[1], { title: 'Lab', location: '', start: 660, end: 710 })
  }
})

test('unfold tabs and spaces before decoding escaped text exactly once, with either line ending', () => {
  const folded = lecture
    .replace('Data Structures', 'Design: A\\, B\\;\r\n\t C\\nD\\\\new')
    .replace('DARRIN COMMUNICATIONS CENTER 308', 'DARRIN COMMUNI\r\n CATIONS CENTER\\, 308')
  for (const file of [calendar(folded), '\uFEFF' + calendar(folded).replaceAll('\r\n', '\n')]) {
    const meeting = readQuacs(file).days[0].meetings[0]
    assert.equal(meeting.title, 'Design: A, B; C\nD\\new')
    assert.equal(meeting.location, 'DARRIN COMMUNICATIONS CENTER, 308')
  }
})

test('never return a partial schedule around malformed, cancelled, or unsupported meetings', () => {
  for (const event of [
    lecture.replace('FREQ=WEEKLY', 'FREQ=DAILY'),
    lecture.replace('INTERVAL=1', 'INTERVAL=2'),
    lecture.replace('MO,WE', 'WE'),
    lecture.replace('MO,WE', 'MO,XX'),
    lecture.replace('20260311', '20260311T000000Z'),
    lecture.replace('20260311', '20260230'),
    lecture.replace('20260311', '20260302'),
    lecture.replace('T090000', 'T096000'),
    lecture.replace('T105000', 'T080000'),
    lecture.replace('20260302T105000', '20260303T105000'),
    lecture.replace('America/New_York', 'America/Chicago'),
    lecture.replace('T090000', 'T090000Z'),
    lecture.replace('END:VEVENT', ''),
    lecture.replace('RRULE:', 'STATUS:CANCELLED\r\nRRULE:'),
    lecture.replace('RRULE:', 'EXDATE:20260304T090000\r\nRRULE:'),
    lecture.replace('RRULE:', 'RDATE:20260305T090000\r\nRRULE:'),
    lecture.replace('RRULE:', 'RECURRENCE-ID:20260302T090000\r\nRRULE:'),
    lecture.replace('RRULE:', 'LOCATION:Conflicting venue\r\nRRULE:'),
  ]) {
    assert.throws(() => readQuacs(calendar(lecture, event, lecture)), /QuACS/)
  }
})

test('reject empty, unsafe and unbounded imports with actionable errors', () => {
  assert.throws(() => readQuacs(''), /QuACS/)
  assert.throws(() => readQuacs(calendar()), /No scheduled classes/)
  assert.throws(() => readQuacs(calendar(lecture.replace('Data', '\0'))), /QuACS/)
  assert.throws(() => readQuacs(calendar(lecture.replace('Data', 'x'.repeat(2048)))), /QuACS/)
  assert.throws(() => readQuacs(calendar(lecture.replace('20260311', '99991231'))), /one academic term/)
  assert.throws(() => readQuacs(calendar(...Array(129).fill(lecture))), /128/)
  assert.throws(() => readQuacs('é'.repeat(140_000)), /256 KB/)
})
