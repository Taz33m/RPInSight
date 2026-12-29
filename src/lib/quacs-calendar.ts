export type Meeting = { title: string; location: string; start: number; end: number }

const dayMs = 86_400_000
const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const startField = 'DTSTART;TZID=America/New_York'
const endField = 'DTEND;TZID=America/New_York'
const allowed = new Set(['UID', 'DTSTAMP', 'SUMMARY', 'LOCATION', startField, endField, 'RRULE'])
const header = /^(VERSION:2\.0|CALSCALE:GREGORIAN|PRODID:.+|METHOD:PUBLISH|X-PUBLISHED-TTL:PT1H)$/

function invalid(reason = 'This calendar is incomplete or uses unsupported fields.'): never {
  throw new Error(reason + ' Use Export .ics on the Schedule page in QuACS.')
}

// Keep campus wall-clock minutes unchanged. UTC is only a calendar for counting days.
function dayNumber(value: string) {
  const iso = value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6)
  const date = Date.parse(iso + 'T00:00:00Z')
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== iso) {
    invalid('A class has an invalid date.')
  }
  return date
}

function time(value: string) {
  const match = /^(\d{8})T([01]\d|2[0-3])([0-5]\d)00$/.exec(value)
  if (!match) invalid('A class is missing a valid campus time.')
  return { date: dayNumber(match[1]), minutes: Number(match[2]) * 60 + Number(match[3]) }
}

function unescapeText(value: string) {
  return value
    .replace(/\\(.|$)/g, (_, char) => {
      if (char === 'n' || char === 'N') return '\n'
      if (char === '\\' || char === ',' || char === ';') return char
      invalid('A class has an invalid text escape.')
    })
    .trim()
}

function parseEvent(fields: Map<string, string>) {
  const title = unescapeText(fields.get('SUMMARY') ?? '')
  const location = unescapeText(fields.get('LOCATION') ?? '')
  const start = time(fields.get(startField) ?? '')
  const end = time(fields.get(endField) ?? '')
  if (!title || start.date !== end.date || start.minutes >= end.minutes) {
    invalid('Each class needs a title and a valid start and end on the same day.')
  }
  const rule = /^FREQ=WEEKLY;BYDAY=([A-Z]{2}(?:,[A-Z]{2}){0,6});INTERVAL=1;UNTIL=(\d{8})$/
  const match = rule.exec(fields.get('RRULE') ?? '')
  if (!match) invalid('Only weekly QuACS class schedules are supported.')
  const days = match[1].split(',').map((name) => weekdays.indexOf(name))
  const until = dayNumber(match[2])
  if (
    days.includes(-1) ||
    new Set(days).size !== days.length ||
    !days.includes(new Date(start.date).getUTCDay()) ||
    until <= start.date
  ) {
    invalid('A weekly class has inconsistent dates or days.')
  }
  const meeting = { title, location, start: start.minutes, end: end.minutes }
  return { meeting, first: start.date, until, days }
}

/** Read QuACS Schedule exports only. Reject the whole file if a class would be lost. */
export function readQuacs(text: string) {
  const limit = 256 * 1024
  if (text.length > limit || new TextEncoder().encode(text).length > limit) {
    invalid('The calendar exceeds 256 KB.')
  }
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r?\n[ \t]/g, '')
    .trimEnd()
    .split(/\r?\n/)
  if (lines.shift() !== 'BEGIN:VCALENDAR' || lines.pop() !== 'END:VCALENDAR') invalid()

  const groups = new Map<number, Meeting[]>()
  let fields: Map<string, string> | undefined
  let count = 0
  let earliest = Infinity
  let latest = -Infinity
  for (const line of lines) {
    if (line.length > 2048 || /[\p{Cc}\uFFFD\u202A-\u202E\u2066-\u2069]/u.test(line)) invalid()
    if (!fields) {
      if (line === 'BEGIN:VEVENT') {
        if (++count > 128) invalid('The calendar exceeds 128 class schedules.')
        fields = new Map()
      } else if (!header.test(line)) invalid()
    } else if (line === 'END:VEVENT') {
      const { meeting, first, until, days } = parseEvent(fields)
      earliest = Math.min(earliest, first)
      latest = Math.max(latest, until)
      if (latest - earliest > 366 * dayMs) invalid('Import one academic term at a time.')
      // QuACS adds a day to the last session date before writing the date-only UNTIL.
      for (let date = first; date < until; date += dayMs) {
        if (!days.includes(new Date(date).getUTCDay())) continue
        const meetings = groups.get(date) ?? []
        meetings.push({ ...meeting })
        groups.set(date, meetings)
      }
      fields = undefined
    } else {
      const colon = line.indexOf(':')
      const name = line.slice(0, colon)
      if (colon < 1 || !allowed.has(name) || fields.has(name)) invalid()
      fields.set(name, line.slice(colon + 1))
    }
  }
  if (fields) invalid()
  if (!groups.size) invalid('No scheduled classes found.')
  const days = [...groups]
    .sort(([a], [b]) => a - b)
    .map(([date, meetings]) => ({
      date: new Date(date).toISOString().slice(0, 10),
      meetings: meetings.sort((a, b) => a.start - b.start || a.end - b.end),
    }))
  return { days, skipped: 0 }
}
