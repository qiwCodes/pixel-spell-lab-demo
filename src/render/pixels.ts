import type { Rune } from '../runes'

export function rect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function line(ctx: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, size = 1) {
  let x = Math.round(x0)
  let y = Math.round(y0)
  const endX = Math.round(x1)
  const endY = Math.round(y1)
  const dx = Math.abs(endX - x)
  const dy = -Math.abs(endY - y)
  const sx = x < endX ? 1 : -1
  const sy = y < endY ? 1 : -1
  const offset = Math.floor(size / 2)
  ctx.fillStyle = color
  let error = dx + dy
  for (;;) {
    ctx.fillRect(x - offset, y - offset, size, size)
    if (x === endX && y === endY) return
    const step = 2 * error
    if (step >= dy) { error += dy; x += sx }
    if (step <= dx) { error += dx; y += sy }
  }
}

const shapes: Record<Rune, readonly number[][]> = {
  sprout: [[0, -5], [3, -4], [5, -1], [5, 1], [3, 4], [0, 5], [-3, 4], [-5, 1], [-5, -1], [-3, -4], [0, -5]],
  rain: [[-5, -4], [0, 5], [5, -4]],
  fireflies: [[-6, -4], [-2, 4], [2, -4], [6, 4]],
}

export function glyph(ctx: CanvasRenderingContext2D, rune: Rune, color: string, x: number, y: number, scale = 1, weight = 1) {
  const points = shapes[rune]
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    line(ctx, color, x + ax * scale, y + ay * scale, x + bx * scale, y + by * scale, weight)
  }
}

export function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
