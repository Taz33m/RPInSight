# Campus map data

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) supply the base map and building outlines. The snapshot is dated 2026-12-28 20:36:08 UTC. The extracted and adapted data in [atlas.json](../src/data/atlas.json) and [campus.svg](../public/campus.svg), including derived pin positions, are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The SVG contains the projected, styled geometry used by the app.

The campus directory is a separate set of four [GeoJSON point collections](../src/data). The records supply place names, facility notes, hours, permit rules and external links. These descriptions have no live feed. Place IDs back saved lists and share links, so keep IDs stable when editing.

## Checking a pin

The [atlas generator](../scripts/atlas.mjs) maps 21 directory IDs to named buildings or parking areas, including two entries at Darrin Communications Center. The [resolver](../src/lib/geo.ts) keeps each original GeoJSON point inside the matched polygon. If a point falls outside, it uses the center of the polygon’s bounding box only after checking that this replacement is inside. The source files retain the original coordinates. The list, map, search API, nearby calculations, and directions use the same resolved points.

| Adjusted place | Source footprint | Resolved longitude, latitude |
| --- | --- | --- |
| The Commons Dining Hall | [Commons Dining Hall](https://www.openstreetmap.org/way/104737228) | −73.674242, 42.728207 |
| Materials Research Center | [Materials Research Center](https://www.openstreetmap.org/way/104737195) | −73.682796, 42.728480 |
| College Avenue Parking Garage | [Parking Garage on College Avenue](https://www.openstreetmap.org/way/54223459) | −73.681550, 42.727774 |

ECAV parking keeps its original approximate area pin between [Field House D](https://www.openstreetmap.org/way/105212648) and [Field House E](https://www.openstreetmap.org/way/105212658). No lot assignment is inferred. Pin locations do not establish entrances, accessible paths, business hours or permission to park.

## Refresh the local map

Run from the repository root. This optional command requests vector geometry from [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API). The application never runs it. It fetches the current public data, so the output may change.

```sh
curl -fsSG --data-urlencode data@scripts/campus.overpass \
  https://overpass-api.de/api/interpreter -o /tmp/rpinsight-osm.json
node scripts/atlas.mjs /tmp/rpinsight-osm.json
node scripts/walk-graph.mjs /tmp/rpinsight-osm.json
npm run benchmark
npm test
```

Review the source names, polygon changes, adjusted pins and street labels before accepting a new snapshot. The generator projects geometry into Web Mercator, groups paths by feature type and retains selected street labels and campus footprints. Leaflet positions the SVG using the same geographic bounds. The [walking network](walk-data.md) comes from the same response. Review selected path endpoints and changes in [pair distances](walks.csv) separately from the illustration.
