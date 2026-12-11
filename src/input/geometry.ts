import type { Point } from './stroke'

export function unitPoint(point: Point): Point {
  return { x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) }
}

export function pointerPoint(point: Point, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) {
  return unitPoint({ x: (point.x - rect.left) / rect.width, y: (point.y - rect.top) / rect.height })
}

export function cameraPoint(point: Point, videoWidth: number, videoHeight: number, width: number, height: number) {
  const scale = Math.min(width / videoWidth, height / videoHeight)
  const imageWidth = videoWidth * scale
  const imageHeight = videoHeight * scale
  return unitPoint({
    x: ((width - imageWidth) / 2 + (1 - point.x) * imageWidth) / width,
    y: ((height - imageHeight) / 2 + point.y * imageHeight) / height,
  })
}
