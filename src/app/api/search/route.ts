import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { places, searchPlaces, searchTerms, type Place } from '@/lib/campus'
import { isPoint, nearCampus } from '@/lib/geo'
import { rateLimit, requestKey } from '@/lib/rate-limit'

function result(place: Place) {
  return NextResponse.json({
    id: place.id,
    buildingName: place.name,
    coordinates: place.coordinates,
    content: place.notes,
    confidence: place.approximate ? 'approximate' : 'exact',
  })
}

export async function POST(request: Request) {
  if (!rateLimit(requestKey(request, 'search'), 30, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }
  const { query, userLocation } = (await request.json().catch(() => null)) ?? {}
  if (typeof query !== 'string' || query.trim().length < 2 || query.trim().length > 240) {
    return NextResponse.json({ error: 'Enter 2 to 240 characters.' }, { status: 400 })
  }
  if (userLocation != null && (!isPoint(userLocation) || !nearCampus(userLocation))) {
    return NextResponse.json({ error: 'Choose a location near campus.' }, { status: 400 })
  }
  const nearest = /\b(nearest|closest)\b/i.test(query) && userLocation
  const matches = searchPlaces(query, undefined, nearest || undefined)
  if (
    matches.length &&
    (nearest ||
      matches.length === 1 ||
      [matches[0].short, matches[0].name].some((name) => name.toLowerCase() === query.trim().toLowerCase()))
  ) {
    return result(matches[0])
  }
  const options = matches.map(({ id, name }) => ({ id, name }))
  const missing = () => NextResponse.json({ error: 'No matching campus place.', options }, { status: 404 })
  if (matches.length) return NextResponse.json({ content: 'Choose a place.', options, coordinates: null })
  if (!process.env.OPENAI_API_KEY || !searchTerms(query).length) return missing()

  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 10000, maxRetries: 0 })
    const candidates = places.map(({ id, name, departments, features, special_facilities, notes }) => ({
      id,
      name,
      departments,
      features,
      special_facilities,
      notes,
    }))
    const reply = await client.chat.completions.create(
      {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'Select a suitable campus place. Return JSON {"id": string} with one listed id, or {"id": null} if none matches. ' +
              JSON.stringify(candidates),
          },
          { role: 'user', content: query.trim() },
        ],
        response_format: { type: 'json_object' },
      },
      { signal: request.signal },
    )
    const answer = JSON.parse(reply.choices[0].message.content ?? '{}')
    const place = places.find((item) => item.id === answer?.id)
    return place ? result(place) : missing()
  } catch {
    return NextResponse.json({ error: 'Campus assistant unavailable.' }, { status: 502 })
  }
}
