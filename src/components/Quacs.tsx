import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, Footprints, MapPin } from 'lucide-react'
import PlannerBar from './PlannerBar'
import { asset } from '@/lib/assets'
import { readQuacs } from '@/lib/quacs-calendar'
import { transferText, type Schedule, type Transfer } from '@/lib/schedule'
import { WALK_METERS_PER_SECOND } from '@/lib/walk'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function clock(minute: number) {
  const hour = Math.floor(minute / 60)
  return (hour % 12 || 12) + ':' + String(minute % 60).padStart(2, '0') + (hour >= 12 ? ' pm' : ' am')
}

type Props = {
  schedule: Schedule
  change: (next: Schedule) => void
  legs: Transfer[]
  close: () => void
}

export const emptySchedule: Schedule = { days: [], day: 0, active: 0, sample: false, avoid: false }

export default function Quacs({ schedule, change, legs, close }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { days, day, active, avoid, sample } = schedule
  const meetings = days[day]?.meetings
  const selected = legs[active]?.result
  const request = useRef({ id: 0 })

  const open = useCallback(
    async (file?: File) => {
      const id = ++request.current.id
      setBusy(true)
      setError('')
      try {
        if (file && file.size > 256 * 1024) throw Error('Choose a QuACS calendar up to 256 KB.')
        const text = file
          ? await file.text()
          : await fetch(asset('/quacs-example.ics')).then((res) => {
              if (!res.ok) throw Error('The example could not be opened.')
              return res.text()
            })
        if (request.current.id !== id) return
        const { days } = readQuacs(text)
        const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' })
        const next = days.findIndex((entry) => entry.date >= today)
        change({ ...emptySchedule, days, day: file && next > 0 ? next : 0, sample: !file })
      } catch (err) {
        if (request.current.id !== id) return
        change(emptySchedule)
        setError(err instanceof Error ? err.message : 'Could not read the schedule.')
      } finally {
        if (request.current.id === id) setBusy(false)
      }
    },
    [change],
  )

  useEffect(() => {
    const pending = request.current
    void open()
    return () => {
      pending.id++
    }
  }, [open])

  function changeDay(day: number) {
    change({ ...schedule, day, active: 0 })
  }

  return (
    <article className="planner quacs">
      <PlannerBar title="QuACS walks" close={close}>
        <button onClick={() => input.current?.click()}>Import .ics</button>
      </PlannerBar>
      <input
        hidden
        type="file"
        accept=".ics,text/calendar"
        ref={input}
        aria-label="QuACS calendar"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void open(file)
        }}
      />
      {!meetings && !busy && (
        <div className="schedule-empty">
          <p>
            In{' '}
            <a href="https://quacs.org/" target="_blank" rel="noopener noreferrer">
              QuACS
            </a>
            , choose Schedule → Export .ics. Open the file here to see the walks between your classes.
          </p>
          <button className="control primary" onClick={() => input.current?.click()}>
            Open calendar file
          </button>
          <button className="control" onClick={() => void open()}>
            Try example
          </button>
        </div>
      )}
      {busy && <p role="status">Reading schedule…</p>}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {meetings && !busy && (
        <>
          <div className="schedule-controls">
            <button aria-label="Previous class day" disabled={!day} onClick={() => changeDay(day - 1)}>
              <ChevronLeft size={20} />
            </button>
            <div className="class-date">
              <span aria-hidden>
                {dateFormat.format(new Date(days[day].date))} <ChevronDown size={16} />
              </span>
              <select aria-label="Class date" value={day} onChange={(e) => changeDay(Number(e.target.value))}>
                {days.map(({ date }, i) => (
                  <option key={date} value={i}>
                    {dateFormat.format(new Date(date))}
                  </option>
                ))}
              </select>
            </div>
            <button
              aria-label="Next class day"
              disabled={day === days.length - 1}
              onClick={() => changeDay(day + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="schedule-settings">
            <span>{sample ? 'Example schedule' : 'Your schedule'}</span>
            <label>
              Avoid stairs
              <input
                type="checkbox"
                checked={avoid}
                onChange={(e) => change({ ...schedule, avoid: e.target.checked })}
              />
            </label>
          </div>
          <ol className="agenda" aria-label="Classes in Troy time">
            {meetings.map((meeting, i) => {
              const leg = legs[i]
              const result = leg?.result
              const over =
                leg &&
                (leg.minutes < 0 || (result?.status === 'ok' && result.route.duration > leg.minutes * 60))
              return (
                <li key={i}>
                  <div className="meeting">
                    <span className="meeting-dot" data-end={i === active + 1} aria-hidden>
                      {selected?.status === 'ok' && (i === active ? 'A' : i === active + 1 ? 'B' : '')}
                    </span>
                    <span>
                      {clock(meeting.start)} – {clock(meeting.end)}
                    </span>
                    <strong>{meeting.title}</strong>
                    <span>{meeting.location || 'Location TBA'}</span>
                  </div>
                  {leg && (
                    <button
                      className="transfer"
                      aria-pressed={active === i}
                      data-over={over}
                      data-ready={result?.status === 'ok'}
                      onClick={() => change({ ...schedule, active: i })}
                    >
                      <Footprints size={17} />
                      <span>
                        <span>
                          {leg.minutes < 0
                            ? 'Schedule conflict'
                            : leg.minutes
                              ? leg.minutes + ' min between classes'
                              : 'Back to back'}
                        </span>
                        <strong>{transferText(leg)}</strong>
                      </span>
                      {active === i ? <MapPin size={16} /> : <ChevronRight size={18} />}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
          <div role="status">
            {!legs.length ? (
              <p className="walk-note">One class on this date. Choose another day to see a walk.</p>
            ) : selected?.status === 'ok' ? (
              <>
                <p className="walk-key">
                  {selected.stairs.length > 0 && <i aria-hidden />}
                  {Math.round(selected.route.distance)} m ·{' '}
                  {selected.stairs.length
                    ? selected.stairs.length +
                      (selected.stairs.length === 1 ? ' stair section' : ' stair sections')
                    : 'No tagged stairs'}
                </p>
                <p className="walk-note">
                  At {WALK_METERS_PER_SECOND * 60} m/min. Excludes indoor travel, crossings and gaps to the
                  pins ({Math.round(selected.fromGap)} m at A, {Math.round(selected.toGap)} m at B).
                </p>
              </>
            ) : (
              <p className="notice">{transferText(legs[active])}. No walk shown.</p>
            )}
          </div>
          <p className="walk-note">
            Troy time. Check for holidays and room changes. Avoid stairs only filters mapped steps.
            Accessibility is unverified.
          </p>
          <button className="clear-schedule" onClick={() => change(emptySchedule)}>
            Clear schedule
          </button>
        </>
      )}
      <p className="walk-note import-note">
        {meetings && (
          <>
            In{' '}
            <a href="https://quacs.org/" target="_blank" rel="noopener noreferrer">
              QuACS
            </a>
            , select Schedule → Export .ics, then tap Import here.{' '}
          </>
        )}
        Your file stays in this tab.
      </p>
    </article>
  )
}
