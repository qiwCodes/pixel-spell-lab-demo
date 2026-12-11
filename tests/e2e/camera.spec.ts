import { expect, test, type Page } from '@playwright/test'

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } })

async function expectPointerFallback(page: Page, message: string) {
  await expect(page.locator('#pad-help')).toContainText(message)
  await expect(page.locator('#input-mode')).toHaveText('Pointer')
  await expect(page.locator('#video')).toBeHidden()
  const { x, y, width, height } = (await page.locator('#pad').boundingBox())!
  await page.mouse.move(x + width * 0.3, y + height * 0.3)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.7, y + height * 0.6, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('#train-total')).toHaveText('1/15')
}

for (const scenario of [
  { name: 'NotAllowedError', message: 'ไม่อนุญาตให้เปิดกล้อง' },
  { name: 'NotFoundError', message: 'ไม่พบกล้อง' },
]) {
  test(`falls back to pointer after mocked ${scenario.name}`, async ({ page }) => {
    await page.addInitScript((name) => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Test fixture', name))
    }, scenario.name)
    await page.goto('/')
    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expectPointerFallback(page, scenario.message)
  })
}

test('stopping before permission resolves closes the late track', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => {
      const canvas = document.createElement('canvas')
      const stream = canvas.captureStream(12)
      Object.assign(window, { releaseStream: () => resolve(stream), fixtureStream: stream })
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Enable camera' }).click()
  await expect(page.locator('#pad-help')).toHaveText('รออนุญาตกล้อง')
  await page.getByRole('button', { name: 'Stop camera' }).click()
  const finishPermission = () => (window as unknown as { releaseStream: () => void }).releaseStream()
  await page.evaluate(finishPermission)
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { fixtureStream: MediaStream }).fixtureStream.getVideoTracks()[0].readyState)).toBe('ended')
  await expectPointerFallback(page, 'กดค้างแล้วลาก')
})

test.describe('synthetic Chromium media device', () => {
  test('loads local WASM and model, starts and stops video, and skips microphone', async ({ page, request }) => {
    const manifest = await request.get('/vision/manifest.json', { headers: { Accept: 'application/json' } })
    test.skip(!manifest.ok(), 'Run npm run setup:vision to exercise local MediaPipe initialization.')
    const assets = new Map<string, number>()
    const external: string[] = []
    const errors: string[] = []
    page.on('response', (response) => {
      const url = new URL(response.url())
      if (url.pathname.startsWith('/vision/')) assets.set(url.pathname, response.status())
    })
    page.on('request', (request) => {
      const url = new URL(request.url())
      if (url.protocol.startsWith('http') && url.origin !== 'http://127.0.0.1:4317') external.push(url.origin)
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        const stream = await original(constraints)
        Object.assign(window, { fixtureStream: stream, fixtureConstraints: constraints })
        return stream
      }
    })
    await page.goto('/')
    expect(await page.locator('#video').evaluate((video: HTMLVideoElement) => video.srcObject)).toBeNull()
    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expect(page.locator('#input-mode')).toHaveText('Camera live', { timeout: 15_000 })
    await expect(page.locator('#video')).toBeVisible()
    await expect.poll(() => page.locator('#video').evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0.5)
    await expect(page.locator('#input-mode')).toHaveText('Camera live')
    expect(assets.get('/vision/hand_landmarker.task')).toBe(200)
    expect([...assets.entries()].some(([url, status]) => url.endsWith('.wasm') && status === 200)).toBe(true)
    expect(external).toEqual([])
    expect(errors).toEqual([])

    const media = () => page.evaluate(() => {
      const { fixtureStream, fixtureConstraints } = window as unknown as {
        fixtureStream: MediaStream; fixtureConstraints: MediaStreamConstraints
      }
      return {
        audio: fixtureConstraints.audio,
        videoTracks: fixtureStream.getVideoTracks().map((track) => track.readyState),
        audioTracks: fixtureStream.getAudioTracks().length,
      }
    })
    expect(await media()).toEqual({ audio: false, videoTracks: ['live'], audioTracks: 0 })
    await page.getByRole('button', { name: 'Stop camera' }).click()
    expect(await media()).toEqual({ audio: false, videoTracks: ['ended'], audioTracks: 0 })
    expect(await page.locator('#video').evaluate((video: HTMLVideoElement) => video.srcObject)).toBeNull()

    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expect(page.locator('#input-mode')).toHaveText('Camera live', { timeout: 15_000 })
    await page.getByRole('button', { name: 'Try with mouse' }).click()
    expect((await media()).videoTracks).toEqual(['ended'])

    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expect(page.locator('#input-mode')).toHaveText('Camera live', { timeout: 15_000 })
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    expect((await media()).videoTracks).toEqual(['ended'])
  })

  test('missing vision assets release the synthetic stream and preserve pointer mode', async ({ page }) => {
    await page.route('**/vision/manifest.json', (route) => route.fulfill({ status: 404 }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Enable camera' }).click()
    await expectPointerFallback(page, 'โหลดตัวติดตามมือไม่ได้')
    expect(await page.locator('#video').evaluate((video: HTMLVideoElement) => video.srcObject)).toBeNull()
  })
})
