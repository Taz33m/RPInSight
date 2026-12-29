import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function openCampus(page: Page, url = '/') {
  await page.goto(url)
  await expect(page.locator('.pin').first()).toBeVisible()
  await expect(page.locator('.leaflet-image-layer')).toHaveJSProperty('complete', true)
}

async function checkAxe(page: Page) {
  const report = await new AxeBuilder({ page }).analyze()
  expect(report.violations.map((issue) => [issue.id, issue.nodes.map((node) => node.target)])).toEqual([])
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [320, 568],
]) {
  test(`offline directory and marker visibility at ${width}px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === '127.0.0.1') return route.continue()
      errors.push(url.hostname)
      return route.abort()
    })
    await page.setViewportSize({ width, height })
    await openCampus(page)
    const logo = page.getByAltText('RPI Logo')
    const avatar = page.getByAltText('Campus search assistant')
    await expect(logo).toHaveAttribute('src', /logov1\.png/)
    await expect(avatar).toHaveAttribute('src', /STANDARD\.png/)
    await expect(page.getByText('Campus Data QA')).toBeVisible()
    await expect(page.locator('footer')).toContainText('Troy, NY 12180')
    const sidebar = await page.locator('aside').boundingBox()
    if (width === 1440) expect(sidebar?.width).toBe(width / 4)
    expect(await page.locator('footer').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBeTruthy()
    expect(
      await page.locator('.leaflet-image-layer').evaluate((node) => (node as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if (width < 800) {
      const count = await page.locator('.pin').evaluateAll((pins) =>
        pins.reduce((sum, pin) => {
          const r = pin.getBoundingClientRect()
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          if (!pin.contains(top)) throw Error('Marker covered at ' + pin.getAttribute('aria-label'))
          return sum + (Number(pin.querySelector('.marker')!.textContent) || 1)
        }, 0),
      )
      expect(count).toEqual(22)
    }
    await checkAxe(page)
    await page.getByRole('button', { name: 'Browse places' }).click()
    await expect(page.locator('.row')).toHaveCount(22)
    await checkAxe(page)
    await page.getByRole('button', { name: 'Dining', exact: true }).click()
    await expect(page.locator('.row')).toHaveCount(4)
    await page.locator('.row').first().click()
    await expect(page.getByRole('heading', { name: 'Listed hours' })).toBeAttached()
    await expect(page.locator('.detail-content')).toContainText('Continental breakfast')
    await expect(page.getByRole('link', { name: 'Google Maps' })).toHaveAttribute(
      'href',
      /destination=42\.728207,-73\.674242/,
    )
    await checkAxe(page)
    expect(errors).toEqual([])
  })
}

test('keyboard search, result focus, storage and URL restore work together', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openCampus(page)
  const search = page.getByRole('textbox', { name: 'Search campus' })
  await page.keyboard.press('/')
  await expect(search).toBeFocused()
  await search.fill('visitor parking')
  await expect(page.locator('.row')).toHaveCount(2)
  await search.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#academy-lot$/)
  await page.getByRole('button', { name: 'Save place' }).click()
  await page.getByRole('button', { name: 'Copy link' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toEqual(page.url())
  await page.keyboard.press('Escape')
  await expect(page.locator('.row').first()).toBeFocused()
  await expect(search).toHaveValue('visitor parking')
  await page.getByRole('button', { name: 'Saved 1' }).click()
  await expect(page.locator('.row')).toHaveCount(1)
  await page.locator('.row').click()
  await page.getByRole('button', { name: 'Back to places' }).click()
  await expect(page.locator('.row')).toBeFocused()
  await page.reload()
  await page.getByRole('button', { name: 'Saved 1' }).click()
  await expect(page.locator('.row')).toHaveCount(1)
  await page.locator('.row').click()
  await page.getByRole('button', { name: 'Remove from saved' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('No saved places yet')).toBeVisible()
  await page.getByRole('button', { name: 'View all places' }).click()
  await expect(page.locator('.row')).toHaveCount(22)
})

test('cluster choice, deep link, stale query recovery and map controls', async ({ page }) => {
  await openCampus(page)
  await page.locator('.pin.cluster').filter({ hasText: 'DCC' }).click()
  await page.getByRole('button', { name: 'DCC Study Study' }).click()
  await expect(page).toHaveURL(/#dcc-study$/)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Study Areas')
  await page.getByRole('button', { name: 'Back to places' }).click()
  const scale = page.locator('.leaflet-control-scale-line')
  const initial = await scale.innerText()
  await page.getByRole('button', { name: 'Fit all places' }).click()
  await expect(scale).not.toHaveText(initial)
  await page.getByRole('button', { name: 'Recenter map' }).click()
  await expect(scale).toHaveText(initial)
  const search = page.getByRole('textbox')
  await search.fill('none-here')
  await expect(page.getByText('No places found')).toBeVisible()
  await expect(page.locator('.pin')).toHaveCount(0)
  await search.fill('quiet study')
  await search.press('Enter')
  await expect(page).toHaveURL(/#academy-lounge$/)
})

test('Near me is opt-in and uses straight-line distance with clear and out-of-area recovery', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ longitude: -73.674242, latitude: 42.728207 })
  await openCampus(page)
  await page.getByRole('button', { name: 'Near me' }).click()
  await expect(page.locator('.row').first()).toContainText('The Commons Dining Hall')
  await expect(page.locator('.row').first()).toContainText('0 m')
  await page.getByRole('button', { name: 'Clear location' }).click()
  await context.setGeolocation({ longitude: 0, latitude: 0 })
  await page.getByRole('button', { name: 'Near me' }).click()
  await expect(page.locator('.notice')).toContainText('outside this map')
})

test('explicit provider actions handle failure and render validated mock data', async ({ page }) => {
  await page.route('**/api/search', (route) => route.fulfill({ json: { id: 'folsom' } }))
  await page.route('**/api/directions', (route) => {
    const { origin, destination, mode } = route.request().postDataJSON()
    if (mode === 'walking') return route.fulfill({ status: 502, json: {} })
    return route.fulfill({
      json: {
        routes: [
          {
            geometry: { type: 'LineString', coordinates: [origin, destination] },
            distance: 145,
            duration: 57,
          },
        ],
      },
    })
  })
  await openCampus(page, 'http://127.0.0.1:4213/')
  await page.getByRole('textbox').fill('somewhere for a reading break')
  await page.getByRole('button', { name: 'Ask OpenAI to suggest a place' }).click()
  await expect(page).toHaveURL(/#folsom$/)
  await page.getByRole('combobox', { name: 'Starting point' }).selectOption('union')
  await page.getByRole('button', { name: 'Get route' }).click()
  await expect(page.getByText('No route available.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Bike' }).click()
  await expect(page.getByRole('button', { name: 'Bike' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Get route' }).click()
  await expect(page.getByText('145 m · 1 min via Mapbox')).toBeVisible()
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear route' }).click()
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(0)
})

test('Puckman focuses search, reacts to matches, and opens the assistant answer', async ({ page }) => {
  await openCampus(page)
  const search = page.getByPlaceholder('Find any campus location...')
  const avatar = page.getByAltText('Campus search assistant')
  await page.getByRole('button', { name: 'Focus campus search' }).click()
  await expect(search).toBeFocused()
  await search.fill('no such place')
  await expect(avatar).toHaveAttribute('src', /CONFUSED\.png/)
  await search.fill('Folsom')
  await expect(avatar).toHaveAttribute('src', /IDEA\.png/)
  await search.press('Shift+Enter')
  await search.pressSequentially('Library')
  await expect(search).toHaveValue('Folsom\nLibrary')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/#folsom$/)
  await expect(avatar).toHaveAttribute('src', /HAPPY\.png/)
  await expect(page.locator('.assistant-reply')).toContainText('Campus assistant')
  await page.getByRole('button', { name: 'RPInSight home' }).click()
  await expect(page.getByText('Campus Data QA')).toBeVisible()
  await expect(search).toHaveValue('')
  await expect(avatar).toHaveAttribute('src', /STANDARD\.png/)
})

test('marker clicks show the campus popup and preserve the place after dismissing it', async ({ page }) => {
  await openCampus(page)
  await page.getByRole('button', { name: 'Open Folsom Library' }).click()
  await expect(page.locator('.map-preview')).toContainText('Folsom Library')
  await checkAxe(page)
  await page.getByRole('button', { name: 'Close map information' }).click()
  await expect(page.locator('.map-preview')).toHaveCount(0)
  await expect(page).toHaveURL(/#folsom$/)
})
