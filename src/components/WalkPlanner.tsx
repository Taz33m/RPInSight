import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpDown, Check, Copy, Footprints } from 'lucide-react'
import { categories, places, titles } from '@/lib/campus'
import { breaks, readPlan, type Plan } from '@/lib/plan'
import { WALK_METERS_PER_SECOND, type WalkResult } from '@/lib/walk'

type Props = {
  plan: Plan
  change: (plan: Plan) => void
  close: () => void
  shortest?: WalkResult
  avoiding?: WalkResult
}

function Estimate({ result, minutes }: { result: WalkResult; minutes: number }) {
  if (result.status !== 'ok')
    return (
      <p className="notice">
        {result.status === 'same'
          ? 'Both places use the same path endpoint. Indoor travel is outside this map.'
          : result.status === 'unmapped'
            ? 'One of these places has no mapped path endpoint.'
            : 'No connected path in this map with these settings. A route may exist on campus.'}
      </p>
    )

  const remaining = Math.floor(minutes - result.route.duration / 60)
  return (
    <>
      <p className="walk-margin" data-over={remaining < 0}>
        {remaining < 0
          ? Math.abs(remaining) + ' min over'
          : remaining === 0
            ? 'Under 1 min left'
            : remaining + ' min left'}
        <span> on a {minutes} min break</span>
      </p>
      <p className="walk-key">
        {result.stairs.length ? (
          <>
            <i aria-hidden /> {result.stairs.length} stair{' '}
            {result.stairs.length === 1 ? 'section' : 'sections'} highlighted
          </>
        ) : (
          'No tagged stairs on this path.'
        )}
      </p>
      <p className="walk-note">
        Path time only at {WALK_METERS_PER_SECOND * 60} m/min. Allow extra time for hills, crossings and
        getting inside.
      </p>
      <p className="walk-note">
        The estimate excludes the gaps to the place pins ({Math.round(result.fromGap)} m at A,{' '}
        {Math.round(result.toGap)} m at B).
      </p>
    </>
  )
}

export default function WalkPlanner({ plan, change, close, shortest, avoiding }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const { from, to, avoid, minutes } = plan
  const current = avoid ? avoiding : shortest
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    setManual('')
    setCopied(false)
  }, [plan])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function share() {
    const link = location.href
    try {
      await navigator.clipboard.writeText(link)
      if (location.href === link) setCopied(true)
    } catch {
      if (location.href === link) setManual(link)
    }
  }

  return (
    <article className="planner">
      <div className="detail-nav">
        <button onClick={close}>
          <ArrowLeft size={16} /> Back to places
        </button>
        {(from || to) && <button onClick={() => change({ minutes, avoid: false })}>Clear walk</button>}
      </div>
      <h1 ref={heading} tabIndex={-1}>
        <Footprints size={21} /> Plan a walk
      </h1>
      <div className="walk-fields">
        {(['from', 'to'] as const).map((key) => (
          <label key={key}>
            <span className={'walk-letter ' + key} aria-hidden>
              {key === 'from' ? 'A' : 'B'}
            </span>
            <select
              aria-label={key === 'from' ? 'Walk from' : 'Walk to'}
              value={plan[key]?.id ?? ''}
              onChange={(event) =>
                change({ ...plan, [key]: places.find((p) => p.id === event.target.value) })
              }
            >
              <option value="">{key === 'from' ? 'Starting place' : 'Destination'}</option>
              {categories.map((category) => (
                <optgroup key={category} label={titles[category]}>
                  {places
                    .filter((p) => p.category === category)
                    .map((p) => (
                      <option key={p.id} value={p.id} title={p.name}>
                        {p.short}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
        ))}
        <button
          className="control swap"
          aria-label="Swap places"
          disabled={!from && !to}
          onClick={() => change({ ...plan, from: to, to: from })}
        >
          <ArrowUpDown size={18} />
        </button>
      </div>
      {!current ? (
        <div className="walk-start">
          <p>
            Pick {from ? 'a destination' : to ? 'a starting place' : 'two places'} above or tap the map pins.
          </p>
          {!from && !to && (
            <button className="control" onClick={() => change(readPlan('#walk?from=folsom&to=blitman')!)}>
              Try Folsom Library <ArrowRight size={15} /> Blitman
            </button>
          )}
        </div>
      ) : (
        <>
          {shortest?.status === 'ok' && (
            <>
              <div className="walk-options" role="group" aria-label="Walking routes">
                {[shortest, avoiding].map((result, i) => (
                  <button
                    key={i}
                    aria-pressed={avoid === Boolean(i)}
                    onClick={() => change({ ...plan, avoid: Boolean(i) })}
                  >
                    {i ? 'Avoid stairs' : 'Shortest'}
                    {result?.status === 'ok' ? (
                      <>
                        <strong>{Math.ceil(result.route.duration / 60)} min</strong>
                        <span>{Math.round(result.route.distance).toLocaleString('en-US')} m</span>
                      </>
                    ) : (
                      <strong className="no-walk">No path mapped</strong>
                    )}
                  </button>
                ))}
              </div>
              <label className="walk-break">
                Time between classes
                <select
                  value={minutes}
                  onChange={(e) => change({ ...plan, minutes: Number(e.target.value) })}
                >
                  {breaks.map((n) => (
                    <option key={n} value={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div role="status" className="walk-result">
            <Estimate result={current} minutes={minutes} />
          </div>
          {shortest?.status === 'ok' && (
            <>
              <p className="walk-note">
                Only tagged stairs can be avoided. Accessibility and closures are unverified.
              </p>
              {(from?.approximate || to?.approximate) && (
                <p className="walk-note">The lot location is approximate.</p>
              )}
              <button className="control primary share-walk" onClick={share}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span aria-live="polite">{copied ? 'Copied' : 'Copy walk link'}</span>
              </button>
              {manual && (
                <input aria-label="Walk link" readOnly value={manual} onFocus={(e) => e.target.select()} />
              )}
            </>
          )}
        </>
      )}
    </article>
  )
}
