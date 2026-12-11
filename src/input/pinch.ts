import type { Point } from './stroke'

const CLOSE = 0.25
const OPEN = 0.38
const DEBOUNCE = 2
export const HAND_GAP_MS = 150

type HandSample = { point: Point; ratio: number }
type Gesture =
  | { kind: 'idle' | 'finish' | 'cancel' }
  | { kind: 'begin'; start: Point; point: Point }
  | { kind: 'move'; point: Point }

export function pinchRatio(landmarks: readonly Point[], width: number, height: number) {
  if (landmarks.length < 10 || width <= 0 || height <= 0) return null
  const aspect = width / height
  const distance = (a: Point, b: Point) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)
  const palm = distance(landmarks[0], landmarks[9])
  if (!Number.isFinite(palm) || palm < 0.01) return null
  const result = distance(landmarks[4], landmarks[8]) / palm
  return Number.isFinite(result) ? result : null
}

export class Pinch {
  #armed = false
  #drawing = false
  #interrupted = false
  #lastSeen = -Infinity
  #openFrames = 0
  #closedFrames = 0
  #firstClosed: Point | null = null

  get armed() { return this.#armed }
  get drawing() { return this.#drawing }

  reset() {
    this.#armed = false
    this.#drawing = false
    this.#interrupted = false
    this.#lastSeen = -Infinity
    this.#openFrames = 0
    this.#closedFrames = 0
    this.#firstClosed = null
  }

  sample(hand: HandSample | null, time: number): Gesture {
    if (time - this.#lastSeen > HAND_GAP_MS && this.#lastSeen !== -Infinity) {
      const wasDrawing = this.#drawing
      this.reset()
      if (wasDrawing) return { kind: 'cancel' }
    }
    if (hand === null) {
      this.#interrupted = true
      this.#openFrames = 0
      this.#closedFrames = 0
      this.#firstClosed = null
      if (!this.#drawing) this.#armed = false
      return { kind: 'idle' }
    }
    const { ratio, point } = hand
    this.#lastSeen = time
    const interrupted = this.#interrupted
    this.#interrupted = false
    this.#openFrames = ratio >= OPEN ? this.#openFrames + 1 : 0
    this.#closedFrames = ratio <= CLOSE ? this.#closedFrames + 1 : 0

    if (this.#drawing) {
      if (interrupted && ratio > CLOSE) {
        this.reset()
        return { kind: 'cancel' }
      }
      if (this.#openFrames >= DEBOUNCE) {
        this.#drawing = false
        return { kind: 'finish' }
      }
      return ratio < OPEN ? { kind: 'move', point } : { kind: 'idle' }
    }
    if (this.#openFrames >= DEBOUNCE) this.#armed = true
    if (this.#closedFrames >= DEBOUNCE && this.#firstClosed) {
      this.#drawing = true
      const start = this.#firstClosed
      this.#firstClosed = null
      return { kind: 'begin', start, point }
    }
    this.#firstClosed = this.#armed && this.#closedFrames === 1 ? point : null
    return { kind: 'idle' }
  }
}
