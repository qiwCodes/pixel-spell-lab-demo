export type Point = Readonly<{ x: number; y: number }>
export type Source = 'pointer' | 'camera'

const MAX_POINTS = 2048

export class Stroke {
  #active: { source: Source; points: Point[] } | null = null

  get points(): readonly Point[] {
    return this.#active?.points ?? []
  }

  begin(source: Source, point: Point) {
    if (this.#active) return false
    this.#active = { source, points: [] }
    this.move(source, point)
    return true
  }

  move(source: Source, point: Point) {
    if (this.#active?.source !== source) return
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return
    const points = this.#active.points
    if (points.length < MAX_POINTS) points.push(point)
  }

  finish(source: Source): readonly Point[] | null {
    if (this.#active?.source !== source) return null
    const { points } = this.#active
    this.#active = null
    return points
  }

  cancel() {
    this.#active = null
  }
}
