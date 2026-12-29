'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Info,
  Layers,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react'
import {
  categories,
  places,
  searchPlaces,
  searchTerms,
  titles,
  type Category,
  type Place,
} from '@/lib/campus'
import { distanceText, meters, type Point, type Route } from '@/lib/geo'
import atlas from '@/data/atlas.json'
import { PlaceIcon } from './PlaceIcon'
import Details from './Details'

const Map = dynamic(() => import('./Map'), {
  ssr: false,
  loading: () => (
    <div className="loading-map" role="status">
      Loading campus map…
    </div>
  ),
})
const savedKey = 'rpinsight.saved'

function summary(place: Place) {
  if (place.special_facilities) return place.special_facilities.slice(0, 2).join(' · ')
  if (place.departments) return place.departments[0]
  if (place.features) return place.features[0]
  return place.visitor_parking ? 'Visitor parking · Permit required' : 'Permit holders'
}

export default function Campus({ assistant, routing }: { assistant: boolean; routing: boolean }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category>()
  const [selected, setSelected] = useState<Place>()
  const [highlight, setHighlight] = useState<string>()
  const [saved, setSaved] = useState<string[]>([])
  const [onlySaved, setOnlySaved] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [position, setPosition] = useState<Point>()
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(false)
  const [route, setRoute] = useState<Route>()
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController>()
  const index = useRef<HTMLDivElement>(null)
  const prevFocus = useRef<HTMLElement | null>(null)
  const results = searchPlaces(query, category, position).filter((p) => !onlySaved || saved.includes(p.id))

  function select(place: Place) {
    if (!selected) prevFocus.current = document.activeElement as HTMLElement
    window.location.hash = place.id
  }

  function close() {
    if (window.location.hash) {
      history.pushState(null, '', location.pathname + location.search)
      setSelected(undefined)
      setRoute(undefined)
      setHighlight(undefined)
      requestAnimationFrame(() => {
        const target = prevFocus.current
        if (target?.isConnected && target !== document.body) target.focus()
        else search.current?.focus()
      })
    }
  }

  useEffect(() => {
    const readHash = () => {
      setSelected(places.find((p) => p.id === location.hash.slice(1)))
      setRoute(undefined)
      setHighlight(undefined)
      setExpanded(false)
      setNotice('')
    }
    readHash()
    try {
      const value = JSON.parse(localStorage.getItem(savedKey) || '[]')
      if (Array.isArray(value)) setSaved(places.filter((p) => value.includes(p.id)).map((p) => p.id))
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    const keyboard = (e: KeyboardEvent) => {
      if (dialog.current?.open) return
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target !== search.current) {
        e.preventDefault()
        close()
        requestAnimationFrame(() => search.current?.select())
      }
      if (e.key === 'Escape') {
        if (location.hash) close()
        else {
          setQuery('')
          setCategory(undefined)
          setExpanded(false)
          setNotice('')
        }
      }
    }
    window.addEventListener('hashchange', readHash)
    window.addEventListener('popstate', readHash)
    window.addEventListener('keydown', keyboard)
    return () => {
      window.removeEventListener('hashchange', readHash)
      window.removeEventListener('popstate', readHash)
      window.removeEventListener('keydown', keyboard)
    }
  }, [])

  useEffect(() => {
    if (index.current) index.current.scrollTop = 0
    setAsking(false)
    return () => pending.current?.abort()
  }, [query, category, onlySaved, selected])

  function toggleSaved() {
    if (!selected) return
    const next = saved.includes(selected.id)
      ? saved.filter((id) => id !== selected.id)
      : [...saved, selected.id]
    setSaved(next)
    try {
      localStorage.setItem(savedKey, JSON.stringify(next))
    } catch {
      setNotice('Storage is unavailable. Saved places will only last for this visit.')
    }
  }

  function reset(showSaved = false) {
    close()
    setExpanded(false)
    setQuery('')
    setCategory(undefined)
    setOnlySaved(showSaved)
    setNotice('')
  }

  function locate() {
    setNotice('')
    if (position) {
      setPosition(undefined)
      return
    }
    if (!navigator.geolocation) {
      setNotice('Location is unavailable on this device.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        const { latitude: lat, longitude: lng } = coords
        const [[south, west], [north, east]] = atlas.bounds
        if (lat < south || lat > north || lng < west || lng > east) {
          setNotice('Your location is outside this map. You can still explore all campus places.')
          return
        }
        setPosition([lng, lat])
      },
      () => {
        setLocating(false)
        setNotice('Couldn’t get your location. Check browser permissions or browse the map.')
      },
      { timeout: 8000, maximumAge: 0 },
    )
  }

  async function ask() {
    const controller = new AbortController()
    pending.current = controller
    setAsking(true)
    setNotice('')
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ query }),
      })
      const data = await response.json()
      const match = places.find((p) => p.id === data?.id)
      if (controller.signal.aborted) return
      if (match) select(match)
      else
        setNotice(
          response.status === 404
            ? 'No suggested place. Try a different term.'
            : 'The assistant couldn’t suggest a place.',
        )
    } catch {
      if (!controller.signal.aborted) setNotice('Assistant unavailable. Try a location name.')
    } finally {
      if (!controller.signal.aborted) setAsking(false)
    }
  }

  return (
    <main>
      <header>
        <button className="brand" onClick={() => reset()} aria-label="RPInSight home">
          <svg width="33" height="33" viewBox="0 0 40 40" aria-hidden>
            <path fill="#d32933" d="M20 1 38 35 20 27 2 35Z" />
            <path fill="#92161e" d="M20 1v26l18 8Z" />
          </svg>
          RPInSight
        </button>
        <div className="school">Rensselaer Polytechnic Institute</div>
        <div className="town">
          <MapPin size={15} /> Troy, NY
        </div>
        <button className="guide" aria-label="Map guide" onClick={() => dialog.current?.showModal()}>
          <Info size={18} />
          <span>Map guide</span>
        </button>
        <button className="control saved" aria-pressed={onlySaved} onClick={() => reset(!onlySaved)}>
          <Bookmark size={16} fill={onlySaved ? 'currentColor' : 'none'} />
          Saved{saved.length > 0 && <span>{saved.length}</span>}
        </button>
      </header>
      <div className={'workspace' + (expanded ? ' expanded' : '')}>
        <aside aria-label="Campus directory">
          <button
            className="resize"
            aria-label={expanded ? 'Show more map' : 'Show more places'}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
          {notice && (
            <div className="notice" role="status">
              {notice}
              <button aria-label="Dismiss message" onClick={() => setNotice('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {selected && (
            <Details
              key={selected.id}
              place={selected}
              close={close}
              saved={saved.includes(selected.id)}
              toggleSaved={toggleSaved}
              select={select}
              routing={routing}
              locate={locate}
              position={position}
              setRoute={setRoute}
              route={route}
            />
          )}
          <div className="directory" hidden={Boolean(selected)}>
            <div className="finder">
              <h1>{onlySaved ? 'Saved places' : 'Explore campus'}</h1>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (
                    results.length === 1 ||
                    (results[0] &&
                      [results[0].name, results[0].short].some(
                        (text) => text.toLowerCase() === query.trim().toLowerCase(),
                      ))
                  )
                    select(results[0])
                  else index.current?.querySelector('button')?.focus()
                }}
              >
                <Search size={19} />
                <input
                  type="search"
                  ref={search}
                  aria-label="Search campus"
                  value={query}
                  maxLength={240}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setNotice('')
                  }}
                  autoComplete="off"
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      index.current?.querySelector('button')?.focus()
                    }
                  }}
                  placeholder="Search names, rooms, facilities…"
                />
                {query ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('')
                      search.current?.focus()
                    }}
                  >
                    <X size={17} />
                  </button>
                ) : (
                  <kbd>/</kbd>
                )}
              </form>
              <div className="filters" role="group" aria-label="Filter by category">
                <button onClick={() => setCategory(undefined)} aria-pressed={!category}>
                  <Layers size={19} />
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    data-kind={cat}
                    key={cat}
                    onClick={() => setCategory(category === cat ? undefined : cat)}
                    aria-pressed={category === cat}
                  >
                    <PlaceIcon category={cat} />
                    {titles[cat]}
                  </button>
                ))}
              </div>
            </div>
            <div className="results-count">
              <span role="status">
                {results.length} {results.length === 1 ? 'place' : 'places'}
                {position && ' · Straight-line distance'}
              </span>
              <button aria-pressed={Boolean(position)} onClick={locate} disabled={locating}>
                <LocateFixed size={15} />
                {locating ? 'Locating…' : position ? 'Clear location' : 'Near me'}
              </button>
            </div>
            <div className="results" ref={index}>
              {!results.length && (
                <div className="empty">
                  <h2>{onlySaved && !saved.length ? 'No saved places yet' : 'No places found'}</h2>
                  <p>
                    {onlySaved && !saved.length
                      ? 'Open a place and select Save to keep it here.'
                      : 'Try a name, department, or another category.'}
                  </p>
                  <button className="control" onClick={() => reset()}>
                    View all places
                  </button>
                  {assistant &&
                    !onlySaved &&
                    !category &&
                    query.trim().length > 1 &&
                    searchTerms(query).length > 0 && (
                      <button className="control primary" onClick={ask} disabled={asking}>
                        {asking ? 'Searching…' : 'Ask OpenAI to suggest a place'}
                      </button>
                    )}
                </div>
              )}
              {results.map((p) => (
                <button
                  className="row"
                  data-kind={p.category}
                  key={p.id}
                  onMouseEnter={() => setHighlight(p.id)}
                  onMouseLeave={() => setHighlight(undefined)}
                  onFocus={() => setHighlight(p.id)}
                  onBlur={() => setHighlight(undefined)}
                  onClick={() => select(p)}
                >
                  <span className="kind">
                    <PlaceIcon category={p.category} />
                  </span>
                  <span className="row-info">
                    <strong>{p.name}</strong>
                    <span>{summary(p)}</span>
                  </span>
                  {position && (
                    <span className="distance">{distanceText(meters(position, p.coordinates))}</span>
                  )}
                  {saved.includes(p.id) ? (
                    <Bookmark fill="currentColor" aria-label="Saved" size={15} />
                  ) : (
                    <ChevronRight aria-hidden size={16} />
                  )}
                </button>
              ))}
            </div>
          </div>
        </aside>
        <Map
          results={results}
          selected={selected}
          select={select}
          highlight={highlight}
          route={route}
          position={position}
          filtered={Boolean(query.trim() || category || onlySaved)}
          notify={setNotice}
        />
      </div>
      <dialog ref={dialog} aria-labelledby="guide-title">
        <button className="dismiss" onClick={() => dialog.current?.close()} aria-label="Close guide">
          <X size={18} />
        </button>
        <h2 id="guide-title">Map guide</h2>
        <p>
          Find a study room, meal, lecture hall or parking lot at RPI in Troy, NY. Try “visitor parking”,
          “physics” or “DCC”.
        </p>
        <p>
          Press <kbd>/</kbd> to search, <kbd>Esc</kbd> to return. Use the arrow keys and + or − on the map.
          Numbered markers group nearby places.
        </p>
        <p>
          Near me uses your location once to sort by straight-line distance. Saved places stay in this
          browser.
        </p>
        <p>
          This independent guide covers {places.length} places. Pins represent buildings or areas. Check
          current entrances, hours and parking signs.
        </p>
        <p className="secondary">
          Base map and footprint checks ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap contributors
          </a>
          , ODbL · {atlas.snapshot.slice(0, 10)}
        </p>
        <a
          className="source"
          href="https://github.com/Taz33m/qgis-ai-geospatial-assets"
          target="_blank"
          rel="noopener noreferrer"
        >
          Explore the QGIS work <ArrowUpRight size={16} />
        </a>
      </dialog>
    </main>
  )
}
