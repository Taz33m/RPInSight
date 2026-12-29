import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Footprints,
  MapPin,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react'
import { places, sourceLink, titles, type Place } from '@/lib/campus'
import { distanceText, isRoute, meters, type Route, type Point, type Mode } from '@/lib/geo'
import { PlaceIcon } from './PlaceIcon'
import TransportModeSelector from './TransportModeSelector'

type DetailsProps = {
  place: Place
  saved: boolean
  toggleSaved: () => void
  close: () => void
  select: (place: Place) => void
  onWalk: () => void
  routing: boolean
  position?: Point
  locate: () => void
  route?: Route
  setRoute: (route?: Route) => void
}

function readable(key: string) {
  const label = key.replaceAll('_', ' ').replace('-', ' – ')
  return label.replace(/(^|– )([a-z])/g, (value) => value.toUpperCase())
}

function Schedule({ hours }: { hours: NonNullable<Place['hours']> }) {
  return (
    <section>
      <h2>Listed hours</h2>
      <p className="secondary">Troy local time. Check for holiday and term changes.</p>
      {Object.entries(hours).map(([day, period]) => (
        <div className="day" key={day}>
          {typeof period === 'string' ? (
            <div>
              <span>{readable(day)}</span>
              <span>{period}</span>
            </div>
          ) : (
            <>
              <strong>{readable(day)}</strong>
              {Object.entries(period).map(([meal, time]) => (
                <div key={meal}>
                  <span>{readable(meal)}</span>
                  <span>{time}</span>
                </div>
              ))}
            </>
          )}
        </div>
      ))}
    </section>
  )
}

function Directions({ place, position, locate, setRoute, route }: DetailsProps) {
  const [origin, setOrigin] = useState(position ? 'gps' : '')
  const [mode, setMode] = useState<Mode>('walking')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const start = origin === 'gps' ? position : places.find((p) => p.id === origin)?.coordinates
  const pending = useRef<AbortController>()
  useEffect(() => () => pending.current?.abort(), [])
  function reset() {
    pending.current?.abort()
    setRoute()
    setLoading(false)
    setError(false)
  }
  async function requestRoute() {
    reset()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    try {
      const response = await fetch('/api/directions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ origin: start, destination: place.coordinates, mode }),
      })
      const path = (await response.json()).routes?.[0]
      if (!response.ok || !isRoute(path)) throw Error()
      if (!controller.signal.aborted) setRoute(path)
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <section className="directions">
      <h2>Route with Mapbox</h2>
      <select
        aria-label="Starting point"
        value={origin}
        onChange={(e) => {
          reset()
          setOrigin(e.target.value)
          if (e.target.value === 'gps' && !position) locate()
        }}
      >
        <option value="">Choose a starting point</option>
        <option value="gps">My location</option>
        {places
          .filter((p) => p.id !== place.id)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
      <TransportModeSelector
        selectedMode={mode}
        onModeChange={(next) => {
          reset()
          setMode(next)
        }}
      />
      <div className="actions">
        {route ? (
          <button className="control" onClick={reset}>
            Clear route
          </button>
        ) : (
          <button className="control" disabled={!start || loading} onClick={requestRoute}>
            <RouteIcon size={16} />
            {loading ? 'Routing…' : 'Get route'}
          </button>
        )}
      </div>
      <p className="secondary" role="status">
        {error
          ? 'No route available. Try another start or mode.'
          : route
            ? `${distanceText(route.distance)} · ${Math.ceil(route.duration / 60)} min via Mapbox`
            : 'Getting a route shares both points with Mapbox.'}
      </p>
    </section>
  )
}

export default function Details(props: DetailsProps) {
  const { place, close, saved, toggleSaved, select, routing } = props
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
    } catch {
      setManual(location.href)
    }
  }

  const [lng, lat] = place.coordinates
  const url = sourceLink(place)
  const nearby = places
    .filter((p) => p.id !== place.id)
    .map((p) => ({ place: p, distance: meters(place.coordinates, p.coordinates) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
  const details = place.departments ?? place.features ?? place.special_facilities
  return (
    <article className="detail">
      <div className="detail-nav">
        <button onClick={close}>
          <ArrowLeft size={17} /> Back to places
        </button>
        <button
          onClick={toggleSaved}
          aria-pressed={saved}
          aria-label={saved ? 'Remove from saved' : 'Save place'}
        >
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <div className="detail-content rounded-lg border border-gray-200 bg-white/90 p-4 shadow-lg backdrop-blur-sm">
        <div className="category" data-kind={place.category}>
          <PlaceIcon category={place.category} />
          {titles[place.category]}
        </div>
        <h1 ref={title} tabIndex={-1}>
          {place.name}
        </h1>
        <p className="location">
          <MapPin size={15} />
          {place.location}
        </p>
        <p className="assistant-reply">
          <strong>Campus assistant: </strong>
          {place.notes}
        </p>
        {place.approximate && (
          <p className="caution">Approximate lot area. Verify the exact lot and permit before leaving.</p>
        )}
        <button className="control primary plan-walk" onClick={props.onWalk}>
          <Footprints size={17} /> Walk here
        </button>
        <div className="actions">
          <a
            className="control"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
          >
            <Navigation size={16} />
            Google Maps
            <ArrowUpRight size={15} />
          </a>
          <button className="control" onClick={share}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>
        {manual && (
          <input aria-label="Place link" readOnly value={manual} onFocus={(e) => e.target.select()} />
        )}
        <p className="secondary">Approximate pin. Check entrances and access on arrival.</p>
        {process.env.NEXT_PUBLIC_RPINSIGHT_PAGES !== '1' && routing && <Directions {...props} />}
        {details && (
          <section>
            <h2>{place.departments ? 'Departments' : 'At this location'}</h2>
            <ul>
              {details.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {place.payment_methods && (
              <p className="secondary">Payment · {place.payment_methods.join(', ')}</p>
            )}
          </section>
        )}
        {place.enforcement_hours && (
          <section>
            <h2>Parking rules</h2>
            <dl>
              {[
                ['Permit', place.permit_required ? 'Required' : 'Not required'],
                ['Visitors', place.visitor_parking ? 'Allowed' : 'No'],
                ['Overnight', place.overnight_parking_allowed ? 'Allowed' : 'No'],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p>Enforcement · {place.enforcement_hours}</p>
            <p className="secondary">Confirm current restrictions on posted signs.</p>
          </section>
        )}
        {place.hours && <Schedule hours={place.hours} />}
        {url && (
          <a className="source" href={url} target="_blank" rel="noopener noreferrer">
            {place.menu_link ? 'Dining menu' : 'Campus website'} <ArrowUpRight size={16} />
          </a>
        )}
        <section>
          <h2>Nearby places</h2>
          <p className="secondary">Straight-line distances from this pin</p>
          {nearby.map((row) => (
            <button
              key={row.place.id}
              className="nearby"
              data-kind={row.place.category}
              onClick={() => select(row.place)}
            >
              <PlaceIcon category={row.place.category} size={17} />
              {row.place.short}
              <span>{distanceText(row.distance)}</span>
            </button>
          ))}
        </section>
        <section className="secondary">
          <span>
            {lat.toFixed(6)}, {lng.toFixed(6)}
          </span>
          {place.source && (
            <a
              className="source"
              href={'https://www.openstreetmap.org/' + place.source}
              target="_blank"
              rel="noopener noreferrer"
            >
              {place.adjusted ? 'Pin adjusted to OpenStreetMap footprint' : 'OpenStreetMap footprint'}{' '}
              <ArrowUpRight size={14} />
            </a>
          )}
        </section>
      </div>
    </article>
  )
}
