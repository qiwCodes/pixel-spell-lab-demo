import { pointerPoint } from './geometry'
import type { Point } from './stroke'

export function attachPointer(pad: HTMLElement, handlers: {
  enabled: () => boolean
  begin: (point: Point) => void
  move: (point: Point) => void
  finish: () => void
  cancel: () => void
}) {
  let active: number | null = null

  const locate = (event: PointerEvent, rect = pad.getBoundingClientRect()) =>
    pointerPoint({ x: event.clientX, y: event.clientY }, rect)

  function clear() {
    const id = active
    active = null
    if (id !== null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id)
    return id !== null
  }

  pad.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || active !== null || !handlers.enabled()) return
    active = event.pointerId
    pad.setPointerCapture(active)
    handlers.begin(locate(event))
  })

  pad.addEventListener('pointermove', (event) => {
    if (event.pointerId !== active) return
    const samples = event.getCoalescedEvents?.()
    const rect = pad.getBoundingClientRect()
    for (const sample of samples?.length ? samples : [event]) handlers.move(locate(sample, rect))
  })

  pad.addEventListener('pointerup', (event) => {
    if (event.pointerId !== active) return
    handlers.move(locate(event))
    clear()
    handlers.finish()
  })

  for (const type of ['pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, (event) => {
      if ((event as PointerEvent).pointerId === active && clear()) handlers.cancel()
    })
  }
  return clear
}
