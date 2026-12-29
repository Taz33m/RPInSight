import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { asset } from '@/lib/assets'
import L from 'leaflet'
import dynamic from 'next/dynamic'
import { Expand, LocateFixed, Layers, Minus, Plus, X } from 'lucide-react'
import { places, titles, type Place } from '@/lib/campus'
import { MAPBOX_ACCESS_TOKEN } from '@/lib/mapbox-config'
import { placeLabels, walkLabel, type Group } from '@/lib/labels'
import atlas from '@/data/atlas.json'
import { walkPlaces, type Plan } from '@/lib/plan'
import type { Point, Route } from '@/lib/geo'
import { PlaceIcon } from './PlaceIcon'

const MapboxLayer =
  process.env.NEXT_PUBLIC_RPINSIGHT_PAGES === '1'
    ? null
    : dynamic(() => import('./MapboxLayer'), { ssr: false })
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
  calendar?: boolean
  plan?: Plan
  stairs?: Point[][]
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
    paddingBottomRight: compact() ? [80, 44] : [68, 44],
    maxZoom: 17.5,
    animate: false,
  })
}

function showRoute(map: L.Map, route: Route) {
  const { x, y } = map.getSize()
  // Keep the route inside the map even while the sheet is being dragged.
  // Leave space for the zoom buttons on the narrowest phones.
  const vertical = Math.min(56, Math.floor(y / 4))
  const shift = x < 350 ? 10 : 0
  map.fitBounds(L.latLngBounds(route.geometry.coordinates.map(latLng)), {
    paddingTopLeft: [46 - shift, vertical],
    paddingBottomRight: [68 + shift, vertical],
    maxZoom: 18,
    animate: false,
  })
}

function drawWalk(map: L.Map, route: Route, stairs: Point[][]) {
  const layers = L.layerGroup().addTo(map)
  const points = route.geometry.coordinates.map(latLng)
  const options = { interactive: false, smoothFactor: 0 }
  L.polyline(points, { ...options, color: 'white', weight: 10 }).addTo(layers)
  L.polyline(points, { ...options, color: '#a41129', weight: 6, className: 'walk-path' }).addTo(layers)
  for (const section of stairs) {
    const stepPoints = section.map(latLng)
    L.polyline(stepPoints, { ...options, color: '#762900', weight: 7 }).addTo(layers)
    L.polyline(stepPoints, {
      ...options,
      color: '#ffb939',
      weight: 5,
      dashArray: '3 4',
      lineCap: 'butt',
      className: 'walk-stairs',
    }).addTo(layers)
  }
  return layers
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
  plan,
  calendar,
  stairs,
}: MapProps) {
  const node = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [mapbox, setLive] = useState(false)
  const live = mapbox && !calendar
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
    const bg = L.imageOverlay(asset('/campus.svg'), bounds, { alt: '', pane: 'tilePane' })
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
    if (route && stairs) {
      const layers = drawWalk(map, route, stairs)
      const fitWalk = () => showRoute(map, route)
      fitWalk()
      map.on('resize', fitWalk)
      return () => {
        layers.remove()
        map.off('resize', fitWalk)
      }
    }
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
        walkPlaces.filter((p) => resultIds.split('/').includes(p.id)),
      )
    else if (position) map.setView(latLng(position), 16.5, { animate: false })
    else overview(map)
  }, [map, selected, filtered, resultIds, route, position, stairs])

  const path = plan && route?.geometry.coordinates
  const visible = path ? [] : selected ? [selected, ...places.filter((p) => p !== selected)] : results
  const size = map?.getSize() ?? L.point(0, 0)
  const reserved = [
    ...(MAPBOX_ACCESS_TOKEN ? [{ x: 0, y: 0, width: 105, height: 50 }] : []),
    { x: 0, y: size.y - 37, width: 120, height: 37 },
    { x: size.x - 160, y: size.y - 20, width: 160, height: 20 },
    { x: size.x - 51, y: 0, width: 51, height: plan ? 130 : 218 },
  ]
  const endpoints =
    map && path
      ? [path[0], path[path.length - 1]].map((point, i) => {
          const { x, y } = map.latLngToContainerPoint(latLng(point))
          const place = i ? plan.to : plan.from
          reserved.push({ x: x - 17, y: y - 17, width: 34, height: 34 })
          return { x, y, label: place?.short ?? '' }
        })
      : []
  if (map && path) {
    // Keep street names off the walk, including long segments with few vertices.
    let previous: L.Point | undefined
    for (const coordinate of path) {
      const point = map.latLngToContainerPoint(latLng(coordinate))
      const start = previous ?? point
      const count = Math.max(1, Math.ceil(start.distanceTo(point) / 16))
      for (let i = 0; i < count; i++) {
        const sample = start.add(point.subtract(start).multiplyBy(i / count))
        reserved.push({ x: sample.x - 8, y: sample.y - 8, width: 16, height: 16 })
      }
      previous = point
    }
  }
  const layout = placeLabels(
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

  const { groups, free, boxes } = layout
  const markers = endpoints.map((end) => ({
    ...end,
    position: walkLabel(end, end.label, size, layout),
  }))

  function inspect(place: Place) {
    if (!plan) setPreview(place)
    select(place)
  }

  const anchor = preview && selected === preview ? groups.find((g) => g.places.includes(preview)) : undefined
  return (
    <section className="map" aria-label="Campus map">
      {MapboxLayer && map && live && <MapboxLayer map={map} fail={fail} />}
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
          {(path || calendar) &&
            !live &&
            zoom >= 16 &&
            atlas.landmarks.map((building) => {
              if (building.source === plan?.from?.source || building.source === plan?.to?.source) return null
              const { x, y } = map.latLngToContainerPoint([building.lat, building.lng])
              const width = building.name.length * 6.5 + 20
              const box = { x: x - width / 2, y: y - 16, width, height: 32 }
              if (!free(box)) return null
              boxes.push(box)
              return (
                <span
                  className="street landmark"
                  key={building.source}
                  aria-hidden
                  style={{ left: x, top: y }}
                >
                  {building.name}
                </span>
              )
            })}
          {markers.map(({ x, y, position, label }, i) => (
            <div className="walk-marker" key={i}>
              <span className={'walk-letter ' + (i ? 'to' : 'from')} style={{ left: x, top: y }}>
                {i ? 'B' : 'A'}
              </span>
              {position && (
                <span className="walk-label" style={position}>
                  {label}
                </span>
              )}
            </div>
          ))}
          {groups.map((group) => {
            const { x, y, places: members, label } = group
            const first = members[0]
            const cluster = members.length > 1
            const active = selected && members.includes(selected)
            const endpoint = plan && members.find((p) => p === plan.from || p === plan.to)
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
                aria-label={plan && !cluster ? 'Choose ' + first.name : name}
                onClick={() => {
                  if (!cluster) inspect(first)
                  else if (members.length > 2 && zoom < 17.5) fit(map, members)
                  else setPopup(group)
                }}
              >
                <span className="marker">
                  {cluster ? (
                    members.length
                  ) : endpoint ? (
                    endpoint === plan?.from ? (
                      'A'
                    ) : (
                      'B'
                    )
                  ) : (
                    <PlaceIcon category={first.category} size={14} />
                  )}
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
            {process.env.NEXT_PUBLIC_RPINSIGHT_PAGES !== '1' && !calendar && MAPBOX_ACCESS_TOKEN && (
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
                path && route
                  ? showRoute(map, route)
                  : selected
                    ? map.setView(latLng(selected.coordinates), 17.5, { animate: false })
                    : overview(map)
              }
            >
              <svg width="12" height="20" viewBox="0 0 12 20" aria-hidden>
                <path fill="#333" d="M6 1 11 10H1Z" />
                <path fill="#ccc" d="M6 19 11 10H1Z" />
              </svg>
            </button>
          </div>
          {!plan && !calendar && (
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
          )}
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
