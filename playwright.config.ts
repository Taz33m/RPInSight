import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4212', trace: 'retain-on-failure' },
  webServer: [4212, 4213].map((port) => ({
    command: 'npm run start -- --hostname 127.0.0.1 --port ' + port,
    url: 'http://127.0.0.1:' + port,
    env: {
      NEXT_TELEMETRY_DISABLED: '1',
      OPENAI_API_KEY: port === 4213 ? 'mock-only' : '',
      MAPBOX_TOKEN: port === 4213 ? 'mock-only' : '',
    },
  })),
})
