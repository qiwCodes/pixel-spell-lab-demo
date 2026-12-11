import type { Point } from '../input/stroke'
import { line, rect } from './pixels'

export function renderTrace(canvas: HTMLCanvasElement, points: readonly Point[], color: string, cursor: Point | null = null) {
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    line(ctx, '#152931', a.x * width, a.y * height, b.x * width, b.y * height, 4)
    line(ctx, color, a.x * width, a.y * height, b.x * width, b.y * height, 2)
  }
  const tip = cursor ?? points.at(-1)
  if (!tip) return
  const x = Math.max(2, Math.min(width - 3, tip.x * width))
  const y = Math.max(2, Math.min(height - 3, tip.y * height))
  rect(ctx, '#152931', x - 2, y - 2, 5, 5)
  rect(ctx, color, x - 1, y - 1, 3, 3)
}
