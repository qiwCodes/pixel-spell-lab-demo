import type { Point } from '../input/stroke'

const POINT_COUNT = 32
const MIN_STEP = 1e-8
const MAX_LOOP_GAP_FRACTION = 0.19
const MIN_LOOP_AREA_FRACTION = 0.12
export const FEATURE_COUNT = POINT_COUNT * 2

function measure(trace: readonly Point[]) {
  const points: Point[] = []
  const cumulative: number[] = []
  let length = 0
  for (const point of trace) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    const previous = points.at(-1)
    const step = previous ? Math.hypot(point.x - previous.x, point.y - previous.y) : 0
    if (previous && step < MIN_STEP) continue
    length += step
    points.push(point)
    cumulative.push(length)
  }
  return { points, cumulative, length }
}

function bounds(points: readonly Point[]) {
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (const { x, y } of points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return { left, right, span: Math.max(right - left, bottom - top) }
}

function signedArea(points: readonly Point[]) {
  const origin = points[0]
  let twiceArea = 0
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    twiceArea += (a.x - origin.x) * (b.y - origin.y) - (b.x - origin.x) * (a.y - origin.y)
  }
  return twiceArea / 2
}

function alignLoop(points: Point[], centerX: number) {
  // Pick the upper crossing of the vertical midline as the seam.
  let insertion = 0
  let anchor = points[0]
  let top = Infinity
  for (let i = 0; i < points.length; i++) {
    const next = (i + 1) % points.length
    const [a, b] = [points[i], points[next]]
    if ((a.x < centerX) === (b.x < centerX)) continue
    const y = a.y + (b.y - a.y) * (centerX - a.x) / (b.x - a.x)
    if (y >= top) continue
    top = y
    anchor = { x: centerX, y }
    insertion = next
  }
  return measure([anchor, ...points.slice(insertion), ...points.slice(0, insertion), anchor])
}

function resample(path: ReturnType<typeof measure>, closed: boolean) {
  const { points, cumulative, length } = path
  const count = closed ? POINT_COUNT : POINT_COUNT - 1
  let segment = 1
  return Array.from({ length: POINT_COUNT }, (_, i): Point => {
    const target = length * i / count
    while (segment < points.length - 1 && cumulative[segment] < target) segment++
    const start = points[segment - 1]
    const end = points[segment]
    const fraction = (target - cumulative[segment - 1]) / (cumulative[segment] - cumulative[segment - 1])
    return { x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction }
  })
}

export function featurize(trace: readonly Point[]): Float32Array | null {
  let path = measure(trace)
  if (path.points.length < 2 || path.length < 0.055 || !Number.isFinite(path.length)) return null
  const { left, right, span } = bounds(path.points)
  if (span < 0.04 || !Number.isFinite(span)) return null

  const start = path.points[0]
  const end = path.points[path.points.length - 1]
  const gap = Math.hypot(end.x - start.x, end.y - start.y)
  const area = gap <= path.length * MAX_LOOP_GAP_FRACTION ? signedArea(path.points) : 0
  const closed = Math.abs(area) >= MIN_LOOP_AREA_FRACTION * span ** 2
  if (closed) {
    if (area < 0) path.points.reverse()
    path = alignLoop(path.points, left + (right - left) / 2)
  } else if (end.x < start.x || (end.x === start.x && end.y < start.y)) {
    path = measure(path.points.reverse())
  }

  const samples = resample(path, closed)
  // Smooth small fingertip jitters along arc length while preserving open ends.
  const smoothed = samples.map((point, i) => {
    if (!closed && (i === 0 || i === POINT_COUNT - 1)) return point
    const a = samples[(i + POINT_COUNT - 1) % POINT_COUNT]
    const b = samples[(i + 1) % POINT_COUNT]
    return {
      x: point.x * 0.6 + (a.x + b.x) * 0.2,
      y: point.y * 0.6 + (a.y + b.y) * 0.2,
    }
  })
  const center = smoothed.reduce(({ x, y }, point) => ({
    x: x + point.x / POINT_COUNT, y: y + point.y / POINT_COUNT,
  }), { x: 0, y: 0 })
  const scale = bounds(smoothed).span
  if (scale < MIN_STEP || !Number.isFinite(scale)) return null
  const features = Float32Array.from(smoothed.flatMap(({ x, y }) => [
    (x - center.x) / scale, (y - center.y) / scale,
  ]))
  return features.every(Number.isFinite) ? features : null
}
