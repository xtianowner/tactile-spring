import React, { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fromAppleSpring, setTimeScale } from '../src/index'
import {
  frameDelta,
  reducedMotion,
  simulateReducedMotion,
  useDrag,
  useFrame,
  useReducedMotion,
  useSpring,
  type Drag,
  type Frame,
  type SpringController,
} from '../src/react'

// Tell React 19 testing environment that act() is active
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root
let rafCallbacks: Map<number, FrameRequestCallback>
let nextRafId: number
let nowMs: number

function flushFrames(count: number, stepMs = 16.6667) {
  for (let i = 0; i < count; i++) {
    nowMs += stepMs
    const pending = Array.from(rafCallbacks.entries())
    rafCallbacks.clear()
    for (const [, cb] of pending) {
      cb(nowMs)
    }
  }
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  rafCallbacks = new Map()
  nextRafId = 1
  nowMs = 1000

  vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
  vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
    const id = nextRafId++
    rafCallbacks.set(id, cb)
    return id
  })
  vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
    rafCallbacks.delete(id)
  })
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  simulateReducedMotion(false)
  setTimeScale(1)
  vi.restoreAllMocks()
})

describe('frameDelta & reduced motion', () => {
  it('clamps frameDelta to [0, 0.05] seconds scaled by timeScale', () => {
    expect(frameDelta(-10)).toBe(0)
    expect(frameDelta(16)).toBeCloseTo(0.016, 6)
    expect(frameDelta(250)).toBeCloseTo(0.05, 6)
    setTimeScale(0.5)
    expect(frameDelta(20)).toBeCloseTo(0.01, 6)
    expect(frameDelta(500)).toBeCloseTo(0.025, 6)
  })

  it('syncs useReducedMotion with simulateReducedMotion', () => {
    const observed: boolean[] = []
    function Probe() {
      const reduced = useReducedMotion()
      observed.push(reduced)
      return <span>{String(reduced)}</span>
    }

    act(() => {
      root.render(<Probe />)
    })
    expect(reducedMotion()).toBe(false)
    expect(container.textContent).toBe('false')

    act(() => {
      simulateReducedMotion(true)
    })
    expect(reducedMotion()).toBe(true)
    expect(container.textContent).toBe('true')

    act(() => {
      simulateReducedMotion(false)
    })
    expect(container.textContent).toBe('false')
    expect(observed).toEqual([false, true, false])
  })
})

describe('useSpring', () => {
  it('paints initial value, animates to target, and settles via onRest', () => {
    const painted: number[] = []
    let ctrl!: SpringController
    const onRest = vi.fn()

    function Demo() {
      ctrl = useSpring(0, (x) => painted.push(x), fromAppleSpring({ duration: 0.3, bounce: 0 }))
      return <div />
    }

    act(() => {
      root.render(<Demo />)
    })
    expect(painted).toEqual([0])

    act(() => {
      ctrl.retarget(100, undefined, onRest)
    })
    expect(rafCallbacks.size).toBe(1)

    flushFrames(5)
    expect(painted[painted.length - 1]).toBeGreaterThan(0)
    expect(painted[painted.length - 1]).toBeLessThan(100)
    expect(onRest).not.toHaveBeenCalled()

    flushFrames(120)
    expect(onRest).toHaveBeenCalledTimes(1)
    expect(painted[painted.length - 1]).toBe(100)
    expect(ctrl.spring.position).toBe(100)
    expect(ctrl.spring.velocity).toBe(0)
    expect(rafCallbacks.size).toBe(0)
  })

  it('settles immediately when reduced motion is active or enabled mid-flight', () => {
    const painted: number[] = []
    let ctrl!: SpringController
    const onRest = vi.fn()

    function Demo() {
      ctrl = useSpring(0, (x) => painted.push(x))
      return <div />
    }

    act(() => {
      root.render(<Demo />)
    })

    // Case 1: reduced motion already enabled before retarget
    simulateReducedMotion(true)
    ctrl.retarget(200, 500, onRest)
    expect(rafCallbacks.size).toBe(0)
    expect(painted[painted.length - 1]).toBe(200)
    expect(ctrl.spring.velocity).toBe(0)
    expect(onRest).toHaveBeenCalledTimes(1)

    // Case 2: reduced motion toggled on mid-flight
    simulateReducedMotion(false)
    const onRest2 = vi.fn()
    ctrl.retarget(0, 0, onRest2)
    expect(rafCallbacks.size).toBe(1)
    flushFrames(2)
    expect(ctrl.spring.position).toBeGreaterThan(0)

    act(() => {
      simulateReducedMotion(true)
    })
    expect(rafCallbacks.size).toBe(0)
    expect(ctrl.spring.position).toBe(0)
    expect(painted[painted.length - 1]).toBe(0)
    expect(onRest2).toHaveBeenCalledTimes(1)
  })

  it('snap() cancels rAF and retarget() preserves supplied velocity', () => {
    const painted: number[] = []
    let ctrl!: SpringController

    function Demo() {
      ctrl = useSpring(0, (x) => painted.push(x))
      return <div />
    }

    act(() => {
      root.render(<Demo />)
    })

    ctrl.retarget(100)
    expect(rafCallbacks.size).toBe(1)

    ctrl.snap(45, 300)
    expect(rafCallbacks.size).toBe(0)
    expect(ctrl.spring.position).toBe(45)
    expect(ctrl.spring.velocity).toBe(300)
    expect(painted[painted.length - 1]).toBe(45)
  })
})

describe('useFrame', () => {
  it('delivers clamped dt and rolling fps and cleans up when disabled', () => {
    const frames: Frame[] = []
    function Ticker({ enabled }: { enabled: boolean }) {
      useFrame((frame) => frames.push(frame), enabled)
      return null
    }

    act(() => {
      root.render(<Ticker enabled />)
    })
    flushFrames(20, 16)
    expect(frames.length).toBe(20)
    expect(frames[0].ms).toBe(0)
    expect(frames[1].dt).toBeCloseTo(0.016, 4)
    expect(frames[frames.length - 1].fps).toBeGreaterThan(50)

    act(() => {
      root.render(<Ticker enabled={false} />)
    })
    expect(rafCallbacks.size).toBe(0)
  })
})

describe('useDrag', () => {
  function pointerEvent(
    type: string,
    coords: { clientX?: number; clientY?: number; timeStamp: number; pointerId?: number },
  ) {
    const evt = new MouseEvent(type, {
      bubbles: true,
      button: 0,
      clientX: coords.clientX ?? 0,
      clientY: coords.clientY ?? 0,
    })
    Object.defineProperty(evt, 'pointerId', { value: coords.pointerId ?? 1 })
    Object.defineProperty(evt, 'isPrimary', { value: true })
    Object.defineProperty(evt, 'timeStamp', { value: coords.timeStamp })
    return evt
  }

  it('samples drag delta, velocity in px/s, stale pauses, and moved threshold', () => {
    const moves: Drag[] = []
    const ends: Drag[] = []
    let starts = 0
    const refBox = { current: null as HTMLDivElement | null }

    function Surface() {
      const ref = useRef<HTMLDivElement>(null)
      refBox.current = ref.current
      const bind = useDrag('x', {
        start: () => {
          starts++
        },
        move: (s) => moves.push(s),
        end: (s) => ends.push(s),
      })
      return (
        <div
          ref={(el) => {
            ref.current = el
            refBox.current = el
          }}
          {...bind}
        >
          <button type="button" data-no-drag>
            Ignore
          </button>
        </div>
      )
    }

    act(() => {
      root.render(<Surface />)
    })
    const el = refBox.current!
    const ignoredBtn = el.querySelector('button')!

    // Click inside [data-no-drag] should not start drag
    act(() => {
      ignoredBtn.dispatchEvent(pointerEvent('pointerdown', { clientX: 10, timeStamp: 10 }))
    })
    expect(starts).toBe(0)

    // Smooth rightward flick: 100px in 50ms => 2000 px/s
    act(() => {
      el.dispatchEvent(pointerEvent('pointerdown', { clientX: 0, timeStamp: 100 }))
      el.dispatchEvent(pointerEvent('pointermove', { clientX: 2, timeStamp: 110 }))
      el.dispatchEvent(pointerEvent('pointermove', { clientX: 50, timeStamp: 125 }))
      el.dispatchEvent(pointerEvent('pointerup', { clientX: 100, timeStamp: 150 }))
    })

    expect(starts).toBe(1)
    expect(moves[0].moved).toBe(false)
    expect(moves[1].moved).toBe(true)
    expect(ends).toHaveLength(1)
    expect(ends[0].delta).toBe(100)
    expect(ends[0].velocity).toBeCloseTo(2000, 0)
    expect(ends[0].cancelled).toBe(false)

    // Stale hold (>90ms without movement) zeroes velocity
    act(() => {
      el.dispatchEvent(pointerEvent('pointerdown', { clientX: 0, timeStamp: 300 }))
      el.dispatchEvent(pointerEvent('pointermove', { clientX: 40, timeStamp: 320 }))
      el.dispatchEvent(pointerEvent('pointerup', { clientX: 40, timeStamp: 450 }))
    })
    expect(ends[1].delta).toBe(40)
    expect(ends[1].velocity).toBe(0)

    // Pointer cancel zeroes velocity and marks cancelled
    act(() => {
      el.dispatchEvent(pointerEvent('pointerdown', { clientX: 0, timeStamp: 500 }))
      el.dispatchEvent(pointerEvent('pointermove', { clientX: 60, timeStamp: 520 }))
      el.dispatchEvent(pointerEvent('pointercancel', { clientX: 60, timeStamp: 530 }))
    })
    expect(ends[2].cancelled).toBe(true)
    expect(ends[2].velocity).toBe(0)
  })
})
