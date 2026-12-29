import { NextResponse } from 'next/server'
import { isPoint, isRoute, nearCampus } from '@/lib/geo'
import { rateLimit, requestKey } from '@/lib/rate-limit'

const profiles = { walking: 'walking', cycling: 'cycling', driving: 'driving-traffic' }

export async function POST(request: Request) {
  if (!rateLimit(requestKey(request, 'directions'), 60, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }
  const { origin, destination, mode } = (await request.json().catch(() => null)) ?? {}
  if (
    !isPoint(origin) ||
    !isPoint(destination) ||
    typeof mode !== 'string' ||
    !Object.hasOwn(profiles, mode)
  ) {
    return NextResponse.json({ error: 'Invalid directions request.' }, { status: 400 })
  }
  if (!nearCampus(origin) || !nearCampus(destination)) {
    return NextResponse.json({ error: 'Choose endpoints near campus.' }, { status: 400 })
  }
  const token = process.env.MAPBOX_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token) return NextResponse.json({ error: 'Directions are not configured.' }, { status: 503 })

  const profile = profiles[mode as keyof typeof profiles]
  const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/${profile}/${origin};${destination}`)
  url.search = new URLSearchParams({
    geometries: 'geojson',
    access_token: token,
    overview: 'full',
  }).toString()
  try {
    const response = await fetch(url, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
      cache: 'no-store',
    })
    if (!response.ok) throw Error()
    const data = await response.json()
    const route = data?.routes?.[0]
    if (!isRoute(route)) throw Error()
    const { geometry, distance, duration } = route
    return NextResponse.json({ routes: [{ geometry, distance, duration }] })
  } catch {
    return NextResponse.json({ error: 'No route available.' }, { status: 502 })
  }
}
