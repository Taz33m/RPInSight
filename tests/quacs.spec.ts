import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const example = readFileSync('public/quacs-example.ics', 'utf8')
const file = (text: string) => ({
  name: 'local-calendar.ics',
  mimeType: 'text/calendar',
  buffer: Buffer.from(text),
})

test('QuACS example works across time zones, with date changes and stair avoidance', async ({ browser }) => {
  const context = await browser.newContext({
    timezoneId: 'Asia/Tokyo',
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await page.goto('/')
  await page.getByRole('button', { name: 'QuACS', exact: true }).click()
  await expect(page).toHaveURL(/#quacs$/)
  await expect(page.locator('.walk-path')).toBeVisible()
  await expect(page.locator('.meeting')).toHaveCount(3)
  await expect(page.locator('.meeting').first()).toContainText('10:00 am')
  await expect(page.locator('.transfer').first()).toContainText('5 min over')
  await expect(page.locator('.walk-key')).toContainText('363 m')
  const report = await new AxeBuilder({ page }).analyze()
  expect(report.violations.map((issue) => [issue.id, issue.nodes.map((node) => node.target)])).toEqual([])
  await page.getByLabel('Class date').selectOption('15')
  await expect(page.getByLabel('Class date').locator('option:checked')).toContainText('Apr 28')
  await page.locator('.transfer').last().click()
  await expect(page.locator('.walk-key')).toContainText('156 m')
  await page.getByRole('checkbox', { name: 'Avoid stairs' }).check()
  await expect(page.locator('.walk-key')).toContainText('158 m')
  await expect(page.locator('.walk-stairs')).toHaveCount(0)
  await context.close()
})

test('private calendar import works offline and never publishes a class, location or filename', async ({
  page,
  context,
}) => {
  await page.goto('/#quacs')
  await expect(page.locator('.walk-path')).toBeVisible()
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.method() + ' ' + req.url()))
  await context.setOffline(true)
  const picker = page.getByLabel('QuACS calendar')
  const local = example
    .replace('Topics In Circadian Biology', 'My private course')
    .replace('Russell Sage Laboratory 2701', 'Carnegie Building 110')
  await picker.setInputFiles(file(local))
  await expect(page.getByText('My private course')).toBeVisible()
  await expect(page.locator('.walk-marker').first()).toContainText('Carnegie')
  await page.locator('.transfer').last().click()
  await expect(page.locator('.walk-key')).toContainText('156 m')
  await expect(page).toHaveURL(/\/#quacs$/)
  expect(requests).toEqual([])
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(
    /private course|local-calendar|Carnegie/,
  )
  await page.getByRole('button', { name: 'Clear schedule' }).click()
  await expect(page.locator('.meeting')).toHaveCount(0)
  await expect(page.locator('.walk-path')).toHaveCount(0)
  await context.setOffline(false)
  await page.reload()
  await expect(page.getByText('Example schedule')).toBeVisible()
  await expect(page.getByText('My private course')).toHaveCount(0)
})

test('a missing room or invalid import clears the old path', async ({ page }) => {
  await page.goto('/#quacs')
  await expect(page.locator('.walk-path')).toBeVisible()
  const picker = page.getByLabel('QuACS calendar')
  await picker.setInputFiles(file(example.replace(/LOCATION:Low Center.*\r?\n/, '')))
  await expect(page.locator('.transfer')).toHaveCount(2)
  await expect(page.locator('.meeting').nth(1)).toContainText('Location TBA')
  await expect(page.locator('.walk-path')).toHaveCount(0)
  await expect(page.locator('.transfer').last()).toContainText('Location unknown')
  await picker.setInputFiles(file('BEGIN:VCALENDAR\nEND:VCALENDAR'))
  await expect(page.locator('.quacs').getByRole('alert')).toContainText('Export .ics')
  await expect(page.locator('.meeting')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try example' }).click()
  await expect(page.locator('.walk-path')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'QuACS', exact: true })).toBeVisible()
})

test('drag, tap, and use arrow keys to resize the mobile map without losing the selected walk', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#quacs')
  await expect(page.locator('.walk-path')).toBeVisible()
  const handle = page.locator('.resize')
  const box = (await handle.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 200, { steps: 10 })
  await page.mouse.up()
  await expect(page.locator('.workspace')).toHaveClass(/peek/)
  await handle.click()
  await expect(page.locator('.workspace')).toHaveClass(/normal/)
  await handle.press('ArrowUp')
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: 'Next class day' }).click()
  await expect(page.getByLabel('Class date')).toHaveValue('1')
  await page.getByRole('button', { name: 'Previous class day' }).click()
  await expect(page.getByLabel('Class date')).toHaveValue('0')
  await page.locator('.transfer').last().click()
  await handle.press('ArrowDown')
  await expect(page.locator('.walk-key')).toContainText('156 m')
  await expect(page.locator('.walk-marker .walk-letter').first()).toBeInViewport()
})
