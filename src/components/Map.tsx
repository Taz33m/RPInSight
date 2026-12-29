import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import L from 'leaflet'
import dynamic from 'next/dynamic'
import { Expand, LocateFixed, Layers, Minus, Plus, X } from 'lucide-react'
import { places, titles, type Place } from '@/lib/campus'
import { MAPBOX_ACCESS_TOKEN } from '@/lib/mapbox-config'
import { placeLabels, type Group } from '@/lib/labels'
import atlas from '@/data/atlas.json'
import type { Point, Route } from '@/lib/geo'
import { PlaceIcon } from './PlaceIcon'

const MapboxLayer = dynamic(() => import('./MapboxLayer'), { ssr: false })
const bounds = L.latLngBounds(atlas.bounds as L.LatLngBoundsLiteral)
const custom = L.latLng(
  Number(process.env.NEXT_PUBLIC_CAMPUS_CENTER_LAT || 42.7298) || 42.7298,
  Number(process.env.NEXT_PUBLIC_CAMPUS_CENTER_LNG || -73.6788) || -73.6788,
)
const center = bounds.contains(custom) ? custom : L.latLng(42.7298, -73.6788)
const latLng = ([lng, lat]: Point) => L.latLng(lat, lng)
const compact = () => window.innerWidth < 800

type MapProps = {
  results: Place[]
  selected?: Place
  position?: Point
  locate: () => void
  locating: boolean
  route?: Route
  highlight?: string
  filtered: boolean
  select: (place: Place) => void
  notify: (message: string) => void
}

function overview(map: L.Map) {
  if (compact()) return fit(map, places)
  map.setView(center, 16.5, { animate: false })
}

function fit(map: L.Map, items: Place[]) {
  if (!items.length) return map.setView(center, 16, { animate: false })
  map.fitBounds(L.latLngBounds(items.map((p) => latLng(p.coordinates))), {
    paddingTopLeft: [40, 64],
    paddingBottomRight: [68, 44],
    maxZoom: 17.5,
    animate: false,
  })
}

export default function Map({
  results,
  selected,
  select,
  highlight,
  position,
  locate,
  locating,
  filtered,
  notify,
  route,
}: MapProps) {
  const node = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [live, setLive] = useState(false)
  const [popup, setPopup] = useState<Group>()
  const [preview, setPreview] = useState<Place>()
  const [zoom, setZoom] = useState(16.5)
  const [, redraw] = useState(0)
  const fail = useCallback(() => {
    setLive(false)
    notify('Mapbox unavailable. Showing the campus map.')
  }, [notify])

  useLayoutEffect(() => {
    const instance = L.map(node.current!, {
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 14,
      maxZoom: 19,
      maxBounds: bounds,
      maxBoundsViscosity: 1,
      zoomAnimation: false,
      fadeAnimation: false,
      inertia: false,
    })
    overview(instance)
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: true, animate: false }))
    observer.observe(node.current!)
    L.control.scale({ imperial: false, maxWidth: 98 }).addTo(instance)
    instance
      .on('move resize zoom', () => {
        setZoom(instance.getZoom())
        setPopup(undefined)
        redraw((frame) => frame + 1)
      })
      .on('click', () => {
        setPopup(undefined)
        setPreview(undefined)
      })
    setMap(instance)
    return () => {
      observer.disconnect()
      instance.remove()
    }
  }, [])

  useEffect(() => {
    if (!map || live) return
    const bg = L.imageOverlay('/campus.svg', bounds, { alt: '', pane: 'tilePane' })
      .on('error', () => notify('Map image unavailable. Use the place list to explore.'))
      .addTo(map)
    return () => {
      bg.remove()
    }
  }, [map, live, notify])

  useEffect(() => {
    if (!map || !position) return
    const marker = L.circleMarker(latLng(position), {
      radius: 8,
      weight: 3,
      color: 'white',
      fillColor: '#006aea',
      fillOpacity: 1,
    }).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, position])

  // Directory hover changes only the marker emphasis, never the camera.
  const resultIds = results
    .map((p) => p.id)
    .sort()
    .join('/')
  useEffect(() => {
    if (!map) return
    setPopup(undefined)
    if (!selected || route) setPreview(undefined)
    if (route) {
      const line = L.polyline(route.geometry.coordinates.map(latLng), {
        color: '#991b1b',
        weight: 4,
        opacity: 0.8,
      }).addTo(map)
      map.fitBounds(line.getBounds(), { padding: [40, 40], maxZoom: 18, animate: false })
      return () => {
        line.remove()
      }
    }
    if (selected) map.setView(latLng(selected.coordinates), 17.5, { animate: false })
    else if (filtered)
      fit(
        map,
        places.filter((p) => resultIds.split('/').includes(p.id)),
      )
    else if (position) map.setView(latLng(position), 16.5, { animate: false })
    else overview(map)
  }, [map, selected, filtered, resultIds, route, position])

  const visible = selected ? [selected, ...places.filter((p) => p !== selected)] : results
  const size = map?.getSize() ?? L.point(0, 0)
  const reserved = [
    { x: 0, y: 0, width: MAPBOX_ACCESS_TOKEN ? 105 : 0, height: 50 },
    { x: 0, y: size.y - 37, width: 120, height: 37 },
    { x: size.x - 160, y: size.y - 20, width: 160, height: 20 },
    { x: size.x - 48, y: 0, width: 48, height: 210 },
  ]
  const { groups, free, boxes } = placeLabels(
    map
      ? visible.map((place) => {
          const { x, y } = map.latLngToContainerPoint(latLng(place.coordinates))
          return { place, x, y }
        })
      : [],
    size,
    selected,
    reserved,
  )

  function inspect(place: Place) {
    setPreview(place)
    select(place)
  }

  const anchor = preview && selected === preview ? groups.find((g) => g.places.includes(preview)) : undefined
  return (
    <section className="map" aria-label="Campus map">
      {map && live && <MapboxLayer map={map} fail={fail} />}
      <div
        className="viewport"
        ref={node}
        aria-label="Pan with arrow keys, zoom with plus or minus"
        role="region"
      />
      {map && (
        <>
          {!live &&
            atlas.labels.map((label, i) => {
              const { x, y } = map.latLngToContainerPoint([label.lat, label.lng])
              const length = label.name.length * 6.2
              const width = Math.abs(Math.cos((label.angle * Math.PI) / 180)) * length + 14
              const height = Math.abs(Math.sin((label.angle * Math.PI) / 180)) * length + 14
              const box = { x: x - width / 2, y: y - height / 2, width, height }
              if (label.length * Math.pow(2, zoom - 16) < length * 2 || !free(box)) return null
              boxes.push(box)
              return (
                <span
                  className="street"
                  key={i}
                  aria-hidden
                  style={{ left: x, top: y, transform: `translate(-50%,-50%) rotate(${label.angle}deg)` }}
                >
                  {label.name}
                </span>
              )
            })}
          {groups.map((group) => {
            const { x, y, places: members, label } = group
            const first = members[0]
            const cluster = members.length > 1
            const active = selected && members.includes(selected)
            const hot = members.some((p) => p.id === highlight)
            const name = cluster
              ? `${members.length} ${label?.text || 'places'}, ${members.map((p) => p.short).join(', ')}`
              : label && label.text !== first.name
                ? `${label.text}, open ${first.name}`
                : 'Open ' + first.name
            return (
              <button
                key={first.id}
                className={
                  'pin' + (cluster ? ' cluster' : '') + (active ? ' active' : '') + (hot ? ' hot' : '')
                }
                data-kind={first.category}
                data-approximate={first.approximate}
                style={{ left: x, top: y }}
                aria-label={name}
                onClick={() => {
                  if (!cluster) inspect(first)
                  else if (members.length > 2 && zoom < 17.5) fit(map, members)
                  else setPopup(group)
                }}
              >
                <span className="marker">
                  {cluster ? members.length : <PlaceIcon category={first.category} size={14} />}
                </span>{' '}
                {label && group !== anchor && (
                  <span className="marker-label" style={{ left: 19 + label.x, top: 19 + label.y }}>
                    {label.text}
                  </span>
                )}
              </button>
            )
          })}
          {popup && (
            <div
              className="choices"
              role="group"
              aria-label="Places at this point"
              style={{
                left: Math.max(8, Math.min(size.x - 260, popup.x - 126)),
                top: Math.max(8, Math.min(size.y - 190, popup.y + 23)),
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setPopup(undefined)
                }
              }}
            >
              <div>
                Choose a place
                <button autoFocus aria-label="Close choices" onClick={() => setPopup(undefined)}>
                  <X size={17} />
                </button>
              </div>
              {popup.places.map((p) => (
                <button
                  key={p.id}
                  data-kind={p.category}
                  onClick={() => {
                    setPopup(undefined)
                    inspect(p)
                  }}
                >
                  <PlaceIcon category={p.category} size={16} />
                  {p.short} <span>{titles[p.category]}</span>
                </button>
              ))}
            </div>
          )}
          {anchor && preview && !popup && (
            <div
              className="map-preview"
              role="group"
              aria-label="Map place information"
              style={{
                left: Math.max(8, Math.min(size.x - 304, anchor.x + 28)),
                top: Math.max(10, Math.min(size.y - 196, anchor.y - 128)),
              }}
            >
              <button aria-label="Close map information" onClick={() => setPreview(undefined)}>
                <X size={17} />
              </button>
              <h2>{preview.name}</h2>
              <p>{preview.location}</p>
              <p>{preview.notes}</p>
            </div>
          )}
          <div className="map-actions">
            {MAPBOX_ACCESS_TOKEN && (
              <button className="control" onClick={() => setLive(!live)}>
                <Layers size={16} />
                {live ? 'Campus' : 'Mapbox'}
              </button>
            )}
          </div>
          <div className="map-buttons">
            <button aria-label="Zoom in" disabled={zoom >= 19} onClick={() => map.zoomIn(0.5)}>
              <Plus size={19} />
            </button>
            <button aria-label="Zoom out" disabled={zoom <= 14} onClick={() => map.zoomOut(0.5)}>
              <Minus size={19} />
            </button>
            <button
              aria-label="Recenter map"
              onClick={() =>
                selected ? map.setView(latLng(selected.coordinates), 17.5, { animate: false }) : overview(map)
              }
            >
              <svg width="12" height="20" viewBox="0 0 12 20" aria-hidden>
                <path fill="#333" d="M6 1 11 10H1Z" />
                <path fill="#ccc" d="M6 19 11 10H1Z" />
              </svg>
            </button>
          </div>
          <div className="map-buttons map-location">
            <button
              aria-label={position ? 'Remove map location' : 'Near me'}
              title={position ? 'Clear location' : 'Near me'}
              disabled={locating}
              aria-pressed={Boolean(position)}
              onClick={locate}
            >
              <LocateFixed size={17} />
            </button>
            <button
              title="Fit all places"
              aria-label="Fit all places"
              onClick={() => fit(map, selected ? places : results)}
            >
              <Expand size={16} />
            </button>
          </div>
          {!live && (
            <a
              className="osm"
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
            >
              © OpenStreetMap contributors
            </a>
          )}
        </>
      )}
    </section>
  )
}
