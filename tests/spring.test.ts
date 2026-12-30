import { afterEach, describe, expect, it } from 'vitest'
import {
  fromAppleSpring,
  project,
  rubberBand,
  setTimeScale,
  Spring,
  timeScale,
} from '../src/index'

const model = (bounce = 0, duration = 0.4) => fromAppleSpring({ duration, bounce })

afterEach(() => setTimeScale(1))

describe('Spring analytical accuracy', () => {
  it.each([-0.6, -0.45, 0, 0.2, 0.35, 0.6])(
    'converges in position and velocity with bounce %s',
    (bounce) => {
      const s = new Spring(-40, model(bounce)).retarget(125, 1200)
      for (let i = 0; i < 600; i++) s.step(1 / 60)
      expect(s.position).toBeCloseTo(125, 7)
      expect(s.velocity).toBeCloseTo(0, 7)
      expect(s.resting).toBe(true)
    },
  )

  it('critically damped response is monotone from rest and matches closed-form solution', () => {
    // m=2, k=200, c=40 => alpha=10, omega0=10, exact: x(t) = 1 - (1 + 10t)e^(-10t)
    const s = new Spring(0, { mass: 2, stiffness: 200, damping: 40 }).retarget(1)
    for (let i = 1; i <= 200; i++) {
      const before = s.position
      const t = i * 0.01
      expect(s.step(0.01)).toBeGreaterThanOrEqual(before)
      expect(s.position).toBeLessThanOrEqual(1)
      expect(s.position).toBeCloseTo(1 - (1 + 10 * t) * Math.exp(-10 * t), 10)
      expect(s.velocity).toBeCloseTo(100 * t * Math.exp(-10 * t), 9)
    }
  })

  it('underdamped response crosses target and matches closed-form trigonometric solution', () => {
    // m=1, k=100, c=4 => alpha=2, omega_d = sqrt(96)
    const s = new Spring(0, { mass: 1, stiffness: 100, damping: 4 }).retarget(1)
    const a = 2
    const w = Math.sqrt(96)
    let crossed = false
    for (let i = 1; i <= 100; i++) {
      const t = i * 0.01
      const x = s.step(0.01)
      if (x > 1.01) crossed = true
      const exact = 1 - Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t))
      expect(x).toBeCloseTo(exact, 10)
    }
    expect(crossed).toBe(true)
  })

  it('overdamped response is monotone from rest and matches closed-form two-root solution', () => {
    // m=1, k=36, c=15 => alpha=7.5, r1=-3, r2=-12
    // y(0) = -1, y'(0) = 0 => y(t) = -(4/3)e^(-3t) + (1/3)e^(-12t)
    const s = new Spring(0, { mass: 1, stiffness: 36, damping: 15 }).retarget(1)
    for (let i = 1; i <= 150; i++) {
      const before = s.position
      const t = i * 0.01
      const x = s.step(0.01)
      expect(x).toBeGreaterThanOrEqual(before)
      expect(x).toBeLessThanOrEqual(1)
      const exact = 1 - (4 / 3) * Math.exp(-3 * t) + (1 / 3) * Math.exp(-12 * t)
      expect(x).toBeCloseTo(exact, 10)
    }
  })

  it.each([-1e-12, -1e-9, -1e-6, 0, 1e-12, 1e-9, 1e-6])(
    'remains numerically stable and converges near critical damping (bounce=%s)',
    (bounce) => {
      const s = new Spring(0, model(bounce)).retarget(100, 250)
      for (const dt of [1e-6, 1 / 240, 1 / 60, 0.5, 5]) {
        s.step(dt, 1)
        expect(Number.isFinite(s.position)).toBe(true)
        expect(Number.isFinite(s.velocity)).toBe(true)
      }
      expect(s.position).toBeCloseTo(100, 3)
    },
  )

  it('remains finite without cosh overflow under extreme overdamping (bounce=-0.9999)', () => {
    const s = new Spring(0, model(-0.9999)).retarget(100)
    let prev = s.position
    for (const dt of [1e-6, 1 / 60, 1, 100, 5000, 25000]) {
      const next = s.step(dt, 1)
      expect(Number.isFinite(next)).toBe(true)
      expect(Number.isFinite(s.velocity)).toBe(true)
      expect(next).toBeGreaterThanOrEqual(prev)
      expect(next).toBeLessThanOrEqual(100)
      prev = next
    }
    expect(s.position).toBeCloseTo(100, 3)
  })

  it('is frame-partition independent across time steps and timeScale changes', () => {
    for (const bounce of [-0.9999, -1e-9, 0, 0.5]) {
      const a = new Spring(10, model(bounce)).retarget(70, 20)
      const b = new Spring(10, model(bounce)).retarget(70, 20)
      setTimeScale(0.2)
      expect(timeScale).toBe(0.2)
      for (let i = 0; i < 60; i++) a.step(1 / 60)
      setTimeScale(0.5)
      a.step(0.08)
      // Total simulated time: 60*(1/60)*0.2 + 0.08*0.5 = 0.24s
      expect(a.position).toBeCloseTo(b.step(0.24, 1), 7)
      expect(a.velocity).toBeCloseTo(b.velocity, 7)
    }
  })
})

describe('Spring retargeting, velocity preservation, and controls', () => {
  it('inherits an initial velocity even when pointing away from target', () => {
    const away = new Spring(0, { ...model(), initialVelocity: -8 }).retarget(1)
    const fromRest = new Spring(0, model()).retarget(1)
    expect(away.step(0.008)).toBeLessThan(0)
    expect(fromRest.step(0.008)).toBeGreaterThan(0)
  })

  it('preserves position and velocity continuously when retargeted mid-flight', () => {
    const s = new Spring(0, model(0.2)).retarget(100)
    s.step(0.07)
    const { position, velocity } = s
    expect(Math.abs(velocity)).toBeGreaterThan(10)

    s.retarget(-100)
    expect(s.position).toBe(position)
    expect(s.velocity).toBe(velocity)
    // Instantaneous derivative dx/dt immediately after retarget equals preserved velocity
    expect((s.step(1e-7) - position) / 1e-7).toBeCloseTo(velocity, 1)

    // Explicit velocity override
    s.retarget(30, -10)
    expect(s.target).toBe(30)
    expect(s.velocity).toBe(-10)
  })

  it('snap() immediately sets position, target, and velocity', () => {
    const s = new Spring(0, model()).retarget(100)
    s.step(0.05)
    s.snap(42)
    expect(s.position).toBe(42)
    expect(s.target).toBe(42)
    expect(s.velocity).toBe(0)
    expect(s.resting).toBe(true)

    s.snap(10, 50)
    expect(s.position).toBe(10)
    expect(s.velocity).toBe(50)
    expect(s.resting).toBe(false)
  })

  it('step(0) is a no-op and rejects invalid arguments', () => {
    const s = new Spring(5, model()).retarget(20)
    expect(s.step(0)).toBe(5)
    expect(() => s.step(-0.01)).toThrow(RangeError)
    expect(() => s.step(Number.NaN)).toThrow(RangeError)
    expect(() => s.step(Number.POSITIVE_INFINITY)).toThrow(RangeError)
    expect(() => setTimeScale(0)).toThrow(RangeError)
    expect(() => setTimeScale(-1)).toThrow(RangeError)
    expect(() => new Spring(0, { precision: 0 })).toThrow(RangeError)
    expect(() => s.configure({ stiffness: 0, damping: 10, mass: 1 })).toThrow(RangeError)
    expect(() => s.configure({ stiffness: 100, damping: -1, mass: 1 })).toThrow(RangeError)
    expect(() => s.configure({ stiffness: 100, damping: 10, mass: 0 })).toThrow(RangeError)
  })
})

describe('fromAppleSpring', () => {
  it('maps duration to angular frequency and bounce continuously across zero', () => {
    const fast = model(0, 0.4)
    const slow = model(0, 0.8)
    expect(fast.stiffness).toBeCloseTo(4 * slow.stiffness, 8)
    expect(fast.damping ** 2).toBeCloseTo(4 * fast.stiffness, 8)
    expect(model(0.1).damping).toBeLessThan(fast.damping)
    expect(model(-0.2).damping).toBeGreaterThan(fast.damping)

    // Continuity around bounce = 0
    const left = model(-1e-6).damping
    const right = model(1e-6).damping
    expect(left).toBeCloseTo(right, 3)

    expect(() => fromAppleSpring({ duration: 0, bounce: 0 })).toThrow(RangeError)
    expect(() => fromAppleSpring({ duration: 0.4, bounce: 1 })).toThrow(RangeError)
    expect(() => fromAppleSpring({ duration: 0.4, bounce: -1 })).toThrow(RangeError)
  })
})

describe('rubberBand', () => {
  it('is odd, strictly monotone, flattening, has slope c at 0, and approaches dimension', () => {
    const dim = 280
    const c = 0.55
    const r = (x: number) => rubberBand(x, dim, c)

    expect(r(0)).toBe(0)
    expect(r(-25)).toBe(-r(25))

    // Strict monotonicity and diminishing marginal gain
    let prev = 0
    let prevDelta = Infinity
    for (let x = 20; x <= 600; x += 20) {
      const cur = r(x)
      const stepDelta = cur - prev
      expect(cur).toBeGreaterThan(prev)
      expect(stepDelta).toBeLessThan(prevDelta)
      prev = cur
      prevDelta = stepDelta
    }

    // Slope at 0 equals constant
    expect(r(1e-5) / 1e-5).toBeCloseTo(c, 4)

    // Bounded asymptote
    expect(r(1e10)).toBeLessThan(dim)
    expect(r(1e10)).toBeCloseTo(dim, 4)

    expect(() => rubberBand(10, 0)).toThrow(RangeError)
    expect(() => rubberBand(10, 100, 0)).toThrow(RangeError)
  })
})

describe('project', () => {
  it('computes UIScrollView millisecond geometric series displacement', () => {
    expect(project(1000, 0.998)).toBeCloseTo(499, 6)
    expect(project(-825)).toBe(-project(825))
    expect(project(500, 0)).toBe(0)
    expect(() => project(100, 1)).toThrow(RangeError)
    expect(() => project(100, -0.1)).toThrow(RangeError)
  })
})
