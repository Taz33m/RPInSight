import assert from 'node:assert/strict'
import test from 'node:test'
import { buildGraph, verifyClassrooms } from '../scripts/walk-graph.mjs'
import atlas from '../src/data/atlas.json'
import classrooms from '../src/data/classrooms.json'
import paths from '../src/data/paths.json'
import { places } from '../src/lib/campus'
import { inRing, meters, type Point } from '../src/lib/geo'

const osm3s = { timestamp_osm_base: '2026-01-01T00:00:00Z' }
const stops = { union: 1, dcc: 3, 'dcc-study': 3 }

function way(id: number, nodes: number[], tags: Record<string, string> = {}) {
  const geometry = nodes.map((n) => ({ lon: -73.68 + n * 0.0001, lat: 42.73 }))
  return { type: 'way', id, nodes, geometry, tags: { highway: 'footway', ...tags } }
}

test('keep original way IDs, flag steps, and trim branches beyond the last stop', () => {
  const elements = [
    way(101, [1, 2]),
    way(102, [2, 3], { highway: 'steps' }),
    way(103, [2, 4, 5]),
    way(104, [6, 7, 8, 6]),
  ]
  const graph = buildGraph({ osm3s, elements }, stops)
  assert.equal(graph.timestamp, osm3s.timestamp_osm_base)
  assert.deepEqual(graph.anchors, { union: 0, dcc: 2, 'dcc-study': 2 })
  assert.deepEqual(graph.edges, [
    [0, 1, 0, 101],
    [1, 2, 1, 102],
  ])
  assert.equal(graph.nodes.length, 3)
})

test('no shortcuts across roads, restricted links, disused ways or pedestrian areas', () => {
  const links: Record<string, string>[] = [
    { highway: 'service', service: 'parking_aisle', foot: 'yes' },
    { highway: 'residential' },
    { highway: 'pedestrian', area: 'yes' },
    { motor_vehicle: 'yes' },
    { access: 'private' },
    { access: 'no', foot: 'yes' },
    { foot: 'no', access: 'yes' },
    { 'foot:conditional': 'no @ (Mo-Fr)' },
    { 'oneway:foot': 'yes' },
    { disused: 'yes' },
    { informal: 'yes' },
  ]
  const elements = [way(10, [1, 2, 3]), ...links.map((tags, i) => way(20 + i, [1, 3], tags))]
  const graph = buildGraph({ osm3s, elements }, stops)
  assert.deepEqual(graph.edges, [
    [0, 1, 0, 10],
    [1, 2, 0, 10],
  ])
})

test('equal coordinates on different OSM nodes and gaps beyond the clip never create joins', () => {
  const a = way(10, [1, 2])
  const b = way(11, [4, 3])
  b.geometry[0] = a.geometry[1]
  const outside = way(12, [2, 5, 4])
  outside.geometry[1].lat = 42.75
  assert.throws(() => buildGraph({ osm3s, elements: [a, b, outside] }, stops), /disconnected.*dcc/)
})

test('classroom pins require the named building and a point inside its footprint', () => {
  const wing = {
    type: 'way',
    id: 12,
    tags: { building: 'university', name: 'Hall' },
    geometry: [
      [0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3], [0, 0],
    ].map(([lon, lat]) => ({ lon, lat })),
  }
  const hall = { id: 'hall', name: 'Hall', coordinates: [0.5, 2], source: 'way/12' }
  verifyClassrooms([wing], [hall])
  assert.throws(() => verifyClassrooms([wing], [{ ...hall, coordinates: [1.5, 1.5] }]), /pin for hall/)
  assert.throws(() => verifyClassrooms([wing], [{ ...hall, name: 'Other' }]), /building for hall/)
  assert.throws(() => verifyClassrooms([], [hall]), /building for hall/)
})

test('additional classroom anchors stay close to their reviewed building pins', () => {
  const directory = new Set(places.map((place) => place.id))
  for (const { id, source, coordinates } of classrooms) {
    assert.ok(!directory.has(id))
    assert.match(source, /^way\/[1-9]\d*$/)
    const anchor = paths.nodes[paths.anchors[id as keyof typeof paths.anchors]] as Point
    assert.ok(meters(coordinates as Point, anchor) < (id === 'asrc' ? 47 : 32), id)
    const label = atlas.landmarks.find((item) => item.source === source)
    if (label) assert.ok(meters(coordinates as Point, [label.lng, label.lat]) < 1, id)
  }
})

// Measure to the edge between vertices, including long straight sides of lots.
function nearFootprint(point: Point, ring: number[][]) {
  if (inRing(point, ring)) return true
  const scale = Math.cos((point[1] * Math.PI) / 180)
  return ring.slice(1).some(([x, y], i) => {
    const [a, b] = ring[i]
    const dx = (x - a) * scale
    const dy = y - b
    const projection = (point[0] - a) * scale * dx + (point[1] - b) * dy
    const t = Math.max(0, Math.min(1, projection / (dx * dx + dy * dy || 1)))
    return meters(point, [a + t * (x - a), b + t * dy]) < 15
  })
}

test('review endpoint offsets when the campus snapshot changes', () => {
  assert.equal(paths.timestamp, atlas.snapshot)
  for (const { id, coordinates } of places) {
    const point = paths.nodes[paths.anchors[id as keyof typeof paths.anchors]] as Point
    const distance = meters(point, coordinates)
    assert.ok(distance < (id === 'college-garage' ? 63 : id === 'blitman' ? 53 : 40), id)
    const footprint = atlas.footprints[id as keyof typeof atlas.footprints]
    if (footprint)
      assert.ok(nearFootprint(point, footprint.ring), id + ' path has moved away from its footprint')
  }
})
