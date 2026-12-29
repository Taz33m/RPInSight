import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'

const live = process.argv[2]
const site = new URL(live || 'https://taz33m.github.io/RPInSight/')
if (!site.pathname.endsWith('/')) site.pathname += '/'
const output = resolve(import.meta.dirname, '../out')
const files = live ? null : new Set(readdirSync(output, { recursive: true }))
if (files) {
  expect(files.has('.nojekyll')).toBe(true)
  expect(files.has('api')).toBe(false)
  const providers = /\/api\/(search|directions)|api\.mapbox\.com|OPENAI_API_KEY/
  for (const file of files) {
    if (file.endsWith('.js')) {
      expect(providers.test(readFileSync(join(output, file), 'utf8')), file).toBe(false)
    }
  }
}

const browser = await chromium.launch()
try {
  const context = await browser.newContext({
    permissions: ['geolocation'],
    geolocation: { longitude: -73.674242, latitude: 42.728207 },
    serviceWorkers: 'block',
  })
  const errors = []
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
  })

  // Exercise the exact project prefix offline. A CLI URL instead tests a deployed copy.
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const file = url.pathname.slice(site.pathname.length) || 'index.html'
    if (
      !url.href.startsWith(site.href) ||
      request.method() !== 'GET' ||
      file.startsWith('api/') ||
      (files && !files.has(file))
    ) {
      errors.push(`Unexpected request ${request.method()} ${url}`)
      return route.abort()
    }
    return files ? route.fulfill({ path: join(output, file) }) : route.continue()
  })

  await page.goto(site.href)
  await expect(page.locator('.pin').first()).toBeVisible()
  for (const image of [
    page.locator('.leaflet-image-layer'),
    page.getByAltText('RPI Logo'),
    page.getByAltText('Campus search assistant'),
  ]) {
    await expect.poll(() => image.evaluate((node) => node.naturalWidth)).toBeGreaterThan(0)
  }
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', site.pathname + 'favicon.ico')
  const interLoaded = await page.evaluate(async () => {
    await document.fonts.ready
    return Array.from(document.fonts).some(
      (font) => font.family.includes('Inter') && font.status === 'loaded',
    )
  })
  expect(interLoaded).toBe(true)

  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Near me').click()
  await expect(page.locator('.row').first()).toContainText('The Commons Dining Hall')
  await expect(page.locator('.row').first()).toContainText('0 m')
  await button('Clear location').click()

  const search = page.getByRole('textbox', { name: 'Search campus' })
  await search.fill('unmatched xxx')
  await expect(page.getByText('No places found')).toBeVisible()
  await expect(page.getByText(/OpenAI|Mapbox/)).toHaveCount(0)
  await search.fill('Folsom')
  await search.press('Enter')
  await expect(page).toHaveURL(site.href + '#folsom')
  await expect(page.getByText(/OpenAI|Mapbox/)).toHaveCount(0)
  await button('Save place').click()
  await page.reload()
  await expect(button('Remove from saved')).toBeVisible()
  await button('Back to places').click()
  await button('Saved 1').click()
  await expect(page.locator('.row')).toHaveCount(1)
  await expect(page.locator('.row')).toContainText('Folsom Library')

  // A fresh document must reconstruct the whole walk from its shared URL.
  await page.goto('about:blank')
  await page.goto(site.href + '#walk?from=folsom&to=union&minutes=10')
  await expect(page.locator('.walk-path').first()).toBeVisible()
  await expect(page.locator('.walk-marker')).toHaveCount(2)
  await expect(page.getByText(/OpenAI|Mapbox/)).toHaveCount(0)
  await page.goto(site.href + '#quacs')
  await expect(page.locator('.transfer').first()).toContainText('5 min over')
  await page.locator('.transfer').last().click()
  await expect(page.locator('.walk-key')).toContainText('156 m')
  await page.getByRole('checkbox', { name: 'Avoid stairs' }).check()
  await expect(page.locator('.walk-key')).toContainText('158 m')
  await page.getByRole('button', { name: 'Clear schedule' }).click()
  await expect(page.locator('.walk-path')).toHaveCount(0)
  expect(errors).toEqual([])
  console.log(`Passed ${live ? site.href : 'offline export under ' + site.pathname}`)
} finally {
  await browser.close()
}
