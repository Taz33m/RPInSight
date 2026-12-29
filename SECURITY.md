# Security and privacy

Report concerns privately to the repository owner. Avoid publishing credentials, location data or reproduction steps for unresolved vulnerabilities.

- Keep server credentials in local or hosting environment settings. Only public Mapbox browser tokens belong in `NEXT_PUBLIC_*`. Restrict public tokens to the intended origins and permissions.
- Ordinary searches and distance calculations run locally. The browser asks for location only after a user action. Saved place IDs use browser storage.
- Optional route requests send coordinates to Mapbox. The server validates travel modes and endpoint bounds, omits token-bearing URLs from application errors and returns only the first validated route.
- The optional assistant sends a query and directory context to OpenAI. The application accepts only an existing place ID. Descriptions and coordinates come from the directory.
- In-memory throttling applies per process. On a public deployment configure a trusted forwarding proxy and enforce request limits at the edge.
- The app renders text through React and restricts external directory links to HTTPS. Next.js response headers limit framing and browser permissions.

This is an independent campus guide with approximate pins. Confirm local conditions and use official channels for emergency or accessibility guidance.
