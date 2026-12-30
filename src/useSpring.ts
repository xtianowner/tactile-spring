import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { Spring, timeScale, type Options } from './spring'

const media =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null

let simulated = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())
const subscribe = (fn: () => void) => {
  if (!listeners.size) media?.addEventListener?.('change', notify)
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
    if (!listeners.size) media?.removeEventListener?.('change', notify)
  }
}

export const reducedMotion = () => simulated || !!media?.matches

export function simulateReducedMotion(value: boolean) {
  simulated = value
  notify()
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, reducedMotion, () => false)
}

export const frameDelta = (ms: number) => Math.min(0.05, Math.max(0, ms / 1000)) * timeScale

export type Frame = { dt: number; ms: number; fps: number; reduced: boolean }

/** dt is clamped simulation time. ms and rolling fps refer to real rAF intervals. */
export function useFrame(draw: (frame: Frame) => void, enabled = true) {
  const callback = useRef(draw)
  useLayoutEffect(() => {
    callback.current = draw
  })
  useLayoutEffect(() => {
    if (!enabled) return
    let id = 0
    let last = 0
    let total = 0
    let count = 0
    let fps = 0
    const tick = (now: number) => {
      const ms = last ? now - last : 0
      last = now
      if (ms > 0) {
        total += ms
        count++
        if (total >= 250) {
          fps = (count * 1000) / total
          total = count = 0
        }
      }
      id = requestAnimationFrame(tick)
      callback.current({ dt: frameDelta(ms), ms, fps, reduced: reducedMotion() })
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [enabled])
}

export type SpringController = {
  spring: Spring
  stop: () => void
  retarget: (target: number, velocity?: number, done?: () => void) => void
  snap: (x: number, velocity?: number) => void
  reduce: () => void
}

/**
 * Stable imperative spring controller. Initial options are read once. No per-frame setState.
 * Use `write` to mutate element.style.transform/opacity directly. `snap()` suspends integration
 * during direct manipulation; `retarget()` resumes with retained velocity.
 */
export function useSpring(
  initial: number,
  write: (position: number) => void,
  options: Options = {},
): SpringController {
  const paint = useRef(write)
  useLayoutEffect(() => {
    paint.current = write
  })
  const ref = useRef<SpringController | null>(null)
  if (!ref.current) ref.current = driver(new Spring(initial, options), (x) => paint.current(x))
  const controller = ref.current
  useLayoutEffect(() => {
    paint.current(controller.spring.position)
    const unsubscribe = subscribe(controller.reduce)
    return () => {
      unsubscribe()
      controller.stop()
    }
  }, [controller])
  return controller
}

function driver(spring: Spring, paint: (x: number) => void): SpringController {
  let id: number | undefined
  let last = 0
  let onRest: (() => void) | undefined

  function stop() {
    if (id !== undefined) cancelAnimationFrame(id)
    id = undefined
    onRest = undefined
  }

  function finish() {
    const done = onRest
    stop()
    spring.snap()
    paint(spring.position)
    done?.()
  }

  function tick(now: number) {
    spring.step(frameDelta(now - last), 1)
    last = now
    if (reducedMotion() || spring.resting) {
      finish()
      return
    }
    id = requestAnimationFrame(tick)
    paint(spring.position)
  }

  function retarget(target: number, velocity?: number, done?: () => void) {
    spring.retarget(target, velocity)
    onRest = done
    if (reducedMotion() || spring.resting) finish()
    else if (id === undefined) {
      last = performance.now()
      id = requestAnimationFrame(tick)
    }
  }

  function snap(x: number, velocity = 0) {
    stop()
    spring.snap(x, velocity)
    paint(x)
  }

  return {
    spring,
    stop,
    retarget,
    snap,
    reduce() {
      if (id !== undefined && reducedMotion()) finish()
    },
  }
}
