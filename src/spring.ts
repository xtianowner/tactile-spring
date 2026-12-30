/** Seconds, arbitrary distance units, velocity in units per second. Zero DOM dependencies. */
export type Physics = { stiffness: number; damping: number; mass: number }
export type AppleSpring = { duration: number; bounce: number }
export type Options = Partial<Physics> & { initialVelocity?: number; precision?: number }

export let timeScale = 1

export function setTimeScale(value: number) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError('timeScale > 0')
  timeScale = value
}

/**
 * Apple-style perceptual duration T (seconds), not a settling deadline.
 * ω₀ = 2π / T, k = m·ω₀², b = 2·m·ω₀·ζ. Bounce B and damping ratio ζ are dimensionless.
 * Continuous across B = 0; excludes ±1 (infinite or zero damping).
 */
export function fromAppleSpring({ duration, bounce }: AppleSpring): Physics {
  if (!(duration > 0 && Number.isFinite(duration) && Math.abs(bounce) < 1))
    throw new RangeError('duration > 0, -1 < bounce < 1')
  const omega = (2 * Math.PI) / duration
  const ratio = bounce >= 0 ? 1 - bounce : 1 / (1 + bounce)
  return { mass: 1, stiffness: omega ** 2, damping: 2 * ratio * omega }
}

/** Apply only to the signed excess beyond a boundary. R'(0) = constant. */
export function rubberBand(distance: number, dimension: number, constant = 0.55) {
  if (!(dimension > 0 && constant > 0)) throw new RangeError('positive dimensions required')
  const x = constant * Math.abs(distance)
  return Math.sign(distance) * dimension * (x / (dimension + x))
}

/** UIScrollView-style projection: sum_{i=1..∞} (v / 1000) · r^i. Returns displacement. */
export function project(initialVelocity: number, decelerationRate = 0.998) {
  if (!(decelerationRate >= 0 && decelerationRate < 1)) throw new RangeError('0 ≤ rate < 1')
  return ((initialVelocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

export class Spring {
  position: number
  velocity: number
  target: number
  private omega2 = 0
  private alpha = 0
  readonly precision: number

  constructor(position = 0, options: Options = {}) {
    this.position = this.target = position
    this.velocity = options.initialVelocity ?? 0
    this.precision = options.precision ?? 0.001
    if (!(this.precision > 0)) throw new RangeError('precision > 0')
    this.configure({ ...fromAppleSpring({ duration: 0.4, bounce: 0.1 }), ...options })
  }

  configure({ stiffness, damping, mass }: Physics) {
    if (!(stiffness > 0 && mass > 0 && damping >= 0 && Number.isFinite(stiffness + mass + damping)))
      throw new RangeError('invalid spring coefficients')
    this.omega2 = stiffness / mass
    this.alpha = damping / (2 * mass)
  }

  retarget(newTarget: number, optionalVelocity = this.velocity) {
    this.target = newTarget
    this.velocity = optionalVelocity
    return this
  }

  snap(position = this.target, velocity = 0) {
    this.position = this.target = position
    this.velocity = velocity
    return this
  }

  get resting() {
    return (
      Math.abs(this.position - this.target) <= this.precision &&
      Math.abs(this.velocity) <= this.precision
    )
  }

  /**
   * Exact analytical propagator for y = x - target, y'' + 2αy' + ω₀²y = 0.
   * Pass scale = 1 when the caller already supplies scaled simulation time.
   * No implicit snap: drivers choose their own visual cut-off.
   */
  step(seconds: number, scale = timeScale) {
    const t = seconds * scale
    if (t === 0) return this.position
    if (!(t > 0 && Number.isFinite(t))) throw new RangeError('invalid time step')
    const a = this.alpha
    const q = this.omega2
    const y = this.position - this.target
    const v = this.velocity
    const d = a * a - q
    let c: number
    let s: number
    if (d === 0) {
      c = Math.exp(-a * t)
      s = t * c
    } else if (d < 0) {
      const w = Math.sqrt(-d)
      const e = Math.exp(-a * t)
      c = e * Math.cos(w * t)
      s = (e * Math.sin(w * t)) / w
    } else {
      // Two real roots. Avoid cosh overflow and catastrophic cancellation near critical damping.
      const w = Math.sqrt(d)
      const slow = Math.exp((-q * t) / (a + w))
      const diff = -Math.expm1(-2 * w * t)
      c = slow * (1 - diff / 2)
      s = (slow * diff) / (2 * w)
    }
    this.position = this.target + c * y + s * (v + a * y)
    this.velocity = c * v - s * (q * y + a * v)
    return this.position
  }
}
