// Run against the JSON response to campus.overpass. This is never part of a
// page request or a build. See docs/map-data.md for provenance and license.
import { readFileSync, writeFileSync } from 'node:fs'

const { elements, osm3s } = JSON.parse(readFileSync(process.argv[2]))
const [south, west, north, east] = readFileSync('scripts/campus.overpass', 'utf8')
  .match(/bbox:([^\]]+)/)[1]
  .split(',')
  .map(Number)
const mercatorY = (lat) => (Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI
const units = 100000
const width = Math.round((east - west) * units)
const height = Math.round((mercatorY(north) - mercatorY(south)) * units)
const point = ({ lon, lat }) => [
  Math.round((lon - west) * units),
  Math.round((mercatorY(north) - mercatorY(lat)) * units),
]
const layers = {
  university: 'fill="#e3eddf"',
  park: 'fill="#cfe6c9"',
  wood: 'fill="#b8d9b4"',
  pitch: 'fill="#b8dcb4" stroke="#edf7e9" stroke-width="2"',
  water: 'fill="#acd9ee"',
  parking: 'fill="#e2e4e3" stroke="#d3d6d4"',
  foot: 'fill="none" stroke="#fffffc" stroke-width="2.7"',
  drive: 'fill="none" stroke="#fefefd" stroke-width="5"',
  road: 'fill="none" stroke="white" stroke-width="12"',
  main: 'fill="none" stroke="white" stroke-width="17"',
  building: 'fill="#d7d7d1" stroke="#c5c7c1" stroke-width="1"',
  campus: 'fill="#d1cac1" stroke="#bdb5a9" stroke-width="1"',
}

function layer(t) {
  if (t.building) return t.building === 'university' || t.building === 'dormitory' ? 'campus' : 'building'
  if (t.highway) {
    if (/^(steps|footway|cycleway|pedestrian|path)$/.test(t.highway)) return 'foot'
    if (/^(service|track)$/.test(t.highway)) return 'drive'
    if (/^(residential|tertiary|unclassified)$/.test(t.highway)) return 'road'
    if (t.highway !== 'corridor') return 'main'
  }
  if (t.amenity === 'university') return 'university'
  if (t.amenity === 'parking') return 'parking'
  if (t.natural === 'water') return 'water'
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood'
  if (t.leisure === 'pitch' || t.leisure === 'track') return 'pitch'
  if (t.leisure || t.landuse || t.natural) return 'park'
}

// Separate stable identifiers let us audit individual source points without
// depending on GeoJSON row order. ECAV identifies an area between two lots.
const footprints = {
  commons: 104737228,
  'sage-dining': 6249058,
  blitman: 79635183,
  barh: 105212646,
  folsom: 104737293,
  'academy-lounge': 104737391,
  'dcc-study': 104737313,
  union: 104737234,
  dcc: 104737313,
  cii: 104737315,
  greene: 104737202,
  walker: 104737164,
  jec: 104737275,
  'sage-lab': 104737177,
  cbis: 104737320,
  mrc: 104737195,
  cogswell: 104737399,
  'academy-lot': 104737232,
  'college-garage': 54223459,
  'north-lot': 288222260,
  'west-lot': 104737288,
}
const footprintData = {}
for (const [id, osmId] of Object.entries(footprints)) {
  const shape = elements.find((item) => item.id === osmId)
  if (!shape?.tags.name) throw Error('Review OSM feature ' + osmId)
  const ring = shape.geometry ?? shape.members[0].geometry
  footprintData[id] = {
    source: shape.type + '/' + osmId,
    name: shape.tags.name,
    ring: ring.map(({ lon, lat }) => [lon, lat]),
  }
}

// Quiet context labels for the walk view. Use a point inside the footprint.
const landmarks = []
const labels = []
const paths = new Map(Object.keys(layers).map((key) => [key, []]))
const same = (a, b) => a.lat === b.lat && a.lon === b.lon
function rings(item) {
  if (item.geometry) return [item.geometry]
  const pieces = item.members.filter((member) => member.geometry).map((member) => member.geometry)
  const result = []
  while (pieces.length) {
    let line = pieces.shift()
    while (!same(line[0], line.at(-1))) {
      const index = pieces.findIndex((part) => same(part[0], line.at(-1)) || same(part.at(-1), line.at(-1)))
      if (index === -1) throw Error('Incomplete multipolygon ' + item.id)
      const [part] = pieces.splice(index, 1)
      line = line.concat((same(part[0], line.at(-1)) ? part : part.reverse()).slice(1))
    }
    result.push(line)
  }
  return result
}

for (const item of elements) {
  const key = layer(item.tags)
  if (!key) continue
  const lines = rings(item)
  let path = ''
  for (const line of lines) {
    const coordinates = line.map(point)
    if (key === 'campus' && item.tags.name && item.type === 'way' && item.tags.name.length <= 26) {
      const ys = line.map((p) => p.lat)
      const lat = (Math.min(...ys) + Math.max(...ys)) / 2
      const crossings = []
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i]
        if ((a.lat > lat) !== (b.lat > lat)) {
          crossings.push(a.lon + ((lat - a.lat) / (b.lat - a.lat)) * (b.lon - a.lon))
        }
      }
      crossings.sort((a, b) => a - b)
      let span = 0, lng
      for (let i = 1; i < crossings.length; i += 2) {
        if (crossings[i] - crossings[i - 1] <= span) continue
        span = crossings[i] - crossings[i - 1]
        lng = (crossings[i - 1] + crossings[i]) / 2
      }
      if (span) landmarks.push({ name: item.tags.name, source: 'way/' + item.id, lng, lat })
    }
    path += 'M' + coordinates.map((p) => p.join(',')).join(' ') + (!item.tags.highway ? 'Z' : '')
    // Use long, nearly straight named street segments for orienting labels.
    if ((key === 'main' || key === 'road') && item.tags.name) {
      // Label the straight section of Sage Avenue and the west section
      // of College Avenue, clear of the dense pins in the quadrangle.
      const start = item.id === 5628183 ? 9 : 0
      const end = item.id === 5629336 ? 6 : line.length - 1
      const a = coordinates[start],
        b = coordinates[end]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (length < 120) continue
      const distance = (p) => Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length
      if (coordinates.slice(start, end + 1).some((p) => distance(p) > 9)) continue
      const angle = (Math.atan((b[1] - a[1]) / (b[0] - a[0])) * 180) / Math.PI
      labels.push({
        name: item.tags.name,
        lng: (line[start].lon + line[end].lon) / 2,
        lat: (line[start].lat + line[end].lat) / 2,
        length: Math.round(length),
        angle: Math.round(angle),
      })
    }
  }
  paths.get(key).push(path)
}

const credit = '© OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright'
const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" stroke-linejoin="round" stroke-linecap="round">`,
  `<desc>${credit}. Snapshot ${osm3s.timestamp_osm_base}</desc>`,
  '<rect width="100%" height="100%" fill="#f2f1ed"/>',
]
for (const [key, group] of paths) {
  if (key === 'road') {
    for (const [id, w] of [
      ['road', 14],
      ['main', 19],
    ]) {
      svg.push(`<path fill="none" stroke="#deded8" stroke-width="${w}" d="${paths.get(id).join('')}"/>`)
    }
  }
  svg.push(`<g ${layers[key]} fill-rule="evenodd">`)
  for (const path of group) svg.push(`<path d="${path}"/>`)
  svg.push('</g>')
}
svg.push('</svg>')
writeFileSync('public/campus.svg', svg.join('\n') + '\n')
const atlas = {
  credit,
  snapshot: osm3s.timestamp_osm_base,
  bounds: [
    [south, west],
    [north, east],
  ],
  labels: labels.sort((a, b) => b.length - a.length),
  landmarks,
  footprints: footprintData,
}
writeFileSync('src/data/atlas.json', JSON.stringify(atlas, null, 2) + '\n')
