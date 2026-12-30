import { useRef, type PointerEvent as Pointer } from 'react'

export type Drag = { delta: number; velocity: number; moved: boolean; cancelled: boolean }

export type DragHandlers = {
  start: (event: Pointer<HTMLElement>) => void
  move: (sample: Drag) => void
  end: (sample: Drag) => void
}

/**
 * Distance since pointerdown and velocity in pixels per second.
 * Pair with `touch-action: pan-y` for horizontal drags or `pan-x` for vertical handles.
 */
export function useDrag(axis: 'x' | 'y', handlers: DragHandlers) {
  const active = useRef<{
    id: number
    origin: number
    moved: boolean
    samples: number[][]
  } | null>(null)
  const coord = (event: Pointer) => (axis === 'x' ? event.clientX : event.clientY)

  function sample(event: Pointer<HTMLElement>, end = false, cancelled = false) {
    const a = active.current
    if (!a || a.id !== event.pointerId) return
    const x = coord(event)
    const t = event.timeStamp
    const delta = x - a.origin
    a.moved ||= Math.abs(delta) > 3
    const points = a.samples
    while (points.length > 1 && t - points[1][0] > 55) points.shift()
    const stale = t - points[points.length - 1][0] > 90
    const dt = t - points[0][0]
    const velocity = stale || dt <= 0 || cancelled ? 0 : ((x - points[0][1]) * 1000) / dt
    if (stale) points.length = 0
    points.push([t, x])
    const value: Drag = { delta, velocity, moved: a.moved, cancelled }
    if (end) {
      active.current = null
      handlers.end(value)
    } else {
      handlers.move(value)
    }
  }

  return {
    onPointerDown(event: Pointer<HTMLElement>) {
      if (active.current || event.button !== 0 || !event.isPrimary) return
      if ((event.target as Element | null)?.closest?.('[data-no-drag]')) return
      event.currentTarget.setPointerCapture?.(event.pointerId)
      const x = coord(event)
      active.current = { id: event.pointerId, origin: x, moved: false, samples: [[event.timeStamp, x]] }
      handlers.start(event)
    },
    onPointerMove: (e: Pointer<HTMLElement>) => sample(e),
    onPointerUp: (e: Pointer<HTMLElement>) => sample(e, true),
    onPointerCancel: (e: Pointer<HTMLElement>) => sample(e, true, true),
    onLostPointerCapture: (e: Pointer<HTMLElement>) => sample(e, true, true),
  }
}
