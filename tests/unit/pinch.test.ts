import { expect, test } from 'vitest'
import { cameraPoint, pointerPoint } from '../../src/input/geometry'
import { pinchRatio, Pinch } from '../../src/input/pinch'

test('camera mirrors exactly once into its letterbox and aligns with pointer coordinates', () => {
  const mapped = cameraPoint({ x: 0.2, y: 0.4 }, 640, 480, 320, 200)
  expect(mapped.x).toBeCloseTo(0.75)
  expect(mapped.y).toBeCloseTo(0.4)
  const pointer = pointerPoint({ x: 250, y: 100 }, { left: 10, top: 20, width: 320, height: 200 })
  expect(pointer.x).toBeCloseTo(mapped.x)
  expect(pointer.y).toBeCloseTo(mapped.y)
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }))
  points[4] = { x: 0.2, y: 0 }
  points[8] = { x: 0.26, y: 0 }
  points[9] = { x: 0, y: 0.3 }
  expect(pinchRatio(points, 640, 480)).toBeCloseTo(0.266666)
  points[9] = points[0]
  expect(pinchRatio(points, 640, 480)).toBeNull()
})

test('pinch requires a visible opening, two closed frames and two release frames', () => {
  const pinch = new Pinch()
  const ratios = [0.2, 0.2, 0.5, 0.5, 0.2, 0.2, 0.3, 0.42, 0.42, 0.44]
  expect(ratios.map((ratio, index) => pinch.sample({ ratio, point: { x: 0.5, y: 0.5 } }, index * 70).kind)).toEqual([
    'idle', 'idle', 'idle', 'idle', 'idle', 'begin', 'move', 'idle', 'finish', 'idle',
  ])
})

test('missing frames and a release after tracking loss cannot finish a stroke', () => {
  const pinch = new Pinch()
  const send = (ratios: (number | null)[]) => ratios.map((ratio, index) =>
    pinch.sample(ratio === null ? null : { ratio, point: { x: 0.5, y: 0.5 } }, index * 70).kind)
  expect(send([0.5, 0.5, 0.2, 0.2, null, null, null, 0.5])).toEqual([
    'idle', 'idle', 'idle', 'begin', 'idle', 'idle', 'cancel', 'idle',
  ])
  pinch.reset()
  expect(send([0.5, 0.5, 0.2, 0.2, null, 0.5, 0.5])).toEqual([
    'idle', 'idle', 'idle', 'begin', 'idle', 'cancel', 'idle',
  ])
})

test('keeps the first confirmed pinch point and discards a false start', () => {
  const pinch = new Pinch()
  const actions = [0.5, 0.5, 0.2, 0.35, 0.21, 0.19].map((ratio, index) =>
    pinch.sample({ ratio, point: { x: index / 10, y: 0.5 } }, index * 70))
  expect(actions.slice(0, -1).every(({ kind }) => kind === 'idle')).toBe(true)
  expect(actions.at(-1)).toEqual({
    kind: 'begin', start: { x: 0.4, y: 0.5 }, point: { x: 0.5, y: 0.5 },
  })
})
