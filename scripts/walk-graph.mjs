// Offline extraction from the same Overpass response as atlas.mjs.
// © OpenStreetMap contributors, ODbL 1.0. See docs/walk-data.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { require as requireTs } from 'tsx/cjs/api'

const { inRing } = requireTs('../src/lib/geo.ts', import.meta.url)

// Reviewed OSM node IDs on pedestrian ways. These are path endpoints for
// routing, not door locations. Never connect an indoor pin to a nearby way.
const stops = {
  'academy-lot': 11447481504,
  'academy-lounge': 4203300651,
  barh: 3115903689,
  blitman: 2653417895,
  cbis: 8872859424,
  cii: 8867005950,
  cogswell: 12567024589,
  'college-garage': 11447481510,
  commons: 1208042861,
  dcc: 2872820222,
  'dcc-study': 2872820222,
  ecav: 12554914165,
  folsom: 12745997532,
  greene: 12567036515,
  jec: 13184386884,
  mrc: 8867005949,
  'north-lot': 8552335017,
  'sage-dining': 2870374443,
  'sage-lab': 1208042566,
  union: 8872844999,
  walker: 12596571652,
  'west-lot': 1208042810,

  // Extra teaching buildings from classrooms.json, separate from the directory.
  'science-center': 13235616012,
  carnegie: 12554896707,
  troy: 12596571639,
  lally: 8867005946,
  'west-hall': 8866962056,
  pittsburgh: 12554896708,
  ricketts: 12596571636,
  'amos-eaton': 12554896705,
  vcc: 12745997521,
  asrc: 1208043463,
}

const pedestrian = new Set(['footway', 'pedestrian', 'path', 'steps'])
const allowed = new Set([undefined, 'yes', 'designated', 'public', 'permissive'])

function walkable(tags) {
  if (!pedestrian.has(tags.highway) || !allowed.has(tags.access) || !allowed.has(tags.foot)) return false
  if (tags.motor_vehicle === 'yes' || tags.service || tags.area === 'yes') return false
  if (tags.informal === 'yes' || tags.disused === 'yes' || tags.indoor === 'yes' || tags.construction)
    return false
  // The graph is undirected and cannot enforce conditional or one-way access.
  if (Object.keys(tags).some((key) => /^(access|foot):/.test(key))) return false
  return [tags.oneway, tags['oneway:foot']].every((value) => !value || value === 'no')
}

function inCampus({ lon, lat }) {
  return lon >= -73.688 && lon <= -73.665 && lat >= 42.726 && lat <= 42.735
}

// Check the curated pins against the original building outlines without
// duplicating those outlines in the app or adding them to the directory.
export function verifyClassrooms(elements, classrooms) {
  const buildings = new Map(
    elements.filter((w) => w.type === 'way' && w.tags.building).map((w) => ['way/' + w.id, w]),
  )
  for (const { id, name, coordinates, source } of classrooms) {
    const building = buildings.get(source)
    if (building?.tags.name?.toLowerCase() !== name.toLowerCase()) throw Error('Review building for ' + id)
    const ring = building.geometry.map(({ lon, lat }) => [lon, lat])
    if (!inRing(coordinates, ring)) throw Error('Review classroom pin for ' + id)
  }
}

export function buildGraph({ osm3s, elements }, requested) {
  const timestamp = osm3s.timestamp_osm_base
  const points = new Map()
  const neighbors = new Map()
  const segments = []
  for (const { type, id, tags, geometry, nodes } of elements) {
    if (type !== 'way' || !walkable(tags)) continue
    if (nodes.length !== geometry.length) throw Error('Incomplete geometry for way ' + id)
    for (let i = 0; i < nodes.length; i++) {
      const point = geometry[i]
      if (!inCampus(point)) continue
      const node = nodes[i]
      points.set(node, [point.lon, point.lat])
      if (!neighbors.has(node)) neighbors.set(node, new Set())
      // Only consecutive IDs on the same way are linked, even at the clip boundary.
      if (i === 0 || !inCampus(geometry[i - 1])) continue
      const previous = nodes[i - 1]
      neighbors.get(previous).add(node)
      neighbors.get(node).add(previous)
      segments.push([previous, node, Number(tags.highway === 'steps'), id])
    }
  }

  // Preserve the component containing the Union. Refuse stale selections
  // instead of silently moving a stop to the far side of a street.
  const keep = new Set([requested.union])
  for (const id of keep) {
    for (const neighbor of neighbors.get(id) ?? []) keep.add(neighbor)
  }
  for (const [place, id] of Object.entries(requested)) {
    if (!neighbors.has(id) || !keep.has(id)) throw Error('Review disconnected path node for ' + place)
  }

  // Removing unused dead ends cannot shorten or break a path between stops.
  const ends = new Set(Object.values(requested))
  const leaves = [...keep].filter((id) => neighbors.get(id).size === 1)
  for (const id of leaves) {
    if (ends.has(id)) continue
    keep.delete(id)
    for (const other of neighbors.get(id)) {
      const links = neighbors.get(other)
      links.delete(id)
      if (links.size === 1) leaves.push(other)
    }
  }

  const ids = [...keep].sort((a, b) => a - b)
  const index = new Map(ids.map((id, i) => [id, i]))
  const nodes = ids.map((id) => points.get(id))
  const edges = segments
    .filter(([a, b]) => keep.has(a) && keep.has(b))
    .map(([a, b, steps, way]) => [index.get(a), index.get(b), steps, way])
  const anchors = Object.fromEntries(Object.entries(requested).map(([place, id]) => [place, index.get(id)]))
  return { timestamp, nodes, edges, anchors }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  verifyClassrooms(data.elements, JSON.parse(readFileSync('src/data/classrooms.json', 'utf8')))
  const graph = buildGraph(data, stops)
  const atlas = JSON.parse(readFileSync('src/data/atlas.json', 'utf8'))
  if (graph.timestamp !== atlas.snapshot) throw Error('Regenerate the atlas from the same OSM response first')
  writeFileSync('src/data/paths.json', JSON.stringify(graph) + '\n')
  console.log(
    graph.nodes.length,
    'nodes,',
    graph.edges.length,
    'segments,',
    Object.keys(graph.anchors).length,
    'stops',
  )
}
