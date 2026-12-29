export type Point = [longitude: number, latitude: number]

export function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  )
}

export function nearCampus([lng, lat]: Point) {
  return lng >= -73.72 && lng <= -73.64 && lat >= 42.7 && lat <= 42.76
}

export function inRing([x, y]: Point, ring: number[][]) {
  let inside = false
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1],
      [bx, by] = ring[i]
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside
  }
  return inside
}

/** Keep the source pin whenever possible. Only snap to a verified interior point. */
export function reconcile(source: Point, ring?: number[][]): Point {
  if (!ring || inRing(source, ring)) return source
  const middle = (values: number[]) => Number(((Math.min(...values) + Math.max(...values)) / 2).toFixed(6))
  const candidate: Point = [middle(ring.map((p) => p[0])), middle(ring.map((p) => p[1]))]
  if (!inRing(candidate, ring)) throw Error('Review campus footprint before publishing')
  return candidate
}

export function meters(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}

export function distanceText(distance: number) {
  return distance < 1000 ? Math.round(distance) + ' m' : (distance / 1000).toFixed(1) + ' km'
}

export type Mode = 'walking' | 'cycling' | 'driving'
export type Route = {
  geometry: { type: 'LineString'; coordinates: Point[] }
  distance: number
  duration: number
}

export function isRoute(value: unknown): value is Route {
  const route = value as Route | null
  return (
    route?.geometry?.type === 'LineString' &&
    Array.isArray(route.geometry.coordinates) &&
    route.geometry.coordinates.length >= 2 &&
    route.geometry.coordinates.every(isPoint) &&
    Number.isFinite(route.distance) &&
    route.distance >= 0 &&
    Number.isFinite(route.duration) &&
    route.duration >= 0
  )
}
