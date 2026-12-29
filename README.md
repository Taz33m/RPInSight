# RPInSight

Find a study room, dining hall, lecture building or parking lot at Rensselaer Polytechnic Institute in Troy, NY. The map and all 22 places work locally without an account or API key.

![RPInSight with Puckman, campus search and a map of RPI with labeled places](docs/campus.png)

Map © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Mobile view](docs/mobile.png) · [Map data and corrections](docs/map-data.md)

## Run it

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Try these searches or follow a place link directly.

| Look for | What to try |
| --- | --- |
| `DCC` | Compare [lecture halls](http://localhost:3000/#dcc) and [study areas](http://localhost:3000/#dcc-study) in the same building. |
| `silent study` | Open [Folsom Library](http://localhost:3000/#folsom), check listed hours and save the pin. |
| `visitor parking` | Compare permit requirements, copy a link or open the destination in Google Maps. |

Click Puckman or press **/** to focus search. Press **Enter** to submit or **Shift+Enter** for a new line. **Browse places** opens the full directory. Press **Esc** to return. Select a numbered marker to explore nearby places. **Near me** uses one location reading to sort by straight-line distance. Saved places stay in this browser.

This independent guide covers a subset of campus. Check current schedules, parking signs and entrances before travelling. The [data notes](docs/map-data.md) document three pin corrections and an approximate parking area.

## How it works

- Four [GeoJSON collections](src/data) feed the [shared index](src/lib/campus.ts). Names, abbreviations, departments and amenities are searchable locally.
- [Leaflet](src/components/Map.tsx) renders the bundled campus illustration with pan, zoom, grouped markers and a distance scale. The default view makes no external requests.
- [API routes](src/app/api) support optional directions and suggestions. The assistant selects a directory ID. Only local records supply descriptions and coordinates.

## Optional connections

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
```

The first command runs TypeScript, ESLint, unit and API tests, then a production build. Playwright uses that build on local ports 4212 and 4213. It exercises desktop and mobile layouts, accessibility, keyboard navigation, saved places, location handling and mocked provider responses.

[Security notes](SECURITY.md) · [Related QGIS portfolio](https://github.com/Taz33m/qgis-ai-geospatial-assets)
