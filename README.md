# RPInSight

**One class ends at noon. The next starts at noon, 363 metres away.**

[Check a QuACS schedule](https://taz33m.github.io/RPInSight/#quacs) · [Plan a walk](https://taz33m.github.io/RPInSight/#walk) · [Explore RPI](https://taz33m.github.io/RPInSight/)

[![A day in QuACS with a five-minute walk from Sage Lab to CII and no break between the two classes](docs/quacs.png)](https://taz33m.github.io/RPInSight/#quacs)

Map and paths © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Phone view](docs/quacs-mobile.png) · [Example schedule and sources](docs/quacs-example.md)

In the [example day](https://taz33m.github.io/RPInSight/#quacs), the walk from Sage Lab to CII runs **5 minutes over**. Tap the next break. The map switches to a 3-minute walk to JEC with **7 minutes left**. The example combines three public Spring 2027 meeting records into a fictional schedule.

## Check your own classes

1. Open **Schedule** in [QuACS](https://quacs.org/) and select **Export .ics**.
2. In [RPInSight](https://taz33m.github.io/RPInSight/#quacs), choose **Import .ics** and open the file. Use the date picker or arrows to switch class days.
3. Tap the time between classes to see that walk. The letters beside each class match the map. Toggle **Avoid stairs** to recalculate every walk that day. On a phone, drag the handle to show more of the map or the schedule.

The calendar stays in memory in this tab. **Clear schedule**, return to the map or reload to discard it. The URL contains no classes, dates or rooms. The [importer](src/lib/quacs-calendar.ts) reads weekly QuACS schedule exports in Troy time, up to 256 KB. Use the original export. Other calendar formats and QuACS course-set JSON are unsupported.

Of 1,600 timed entries in a [Spring 2027 snapshot](docs/quacs-example.md#room-coverage), 1,475 matched a mapped building. A missing room stays on the timeline and blocks both adjacent walks. Check for holidays, cancellations and room changes.

## Plan a walk without a schedule

Choose two places or tap **Walk here** on a place page. Set the time between classes, swap the endpoints or copy a link that reopens the walk. The public map runs in your browser without an account, API key or location permission.

[![Folsom Library to Blitman with mapped stair sections in amber](docs/walk.png)](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&minutes=10)

[The shortest mapped walk](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&minutes=10) from Folsom Library to Blitman covers **505 m in 7 minutes**. Switch to [Avoid stairs](https://taz33m.github.io/RPInSight/#walk?from=folsom&to=blitman&avoid=1&minutes=10) and it takes **18 minutes over 1,285 m**.

## Reading the map

- **A and B** sit on mapped paths near each place. The estimate excludes the distance from those points to the place pins, which can be inside buildings. The panel shows both gaps.
- **Amber stripes** mark continuous sections of mapped stairs. Avoid stairs removes those segments. [Student Union to Commons](https://taz33m.github.io/RPInSight/#walk?from=union&to=commons&avoid=1&minutes=10) shows what happens when the remaining paths do not connect.
- **Walking time** assumes 75 m per minute and rounds up. Allow extra time for hills, street crossings and indoor travel. This independent guide cannot verify entrances, closures or accessibility.

## What the map can measure

The 22 directory places and 10 additional classroom stops make [496 pairs](docs/walks.csv). The [two DCC entries](https://taz33m.github.io/RPInSight/#walk?from=dcc&to=dcc-study) share a path endpoint. The other 495 pairs have a connected walk. In **32 cases**, the endpoints sit within 750 m of each other in a straight line, yet the shortest mapped route takes more than ten minutes.

| After excluding mapped stairs | Pairs |
| --- | ---: |
| Same walking distance | 106 |
| Longer walk | 194 |
| No connected path in this snapshot | 195 |

Of the 194 longer walks, 20 cross the ten-minute threshold. Missing sidewalks or connections can exaggerate a detour. [College Garage to MRC](https://taz33m.github.io/RPInSight/#walk?from=college-garage&to=mrc) is a useful one to check on foot. Its path endpoints are just 106 m apart but the mapped walk is 455 m.

The [walking network](docs/walk-data.md) uses 2,340 segments from the same OpenStreetMap snapshot as the illustration. The [router](src/lib/walk.ts) uses Dijkstra’s algorithm. A [separate Bellman–Ford check](tests/walk.test.ts) verifies distances and reachability for all 2,048 ordered choices, including both stair settings and trips to the same place. These checks establish consistency with the graph. Actual walking times have yet to be measured.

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

Open the [directory](docs/campus.png) or [phone layout](docs/mobile.png). Click Puckman or press **/** to focus search. Press **Enter** to submit or **Shift+Enter** for a new line. **Browse places** opens the full directory. Press **Esc** to return. Select a numbered marker to explore nearby places. **Near me** uses one location reading to sort by straight-line distance. Saved places stay in this browser.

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
