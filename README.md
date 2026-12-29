# RPInSight

**Ten minutes between classes at RPI. Which way would you walk?**

[Open the campus map](https://taz33m.github.io/RPInSight/) · [Try Folsom Library to Blitman](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&minutes=10) · [Compare all 231 pairs](docs/walks.csv)

[![RPInSight showing a 505 m walk from Folsom Library to Blitman with stair sections highlighted in amber](docs/walk.png)](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&minutes=10)

Map and paths © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Directory](docs/campus.png) · [Phone view](docs/mobile.png)

The shortest mapped walk from Folsom Library to Blitman covers **505 m in 7 minutes**. Switch to [Avoid stairs](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&avoid=1&minutes=10) and the route goes south around the hill. It takes **18 minutes over 1,285 m**.

Choose **Plan a walk** and tap two pins, or open a place and select **Walk here**. Change the time between classes, swap the endpoints or copy a link that reopens the same walk. The public map runs in your browser. You can plan a walk without sharing your location or using an API key.

## Reading the map

- **A and B** sit on mapped paths near each place. The estimate excludes the distance from those points to the place pins, which can be inside buildings. The panel shows both gaps.
- **Amber stripes** mark continuous sections of mapped stairs. Avoid stairs removes those segments. [Student Union to Commons](https://taz33m.github.io/RPInSight/#walk?from=union&to=commons&avoid=1&minutes=10) shows what happens when the remaining paths do not connect.
- **Walking time** assumes 75 m per minute and rounds up. Allow extra time for hills, street crossings and indoor travel. This independent guide cannot verify entrances, closures or accessibility.

## What the map can measure

Across 22 places, there are 231 pairs. The [two DCC entries](https://taz33m.github.io/RPInSight/#walk?from=dcc&to=dcc-study) share a path endpoint. The other 230 pairs have a connected walk. In **22 cases**, the endpoints sit within 750 m of each other in a straight line, yet the shortest mapped route takes more than ten minutes.

| After excluding mapped stairs | Pairs |
| --- | ---: |
| Same walking distance | 51 |
| Longer walk | 84 |
| No connected path in this snapshot | 95 |

Of the 84 longer walks, 12 cross the ten-minute threshold. Missing sidewalks or connections can exaggerate a detour. [College Garage to MRC](https://taz33m.github.io/RPInSight/#walk?from=college-garage&to=mrc) is a useful one to check on foot. Its path endpoints are just 106 m apart but the mapped walk is 455 m.

The [walking network](docs/walk-data.md) uses 2,324 segments from the same OpenStreetMap snapshot as the illustration. The [router](src/lib/walk.ts) uses Dijkstra’s algorithm. A [separate Bellman–Ford check](tests/walk.test.ts) verifies distances and reachability for all 968 ordered choices, including both stair settings and trips to the same place. These checks establish consistency with the graph. Actual walking times have yet to be measured.

## Run it

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Try these searches or follow a place link directly.

| Look for | What to try |
| --- | --- |
| `DCC` | Compare [lecture halls](https://taz33m.github.io/RPInSight/#dcc) and [study areas](https://taz33m.github.io/RPInSight/#dcc-study) in the same building. |
| `silent study` | Open [Folsom Library](https://taz33m.github.io/RPInSight/#folsom), check listed hours and save the pin. |
| `visitor parking` | Compare permit requirements, copy a link or open the destination in Google Maps. |

Click Puckman or press **/** to focus search. Press **Enter** to submit or **Shift+Enter** for a new line. **Browse places** opens the full directory. Press **Esc** to return. Select a numbered marker to explore nearby places. **Near me** uses one location reading to sort by straight-line distance. Saved places stay in this browser.

This independent guide covers a subset of campus. Check current schedules, parking signs and entrances before travelling. The [data notes](docs/map-data.md) document three pin corrections and an approximate parking area.

## How it works

- Four [GeoJSON collections](src/data) feed the [shared index](src/lib/campus.ts). Names, abbreviations, departments and amenities are searchable locally.
- [Leaflet](src/components/Map.tsx) renders the bundled campus illustration with pan, zoom, grouped markers and a distance scale. The default view makes no external requests.
- [API routes](src/app/api) support optional directions and suggestions. The assistant selects a directory ID. Only local records supply descriptions and coordinates.

## Optional connections

These options apply to the Next.js server. The Pages build excludes provider integrations and API routes.

Copy `.env.example` to `.env.local` and fill only the settings you need. Restart the dev server after changes. Public settings are embedded at build time.

| Setting | Used when |
| --- | --- |
| `MAPBOX_TOKEN` | **Get route** sends a starting point, destination and travel mode to Mapbox. Use a campus place or your location. |
| `NEXT_PUBLIC_MAPBOX_TOKEN` and optional `NEXT_PUBLIC_MAPBOX_STYLE_URL` | **Mapbox** loads a live map layer. Use a public browser token. It also serves as the routing fallback if the server token is absent. |
| `NEXT_PUBLIC_CAMPUS_CENTER_LNG` and `NEXT_PUBLIC_CAMPUS_CENTER_LAT` | Adjust the desktop map center within the extract. |
| `OPENAI_API_KEY` and optional `OPENAI_MODEL` | **Ask OpenAI** sends an unmatched query and directory context for a suggestion. The default model is `gpt-4o-mini`. |

## Verify

```sh
npm run check
npx playwright install chromium
npm run test:e2e
npm run benchmark -- --check
npm run build:pages
npm run test:pages
```

The first command runs TypeScript, ESLint, unit and API tests, then a production build. Playwright uses that build on local ports 4212 and 4213. It exercises desktop and mobile layouts, accessibility, keyboard navigation, saved places, location handling and mocked provider responses.

The benchmark compares every pair with the [committed CSV](docs/walks.csv). Run `npm run benchmark` to regenerate it after reviewing a data change. The Pages check serves the exported files under `/RPInSight/` and rejects unexpected requests. To check the deployed site, run `npm run test:pages -- https://taz33m.github.io/RPInSight/`.

Found a missing link? [Report the two places](https://github.com/Taz33m/RPInSight/issues/new), the stair setting and the segment that looks wrong. A public map reference helps. Please leave personal location histories out of the report.

[Security notes](SECURITY.md) · [Related QGIS portfolio](https://github.com/Taz33m/qgis-ai-geospatial-assets)
