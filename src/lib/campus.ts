import study from '@/data/study_halls.geojson'
import dining from '@/data/dining_halls.geojson'
import lecture from '@/data/lecture_halls.geojson'
import parking from '@/data/parking.geojson'
import atlas from '@/data/atlas.json'
import { meters, reconcile, type Point } from './geo'

const collections = { study, dining, lecture, parking }
export type Category = keyof typeof collections
export const categories = Object.keys(collections) as Category[]
export const titles = { study: 'Study', dining: 'Dining', lecture: 'Lecture', parking: 'Parking' }

export const places = categories.flatMap((category) =>
  collections[category].features.map(({ properties, geometry }) => {
    const footprint = atlas.footprints[properties.id as keyof typeof atlas.footprints]
    const coordinates = reconcile(geometry.coordinates, footprint?.ring)
    return {
      ...properties,
      category,
      coordinates,
      source: footprint?.source,
      adjusted: coordinates !== geometry.coordinates,
      approximate: !footprint,
    }
  }),
)
export type Place = (typeof places)[number]

const keywords = {
  study: 'study halls spaces',
  dining: 'dining halls food meals eat',
  lecture: 'lecture halls academic classes classrooms',
  parking: 'parking park lots',
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const index = places.map((place) => {
  const name = normalize(place.name)
  const short = normalize(place.short)
  const searchable = normalize(
    [
      name,
      short,
      keywords[place.category],
      place.location,
      place.notes,
      place.visitor_parking && 'visitor',
      place.permit_required && 'permit',
      ...(place.departments ?? []),
      ...(place.special_facilities ?? []),
      ...(place.features ?? []),
      ...(place.payment_methods ?? []),
      ...Object.values(place.hours ?? {}).flatMap((hours) =>
        typeof hours === 'string' ? [hours] : Object.keys(hours),
      ),
    ]
      .filter(Boolean)
      .join(' '),
  )
  return { name, short, words: searchable.split(' '), place }
})

const filler = new Set(
  'the at a an is where are i can find me to my on for near nearest closest rpi campus'.split(' '),
)

export function searchTerms(query: string) {
  return normalize(query)
    .split(' ')
    .filter((token) => token && !filler.has(token))
}

/** All terms must match. Name/abbreviation hits sort above incidental mentions. */
export function searchPlaces(query: string, category?: Category, origin?: Point) {
  const text = normalize(query)
  const terms = searchTerms(query)
  if (query.trim() && !terms.length) return []
  const matches = index.filter(
    ({ place, words }) =>
      (!category || place.category === category) &&
      terms.every((term) => words.some((word) => word.startsWith(term))),
  )
  const score = ({ short, name }: (typeof index)[number]) =>
    short === text || name === text ? 0 : name.startsWith(text) ? 1 : name.includes(text) ? 2 : 3
  return matches
    .sort((a, b) =>
      origin
        ? meters(origin, a.place.coordinates) - meters(origin, b.place.coordinates)
        : score(a) - score(b),
    )
    .map((item) => item.place)
}

export function sourceLink(place: Place) {
  const url = place.menu_link || place.website || place.additional_info_link
  if (!url) return
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return parsed.href
  } catch {
    /* Ignore malformed links in the source collection. */
  }
}
