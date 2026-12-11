import type { Point } from '../input/stroke'
import { RUNES, type Rune } from '../runes'
import { drawGreenhouse, HEIGHT, star, WIDTH } from './greenhouse'
import { glyph, line, randomFrom, rect } from './pixels'

export interface Spell {
  rune: Rune
  kind: 'preview' | 'cast'
  trace?: readonly Point[]
}

const DURATION = 2700
const STILL_DURATION = 1450
const ANCHORS: Record<Rune, Point> = {
  sprout: { x: 166, y: 198 },
  rain: { x: 216, y: 195 },
  fireflies: { x: 277, y: 175 },
}
const random = randomFrom(81)
const motes = Array.from({ length: 49 }, () => ({ x: random(), y: random(), phase: random() }))

function sproutFx(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number) {
  const height = Math.round(45 * Math.min(1, progress * 3))
  const tips = [[-20, 22], [-10, 30], [15, 33], [24, 20]]
  rect(ctx, '#b8d7a4', x - 15, y + 2, 31, 1)
  rect(ctx, '#757163', x - 11, y, 23, 4)
  line(ctx, '#659978', x, y, x + 1, y - height, 4)
  line(ctx, '#b9eda8', x, y, x, y - height, 1)
  for (const [dx, dy] of tips) {
    const grow = height / 45
    const tipX = x + dx * grow
    const tipY = y - dy * grow
    line(ctx, '#a2d791', x, y - dy * 0.5 * grow, tipX, tipY, 2)
    rect(ctx, '#5f9b73', tipX - 5, tipY - 3, 11, 6)
    rect(ctx, '#b3e99c', tipX - 3, tipY - 2, 8, 2)
    rect(ctx, '#ddf0b7', tipX + 1, tipY - 1, 3, 1)
  }
  if (height > 25) {
    rect(ctx, '#d996b3', x - 9, y - height - 4, 19, 7)
    rect(ctx, '#f0b8c8', x - 5, y - height - 8, 11, 13)
    rect(ctx, '#fff4ba', x - 3, y - height - 4, 7, 5)
  }
  motes.slice(0, 18).forEach((p, i) => {
    const moteY = y - 12 - (p.y * 22 + progress * 28) % 52
    if (i % 4 === 0) star(ctx, x + (p.x - 0.5) * 74, moteY, '#ebedb6')
    else rect(ctx, '#90dca1', x + (p.x - 0.5) * 66, moteY, 1, 1)
  })
}

function rainFx(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number) {
  rect(ctx, '#5b8198', x - 32, y - 77, 63, 10)
  rect(ctx, '#8dbdd0', x - 28, y - 83, 57, 13)
  rect(ctx, '#a4d5dd', x - 20, y - 90, 34, 12)
  rect(ctx, '#cee7dc', x - 13, y - 91, 20, 4)
  motes.forEach((p, i) => {
    const shift = (p.y * 62 + progress * (154 + p.phase * 88)) % 67
    const dx = x + (p.x - 0.5) * 76 + shift * 0.11
    if (shift < 62) line(ctx, i % 3 ? '#8dd6f0' : '#c9f2fb', dx, y - 65 + shift, dx - 2, y - 60 + shift)
    else rect(ctx, '#d3f7fa', dx - 3, y + (i % 3) * 5, 7, 1)
  })
  for (const [ox, oy, radius] of [[1, 2, 13], [-19, 7, 9], [22, 14, 12]]) {
    rect(ctx, '#75b3cd', x + ox - radius, y + oy, radius * 2, 1)
    rect(ctx, '#b6e4e8', x + ox - radius + 3, y + oy + 2, radius * 2 - 6, 1)
  }
}

function firefliesFx(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number) {
  motes.forEach((p, i) => {
    const angle = p.phase * Math.PI * 2 + progress * 4.2
    const dx = x + Math.sin(angle + p.y) * (24 + p.x * 60)
    const dy = y + Math.cos(angle * 1.08) * (8 + p.y * 23) - p.x * 50
    const color = i % 3 ? '#ffd2a2' : '#f6c2f3'
    ctx.globalAlpha *= 0.35
    rect(ctx, '#d094c6', dx - 3, dy - 3, 7, 7)
    ctx.globalAlpha /= 0.35
    if (i % 5 === 0) star(ctx, dx, dy, color, 3)
    else rect(ctx, color, dx - 1, dy - 1, 2, 2)
  })
}

const EFFECTS = { sprout: sproutFx, rain: rainFx, fireflies: firefliesFx }

export class Garden {
  #ctx: CanvasRenderingContext2D
  #backdrop = document.createElement('canvas')
  #motion = matchMedia('(prefers-reduced-motion: reduce)')
  #effect: { spell: Spell; started: number } | null = null
  #frame = 0
  #lastDraw = 0

  constructor(canvas: HTMLCanvasElement) {
    this.#ctx = canvas.getContext('2d', { alpha: false })!
    this.#ctx.imageSmoothingEnabled = false
    this.#backdrop.width = WIDTH
    this.#backdrop.height = HEIGHT
    drawGreenhouse(this.#backdrop.getContext('2d')!)
    this.#draw(performance.now())
  }

  play(spell: Spell) {
    this.#effect = { spell, started: performance.now() }
    cancelAnimationFrame(this.#frame)
    this.#draw(performance.now())
  }

  reset() {
    this.#effect = null
    cancelAnimationFrame(this.#frame)
    this.#draw(performance.now())
  }

  #draw = (time: number) => {
    const active = this.#effect
    const reduced = this.#motion.matches
    const elapsed = active ? time - active.started : 0
    if (active && elapsed < (reduced ? STILL_DURATION : DURATION) && time - this.#lastDraw < 32 && elapsed > 10) {
      this.#frame = requestAnimationFrame(this.#draw)
      return
    }
    this.#lastDraw = time
    const ctx = this.#ctx
    ctx.drawImage(this.#backdrop, 0, 0)
    if (!active || elapsed >= (reduced ? STILL_DURATION : DURATION)) {
      this.#effect = null
      return
    }
    const { rune, trace } = active.spell
    const anchor = ANCHORS[rune]
    const color = RUNES.find(({ id }) => id === rune)!.color
    const progress = reduced ? 0.55 : elapsed / DURATION
    ctx.globalAlpha = reduced ? 1 : Math.min(1, (1 - progress) * 5)
    if (!reduced && trace && elapsed < 325) {
      const size = 128 - 94 * elapsed / 325
      for (let i = 1; i < trace.length; i++) {
        const [a, b] = [trace[i - 1], trace[i]]
        line(ctx, color, anchor.x + (a.x - 0.5) * size, anchor.y - 44 + (a.y - 0.5) * size * 0.625,
          anchor.x + (b.x - 0.5) * size, anchor.y - 44 + (b.y - 0.5) * size * 0.625, 2)
      }
    } else {
      EFFECTS[rune](ctx, anchor.x, anchor.y, progress)
      const stampY = rune === 'rain' ? anchor.y - 106 : anchor.y - 68
      glyph(ctx, rune, color, anchor.x, stampY, 2, 2)
    }
    ctx.globalAlpha = 1
    this.#frame = requestAnimationFrame(this.#draw)
  }
}
