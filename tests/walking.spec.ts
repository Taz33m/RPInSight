import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [320, 568],
]) {
  test('compare and reopen a walk at ' + width + 'px', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width, height })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await expect(page.locator('.pin').first()).toBeVisible()
    await page.getByRole('button', { name: 'Plan a walk' }).click()
    await page.getByRole('button', { name: /Try Folsom/ }).click()
    const path = page.locator('.walk-path')
    const options = page.locator('.walk-options')
    await expect(path).toBeVisible()
    await expect(options).toContainText('7 min505 m')
    await expect(options).toContainText('18 min1,285 m')
    await expect(page.locator('.walk-result')).toContainText('3 min left')
    await expect(page.locator('.walk-result')).toContainText('52 m')
    await expect(page.locator('.walk-stairs')).toHaveCount(12)
    await expect(page.locator('.pin')).toHaveCount(0)
    await expect(page.locator('.walk-marker .walk-letter')).toHaveCount(2)
    for (const marker of await page.locator('.walk-marker span').all()) await expect(marker).toBeInViewport()
    const report = await new AxeBuilder({ page }).analyze()
    expect(report.violations.map((issue) => [issue.id, issue.nodes.map((node) => node.target)])).toEqual([])
    const line = await path.getAttribute('d')
    await page.getByRole('button', { name: /Avoid stairs/ }).click()
    await expect(path).not.toHaveAttribute('d', line!)
    await expect(page.locator('.walk-stairs')).toHaveCount(0)
    await expect(page.locator('.walk-result')).toContainText('8 min over')
    await page.getByLabel('Time between classes').selectOption('20')
    await expect(page.locator('.walk-result')).toContainText('2 min left')
    await page.getByRole('button', { name: 'Swap places' }).click()
    await expect(page).toHaveURL(/#walk\?from=blitman&to=folsom&avoid=1&minutes=20$/)
    await page.getByRole('button', { name: 'Copy walk link' }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toEqual(page.url())
    await page.reload()
    await expect(path).toBeVisible()
    await expect(page.getByLabel('Walk from')).toHaveValue('blitman')
    await expect(page.getByLabel('Walk to')).toHaveValue('folsom')
    await expect(page.getByRole('button', { name: /Avoid stairs/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.walk-result')).toContainText('2 min left')
    await page.keyboard.press('/')
    await expect(page.getByRole('textbox', { name: 'Search campus' })).toBeFocused()
    await expect(path).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

test('missing paths and a shared endpoint never display a previous route', async ({ page }) => {
  await page.goto('/#union')
  await page.getByRole('button', { name: 'Walk here' }).click()
  await expect(page.getByLabel('Walk to')).toHaveValue('union')
  await page.getByLabel('Walk from').selectOption('commons')
  await expect(page.locator('.walk-path')).toBeVisible()
  await page.getByRole('button', { name: /Avoid stairs/ }).click()
  await expect(page.locator('.walk-result')).toContainText('No connected path')
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(0)
  await page.getByLabel('Walk from').selectOption('dcc')
  await page.getByLabel('Walk to').selectOption('dcc-study')
  await expect(page.locator('.walk-result')).toContainText('same path endpoint')
  await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Student Union')
})

test('select endpoints on the map and clear the plan', async ({ page }) => {
  await page.goto('/#walk')
  await page.getByRole('button', { name: /Folsom Library, VCC/ }).click()
  await page.getByRole('button', { name: 'Folsom Library Study' }).click()
  await page.getByRole('button', { name: /Choose Student Union/ }).click()
  await expect(page.locator('.walk-path')).toBeVisible()
  await expect(page).toHaveURL(/#walk\?from=folsom&to=union&minutes=10$/)
  await page.getByRole('button', { name: 'Clear walk' }).click()
  await expect(page.locator('.walk-marker')).toHaveCount(0)
  await expect(page.getByLabel('Walk from')).toHaveValue('')
  await expect(page.getByLabel('Walk to')).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Browse places' })).toBeVisible()
})

test('narrow map keeps walk labels clear of controls, attribution and both endpoints', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  for (const trip of ['folsom&to=academy-lounge', 'folsom&to=dcc-study', 'academy-lounge&to=cbis&avoid=1']) {
    await page.goto('/#walk?from=' + trip)
    await expect(page.locator('.walk-path')).toBeVisible()
    await expect(page.locator('.walk-letter.to').last()).toBeInViewport()
    const overlaps = await page.evaluate(() => {
      const targets = document.querySelectorAll(
        '.walk-marker span, .map-buttons, .osm, .leaflet-control-scale-line',
      )
      return Array.from(document.querySelectorAll('.walk-label')).some((label) => {
        const a = label.getBoundingClientRect()
        return Array.from(targets).some((target) => {
          const b = target.getBoundingClientRect()
          return (
            target !== label && a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left
          )
        })
      })
    })
    expect(overlaps).toBe(false)
  }
})

test('a short phone keeps endpoints visible with the sheet expanded and on long detours', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#walk?from=folsom&to=blitman&avoid=1')
  await expect(page.locator('.walk-path')).toBeVisible()
  await page.locator('.resize').click()
  await expect(page.locator('.workspace')).toHaveClass(/expanded/)
  for (const marker of await page.locator('.walk-marker .walk-letter').all()) {
    await expect(marker).toBeInViewport({ ratio: 1 })
  }
  await page.locator('.resize').click()
  await page.getByLabel('Walk from').selectOption('blitman')
  await page.getByLabel('Walk to').selectOption('ecav')
  await expect(page.locator('.walk-marker .to')).toBeInViewport({ ratio: 1 })
  const button = (await page.locator('.map-buttons').boundingBox())!
  const endpoint = (await page.locator('.walk-marker .to').boundingBox())!
  expect(endpoint.x + endpoint.width).toBeLessThan(button.x - 4)
})
