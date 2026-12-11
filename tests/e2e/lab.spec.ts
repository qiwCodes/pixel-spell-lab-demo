import { expect, test, type Page } from '@playwright/test'
import { RUNES, type Rune } from '../../src/runes'
import { strokeFor } from '../unit/fixtures'

async function draw(page: Page, rune: Rune, variation: number, reverse = false) {
  const box = (await page.locator('#pad').boundingBox())!
  const points = strokeFor(rune, variation)
  if (reverse) points.reverse()
  const move = ({ x, y }: (typeof points)[number]) => page.mouse.move(box.x + box.width * x, box.y + box.height * y)
  await move(points[0])
  await page.mouse.down()
  for (const point of points.slice(1)) await move(point)
  await page.mouse.up()
}

test('synthetic mouse training, three casts, fresh evaluation and reset', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const status = page.locator('#lab-status')
  const count = page.locator('#cast-count')
  const label = page.locator('#rune-label')
  const preview = page.getByRole('button', { name: 'Preview FX · Sprout' })
  await expect(page.getByRole('button', { name: 'Cast', exact: true })).toBeDisabled()
  await preview.click()
  await expect(page.locator('#spell-badge')).toHaveText('Preview / Sprout')
  await expect(count).toHaveText('ร่ายสำเร็จ 0')

  for (const { id } of RUNES) {
    await label.selectOption(id)
    for (let i = 0; i < 5; i++) await draw(page, id, i)
  }
  await page.locator('#fit').click()
  await expect(page.locator('#report')).toBeHidden()
  for (const { id, name } of RUNES) {
    await draw(page, id, 6, true)
    await expect(page.locator('#spell-badge')).toHaveText(`Cast / ${name}`)
  }
  await expect(count).toHaveText('ร่ายสำเร็จ 3')
  await page.locator('#pad').click()
  await expect(status).toHaveText('ยังไม่แน่ใจ ลองวาดอีกครั้ง')
  await expect(count).toHaveText('ร่ายสำเร็จ 3')
  const box = (await page.locator('#pad').boundingBox())!
  const centerX = box.x + box.width / 2
  const centerY = box.y + box.height / 2
  await page.mouse.move(centerX, centerY)
  await page.mouse.down()
  for (let i = 0; i < 40; i++) {
    await page.mouse.move(centerX + 24 * Math.sin(i * 2.3), centerY + 18 * Math.cos(i * 3.1))
  }
  await page.mouse.up()
  await expect(status).toHaveText('ยังไม่แน่ใจ ลองวาดอีกครั้ง')
  await expect(count).toHaveText('ร่ายสำเร็จ 3')

  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.locator('#evaluate')).toBeDisabled()
  for (const { id } of RUNES) {
    await label.selectOption(id)
    for (let i = 7; i < 9; i++) await draw(page, id, i, i === 7)
  }
  await page.locator('#evaluate').click()
  await expect(status).toHaveText('ทดสอบ 6 เส้น · ถูก 6 · ผิด 0')
  await expect(page.locator('#report table')).toBeVisible()

  await page.getByRole('button', { name: 'Train', exact: true }).click()
  await page.locator('#undo').click()
  await expect(page.locator('#model-indicator')).toHaveText('ต้องเทรนใหม่')
  await expect(page.getByRole('button', { name: 'Cast', exact: true })).toBeDisabled()
  await label.selectOption('fireflies')
  await draw(page, 'fireflies', 12)
  await page.locator('#fit').click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await expect(page.locator('#evaluate')).toBeDisabled()
  await expect(page.locator('#test-total')).toHaveText('0/6')
  await page.locator('#reset').click()
  await expect(page.locator('#train-total')).toHaveText('0/15')
  await expect(count).toHaveText('ร่ายสำเร็จ 0')
  expect(errors).toEqual([])
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`keyboard access and no horizontal overflow at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Pixel Spell Lab' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Sprout · วงกลม' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Preview FX · Sprout' })).toBeFocused()
    const mouse = page.getByRole('button', { name: 'Try with mouse' })
    await mouse.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#pad')).toBeFocused()
    const preview = page.getByRole('button', { name: 'Preview FX · Fireflies' })
    await preview.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#spell-badge')).toHaveText('Preview / Fireflies')
  })
}

test('a synthetic touchscreen stroke saves through the shared pointer path', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  try {
    const page = await context.newPage()
    await page.goto('http://127.0.0.1:4317')
    await page.locator('#pad').scrollIntoViewIfNeeded()
    const box = (await page.locator('#pad').boundingBox())!
    const cdp = await context.newCDPSession(page)
    const points = strokeFor('sprout').map(({ x, y }) => ({ x: box.x + x * box.width, y: box.y + y * box.height }))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] })
    for (const point of points.slice(1)) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.locator('#train-total')).toHaveText('1/15')
  } finally {
    await context.close()
  }
})
