# Campus walking paths

[paths.json](../src/data/paths.json) contains adapted data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The graph and [campus map](map-data.md) use the same Overpass snapshot from 2026-12-28 at 20:36:08 UTC.

## Reading a route

Each line starts and ends at a reviewed path node near the selected place. The distance and time cover only the line. A directory pin can sit inside a building or lot. The app leaves the gap to that pin undrawn. These nodes do not establish entrances, building access or parking permission.

- Both DCC entries share [one node](https://www.openstreetmap.org/node/2872820222) on the footprint.
- The [garage sidewalk](https://www.openstreetmap.org/node/11447481510) lies on the garage side of College Avenue, about 14 m from the building and 62 m from its pin. The [Blitman path](https://www.openstreetmap.org/node/2653417895) ends about 10 m from the building and 52 m from its pin.
- The [ECAV sidewalk](https://www.openstreetmap.org/node/12554914165) is about 33 m from the approximate area pin. The route makes no lot assignment.

All 22 directory entries have a path node. Of 231 unordered place pairs, one shares a node and 230 have a walk. Excluding mapped steps leaves 135 walks. BARH, Commons, North Lot, West Lot and Sage Dining each lose their connections to the other places. The filter only removes segments tagged `highway=steps`. It cannot establish accessibility, slopes, curb conditions, closures or individual gate restrictions.

Gaps in mapped paths can produce detours. College Avenue Garage to Materials Research Center measures about 455 m along the paths, even though the two path nodes are only 106 m apart.

## Auditing the graph

The [extractor](../scripts/walk-graph.mjs) lists the OSM node ID for each place. In the JSON, `anchors` maps each place ID to an index in `nodes`, whose pairs are longitude and latitude. Each undirected edge stores `[fromIndex, toIndex, stepsFlag, osmWayId]`. For example, [way 283420316](https://www.openstreetmap.org/way/283420316) connects the DCC and CII path nodes.

The extractor accepts pedestrian ways with no mapped way-level access restriction. It excludes roads, service aisles, informal paths, pedestrian areas, disused ways, and links with conditional or one-way access. Only consecutive node IDs on a way form an edge. Paths that cross or coincide visually need a shared node ID to connect. The query supplies way geometry without separate node tags.

The campus clip spans 42.726–42.735° N and 73.665–73.688° W. The extractor keeps the network connected to the Union and trims dead ends beyond the selected stops. This snapshot retains 2,115 nodes and 2,324 segments from 696 ways, including 87 stair segments. An audit against the full query found identical shortest distances between stops with both step settings.

## Regenerating

Save the response to [campus.overpass](../scripts/campus.overpass) as described in [the map refresh instructions](map-data.md#refresh-the-local-map). From the repository root, use the same file for both generators.

```sh
node scripts/atlas.mjs /tmp/rpinsight-osm.json
node scripts/walk-graph.mjs /tmp/rpinsight-osm.json
npm test
```

Reusing the saved response reproduces the snapshot. A fresh query can change it. Review moved or disconnected stops, route lengths and stair exclusions before publishing. Generation stops if a selected node disappears or disconnects from the Union.
