import assert from 'node:assert/strict'
import test from 'node:test'
import atlas from '../src/data/atlas.json'
import { places, searchPlaces, sourceLink } from '../src/lib/campus'
import { inRing, meters, nearCampus, reconcile } from '../src/lib/geo'
import { placeLabels } from '../src/lib/labels'

const ids = (query: string) => searchPlaces(query).map((place) => place.id)

test('all four collections have stable, unique hash identifiers and valid destinations', () => {
  assert.equal(new Set(places.map((p) => p.id)).size, 22)
  assert.equal(places.length, 22)
  for (const place of places) {
    assert.match(place.id, /^[a-z0-9-]+$/)
    assert.ok(nearCampus(place.coordinates))
    assert.equal(ids(place.name)[0], place.id)
    const footprint = atlas.footprints[place.id as keyof typeof atlas.footprints]
    if (place.approximate) {
      assert.equal(place.id, 'ecav')
      continue
    }
    assert.ok(inRing(place.coordinates, footprint.ring), place.id + ' misses its matched footprint')
  }
  assert.deepEqual(
    places.filter((p) => p.adjusted).map((p) => p.id),
    ['commons', 'mrc', 'college-garage'],
  )
  assert.equal(sourceLink({ ...places[0], website: 'javascript:alert(1)' }), undefined)
  assert.throws(
    () =>
      reconcile(
        [0, 0],
        [
          [0, 1],
          [1, 2],
        ],
      ),
    /footprint/,
  )
})

test('rank exact names, use word prefixes, retain distinct destinations at DCC', () => {
  assert.deepEqual(ids('  Dcc '), ['dcc', 'dcc-study'])
  assert.deepEqual(ids('dcc study'), ['dcc-study'])
  assert.deepEqual(ids('archit'), ['greene'])
  assert.deepEqual(ids('Where can I eat?').sort(), ['barh', 'blitman', 'commons', 'sage-dining'])
  assert.deepEqual(ids('visitor parking'), ['academy-lot', 'ecav'])
  assert.deepEqual(ids('silent study'), ['folsom'])
  assert.deepEqual(ids('group study rooms'), ['folsom', 'union'])
  assert.deepEqual(ids('breakfast').sort(), ['barh', 'blitman', 'commons', 'sage-dining'])
  for (const query of ['??!', 'where can I', 'gymnasium']) assert.deepEqual(ids(query), [])
  assert.equal(searchPlaces('', 'lecture').length, 9)
  assert.equal(searchPlaces('study halls').length, 4)
  assert.equal(searchPlaces('dining halls').length, 4)
})

test('sort nearest within the requested category using straight-line distance', () => {
  const origin = places.find((p) => p.id === 'commons')!.coordinates
  assert.equal(searchPlaces('nearest dining', undefined, origin)[0].id, 'commons')
  assert.equal(meters(origin, origin), 0)
  assert.ok(Math.abs(meters([0, 0], [0, 1]) - 111195) < 1)
})

test('overlapping markers group without losing records or moving a point', () => {
  const pins = places.map((place, i) => ({ place, x: 100 + i * 3, y: 100 + i * 10 }))
  const { groups } = placeLabels(pins, { x: 600, y: 450 })
  assert.deepEqual(
    groups.flatMap((g) => g.places),
    places,
  )
  assert.equal(groups[0].x, 100)
  assert.ok(groups[0].places.length > 1)
  assert.ok(groups.every((a, i) => groups.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.y - b.y) >= 41)))
})
