'use client'

import dynamic from 'next/dynamic'
import { flushSync } from 'react-dom'
import { asset } from '@/lib/assets'
import Image from 'next/image'
import DataMethodologyPanel from './DataMethodologyPanel'
import PuckmanAvatar from './PuckmanAvatar'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  ChevronRight,
  Footprints,
  Info,
  Layers,
  List,
  Loader2,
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
import SheetHandle, { type Height } from './SheetHandle'
import WalkPlanner from './WalkPlanner'
import Quacs, { emptySchedule } from './Quacs'
import { transfers, type Schedule } from '@/lib/schedule'
import { planHash, readPlan, walkPlaces, type Plan } from '@/lib/plan'
import { walk } from '@/lib/walk'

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
  const [browsing, setBrowsing] = useState(false)
  const [category, setCategory] = useState<Category>()
  const [selected, setSelected] = useState<Place>()
  const [highlight, setHighlight] = useState<string>()
  const [saved, setSaved] = useState<string[]>([])
  const [onlySaved, setOnlySaved] = useState(false)
  const [height, setHeight] = useState<Height>('normal')
  function setExpanded(value: boolean) {
    setHeight(value ? 'expanded' : 'normal')
  }
  const [position, setPosition] = useState<Point>()
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState('')
  const [asking, setAsking] = useState(false)
  const [route, setRoute] = useState<Route>()
  const [plan, setPlan] = useState<Plan>()
  const from = plan?.from
  const to = plan?.to
  const [schedule, setSchedule] = useState<Schedule>()
  const meetings = schedule?.days[schedule.day]?.meetings
  const legs = useMemo(() => transfers(meetings ?? [], Boolean(schedule?.avoid)), [meetings, schedule?.avoid])
  const transfer = schedule && legs[schedule.active]
  const walking = Boolean(plan || schedule)
  const [shortest, avoiding] = useMemo(
    () => (from && to ? [walk(from, to), walk(from, to, true)] : []),
    [from, to],
  )
  const chosen = schedule ? transfer?.result : plan?.avoid ? avoiding : shortest
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<AbortController>()
  const sidebar = useRef<HTMLDivElement>(null)
  const index = useRef<HTMLDivElement>(null)
  const prevFocus = useRef<HTMLElement | null>(null)
  const results = searchPlaces(query, category, position).filter((p) => !onlySaved || saved.includes(p.id))

  const shortcuts = (saved.length ? saved : ['folsom', 'dcc', 'union']).slice(0, 3)
  const home = !browsing && !onlySaved && !query.trim() && !category
  const expression =
    selected || chosen?.status === 'ok'
      ? 'HAPPY'
      : asking || (query.trim() && !results.length)
        ? 'CONFUSED'
        : query.trim()
          ? 'IDEA'
          : 'STANDARD'

  useEffect(() => {
    const field = search.current
    if (field) {
      field.style.height = 'auto'
      field.style.height = Math.min(120, field.scrollHeight + 2) + 'px'
    }
  }, [query, walking])

  function select(place: Place) {
    if (!selected) prevFocus.current = document.activeElement as HTMLElement
    window.location.hash = place.id
  }

  function openWalk(to?: Place) {
    if (!selected) prevFocus.current = document.activeElement as HTMLElement
    location.hash = planHash({ to, avoid: false, minutes: 10 })
  }

  function changePlan(next: Plan) {
    history.replaceState(history.state, '', planHash(next))
    setPlan(next)
  }

  function pickEndpoint(place: Place) {
    if (plan) changePlan(from ? { ...plan, to: place } : { ...plan, from: place })
  }

  function close(restoreFocus = true) {
    if (window.location.hash) {
      history.pushState(null, '', location.pathname + location.search)
      setHeight('normal')
      setSelected(undefined)
      setPlan(undefined)
      setSchedule(undefined)
      setRoute(undefined)
      setHighlight(undefined)
      if (restoreFocus)
        requestAnimationFrame(() => {
          const target = prevFocus.current
          if (target?.isConnected && target !== document.body) target.focus()
          else search.current?.focus()
        })
    }
  }

  useEffect(() => {
    const readHash = () => {
      const walkPlan = readPlan(location.hash)
      setPlan(walkPlan)
      const calendar = location.hash === '#quacs'
      setSchedule(calendar ? emptySchedule : undefined)
      setSelected(places.find((p) => p.id === location.hash.slice(1)))
      setRoute(undefined)
      setHighlight(undefined)
      setExpanded(!walkPlan && !calendar && Boolean(location.hash) && window.innerHeight < 680)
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
        flushSync(() => close(false))
        search.current?.focus()
        search.current?.select()
      }
      if (e.key === 'Escape') {
        if (location.hash) close()
        else {
          setQuery('')
          setCategory(undefined)
          setBrowsing(false)
          setOnlySaved(false)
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
    if (sidebar.current && (selected || walking)) sidebar.current.scrollTop = 0
    setAsking(false)
    return () => pending.current?.abort()
  }, [query, category, onlySaved, selected, walking])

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

  function reset(showSaved = false, browse = true) {
    close(false)
    setBrowsing(browse)
    if (!browse) setPosition(undefined)
    setExpanded(browse && window.innerHeight < 680)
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
        if (!selected) {
          setBrowsing(true)
          if (window.innerHeight < 680) setExpanded(true)
        }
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

  function focusResults() {
    // Make the target available before the next keystroke, even from the home screen.
    if (home || selected) {
      flushSync(() => {
        close(false)
        setBrowsing(true)
      })
    }
    index.current?.querySelector('button')?.focus()
  }

  function submitSearch() {
    if (!query.trim()) {
      reset()
      return
    }
    if (
      results.length === 1 ||
      (results[0] &&
        [results[0].name, results[0].short].some((text) => text.toLowerCase() === query.trim().toLowerCase()))
    ) {
      select(results[0])
    } else {
      focusResults()
    }
  }

  function focusSearch() {
    if (walking) flushSync(() => close(false))
    search.current?.focus()
    search.current?.select()
  }

  return (
    <main>
      <div className={'workspace ' + height + (walking ? ' walking' : '')}>
        <aside
          aria-label="Campus directory"
          className="bg-gradient-to-b from-white to-gray-50 shadow-lg z-10"
        >
          <SheetHandle height={height} change={setHeight} />
          <div className="sidebar" ref={sidebar}>
            <div className="identity flex flex-col items-center justify-start">
              <button className="brand mb-4" aria-label="RPInSight home" onClick={() => reset(false, false)}>
                <Image
                  src={asset('/logov1.png')}
                  alt="RPI Logo"
                  width={100}
                  height={100}
                  priority
                  className="object-contain"
                />
              </button>
              <PuckmanAvatar state={expression} onClick={focusSearch} />
            </div>
            <form
              role="search"
              className="search-bar flex gap-2 mt-4"
              onSubmit={(e) => {
                e.preventDefault()
                submitSearch()
              }}
            >
              <div className="relative flex-1 min-w-0">
                <Textarea
                  ref={search}
                  aria-label="Search campus"
                  onFocus={() => {
                    if (height === 'peek') setHeight('normal')
                  }}
                  value={query}
                  maxLength={240}
                  placeholder="Find any campus location..."
                  rows={1}
                  className={
                    'w-full min-h-[40px] max-h-[120px] resize-none py-2 px-3' + (query ? ' pr-9' : '')
                  }
                  onChange={(e) => {
                    close(false)
                    setQuery(e.target.value)
                    if (window.innerHeight < 680) setExpanded(Boolean(e.target.value.trim()))
                    setNotice('')
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      submitSearch()
                    }
                    if (e.key === 'ArrowDown' && !e.shiftKey && !query.includes('\n')) {
                      e.preventDefault()
                      focusResults()
                    }
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="clear-query"
                    aria-label="Clear search"
                    onClick={() => {
                      close(false)
                      setQuery('')
                      setNotice('')
                      focusSearch()
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                aria-label="Search"
                className="search-submit bg-gradient-to-r from-red-900 to-red-700 hover:from-red-800 hover:to-red-600 h-auto"
                disabled={asking}
              >
                {asking ? (
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                ) : (
                  <Search className="h-4 w-4 text-white" />
                )}
              </Button>
            </form>
            {notice && (
              <div className="notice" role="status">
                {notice}
                <button aria-label="Dismiss message" onClick={() => setNotice('')}>
                  <X size={16} />
                </button>
              </div>
            )}
            {schedule && <Quacs schedule={schedule} change={setSchedule} legs={legs} close={close} />}
            {plan && (
              <WalkPlanner
                plan={plan}
                change={changePlan}
                close={close}
                shortest={shortest}
                avoiding={avoiding}
              />
            )}
            {selected && (
              <Details
                key={selected.id}
                place={selected}
                close={close}
                saved={saved.includes(selected.id)}
                toggleSaved={toggleSaved}
                select={select}
                onWalk={() => openWalk(selected)}
                routing={routing}
                locate={locate}
                position={position}
                setRoute={setRoute}
                route={route}
              />
            )}
            <div className="directory" hidden={Boolean(selected || walking)}>
              <h1 className="sr-only">{onlySaved ? 'Saved places' : 'RPInSight campus map'}</h1>
              {home && (
                <>
                  <div className="walk-launch">
                    <button className="control primary" onClick={() => openWalk()}>
                      <Footprints size={17} /> Plan a walk
                    </button>
                    <button
                      className="control"
                      onClick={() => {
                        prevFocus.current = document.activeElement as HTMLElement
                        location.hash = 'quacs'
                      }}
                    >
                      <CalendarDays size={16} /> QuACS
                    </button>
                  </div>
                </>
              )}
              <nav aria-label="Campus views" className="campus-links">
                <button onClick={() => reset(false, home || onlySaved)}>
                  {home || onlySaved ? (
                    <>
                      <List size={15} />
                      Browse places
                    </>
                  ) : (
                    <>
                      <X size={15} />
                      Close list
                    </>
                  )}
                </button>
                <button className="saved" aria-pressed={onlySaved} onClick={() => reset(!onlySaved)}>
                  <Bookmark size={15} fill={onlySaved ? 'currentColor' : 'none'} /> Saved
                  {saved.length > 0 && <span>{saved.length}</span>}
                </button>
                <button className="guide" onClick={() => dialog.current?.showModal()}>
                  <Info size={15} />
                  Map guide
                </button>
              </nav>
              {home && (
                <>
                  <div
                    className="shortcuts"
                    role="group"
                    aria-label={saved.length ? 'Your saved places' : 'Campus shortcuts'}
                  >
                    {shortcuts.map((id) => {
                      const place = places.find((p) => p.id === id)!
                      return (
                        <button key={id} onClick={() => select(place)}>
                          <PlaceIcon category={place.category} size={17} />
                          {place.short}
                          {saved.length ? (
                            <Bookmark size={15} fill="currentColor" />
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </button>
                      )
                    })}
                  </div>
                  <DataMethodologyPanel />
                </>
              )}
              {!home && (
                <>
                  <div className="finder">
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
                    {position && <button onClick={locate}>Clear location</button>}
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
                        {process.env.NEXT_PUBLIC_RPINSIGHT_PAGES !== '1' &&
                          assistant &&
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
                </>
              )}
            </div>
          </div>
        </aside>
        <Map
          results={schedule ? [] : plan ? walkPlaces : results}
          selected={selected}
          select={plan ? pickEndpoint : select}
          highlight={highlight}
          calendar={Boolean(schedule)}
          plan={transfer ?? plan}
          route={walking ? (chosen?.status === 'ok' ? chosen.route : undefined) : route}
          stairs={chosen?.status === 'ok' ? chosen.stairs : undefined}
          position={walking ? undefined : position}
          locate={locate}
          locating={locating}
          filtered={walking || Boolean(query.trim() || category || onlySaved)}
          notify={setNotice}
        />
      </div>
      <footer className="h-[27px] bg-gradient-to-r from-red-900 to-red-700 text-white flex items-center justify-between">
        <span>© 2024 Tazeem Mahashin, RPInSight</span>
        <span className="text-gray-200">Troy, NY 12180</span>
      </footer>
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
          Map, paths and footprint checks ©{' '}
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
