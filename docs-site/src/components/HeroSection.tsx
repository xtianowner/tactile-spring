import { useRef, useState, type PointerEvent } from 'react'
import { fromAppleSpring } from 'tactile-spring'
import { useSpring } from 'tactile-spring/react'

type HeroSectionProps = {
  coreGzipLabel: string
}

export function HeroSection({ coreGzipLabel }: HeroSectionProps) {
  const [copied, setCopied] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<SVGLineElement>(null)
  const speedRef = useRef<HTMLSpanElement>(null)

  const posRef = useRef({ x: 0, y: 0 })
  const dragRef = useRef<{
    id: number
    startX: number
    startY: number
    originX: number
    originY: number
    samples: Array<[number, number, number]>
  } | null>(null)

  const paint = () => {
    const { x, y } = posRef.current
    if (pillRef.current) {
      pillRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
    }
    if (lineRef.current && stageRef.current) {
      const cx = stageRef.current.clientWidth / 2
      const cy = stageRef.current.clientHeight / 2
      lineRef.current.setAttribute('x1', String(cx))
      lineRef.current.setAttribute('y1', String(cy))
      lineRef.current.setAttribute('x2', String(cx + x))
      lineRef.current.setAttribute('y2', String(cy + y))
      const dist = Math.hypot(x, y)
      lineRef.current.style.opacity = dist > 2 ? '0.45' : '0'
    }
    if (speedRef.current) {
      const speed = Math.round(Math.hypot(springX.spring.velocity, springY.spring.velocity))
      speedRef.current.textContent = `${speed} px/s`
    }
  }

  const physics = fromAppleSpring({ duration: 0.48, bounce: 0.3 })
  const springX = useSpring(
    0,
    (x) => {
      posRef.current.x = x
      paint()
    },
    physics,
  )
  const springY = useSpring(
    0,
    (y) => {
      posRef.current.y = y
      paint()
    },
    physics,
  )

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText('npm install tactile-spring')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    // Catch mid-flight cleanly at exact current position
    const cx = springX.spring.position
    const cy = springY.spring.position
    springX.snap(cx, 0)
    springY.snap(cy, 0)
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: cx,
      originY: cy,
      samples: [[e.timeStamp, e.clientX, e.clientY]],
    }
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d || d.id !== e.pointerId) return
    const nextX = d.originX + (e.clientX - d.startX)
    const nextY = d.originY + (e.clientY - d.startY)
    const pts = d.samples
    while (pts.length > 1 && e.timeStamp - pts[1][0] > 55) pts.shift()
    pts.push([e.timeStamp, e.clientX, e.clientY])
    springX.snap(nextX, 0)
    springY.snap(nextY, 0)
  }

  const finishDrag = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = dragRef.current
    if (!d || d.id !== e.pointerId) return
    dragRef.current = null
    const pts = d.samples
    const last = pts[pts.length - 1]
    const first = pts[0]
    const stale = e.timeStamp - last[0] > 90
    const dt = e.timeStamp - first[0]
    const vx = stale || dt <= 0 || cancelled ? 0 : ((e.clientX - first[1]) * 1000) / dt
    const vy = stale || dt <= 0 || cancelled ? 0 : ((e.clientY - first[2]) * 1000) / dt
    springX.retarget(0, vx)
    springY.retarget(0, vy)
  }

  return (
    <section aria-labelledby="hero-heading">
      <h1 id="hero-heading" className="hero-title">
        Springs that carry momentum.
      </h1>
      <p className="hero-sub">
        Exact closed-form spring physics, Apple perceptual curves, rubber-banding, and
        interruptible React hooks — zero runtime dependencies.
      </p>

      <div className="hero-bar">
        <button type="button" className="install-pill" onClick={copyInstall}>
          <span className="install-prompt">$</span>
          <span>npm install tactile-spring</span>
          <span className="install-copy">{copied ? 'Copied' : 'Copy'}</span>
        </button>
        <div className="stat-badge">
          <strong>{coreGzipLabel}</strong>
          <span>core gzip</span>
        </div>
        <div className="stat-badge">
          <strong>0</strong>
          <span>dependencies</span>
        </div>
      </div>

      <div ref={stageRef} className="stage-card hero-stage">
        <svg className="hero-tether" aria-hidden="true">
          <line
            ref={lineRef}
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            opacity="0"
          />
        </svg>
        <div className="hero-anchor" aria-hidden="true" />
        <div
          ref={pillRef}
          className="hero-pill"
          role="slider"
          aria-label="Interactive throwable spring pill"
          aria-valuetext="Draggable spring object"
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          onLostPointerCapture={(e) => finishDrag(e, true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') springX.retarget(0, 1400)
            if (e.key === 'ArrowLeft') springX.retarget(0, -1400)
            if (e.key === 'ArrowUp') springY.retarget(0, -1000)
            if (e.key === 'ArrowDown') springY.retarget(0, 1000)
          }}
        >
          <span className="pill-dot" />
          <span>Fling me</span>
        </div>

        <div className="stage-meta">
          <span>Drag anywhere, throw, or catch mid-flight</span>
          <span ref={speedRef} className="mono-num">
            0 px/s
          </span>
        </div>
      </div>
    </section>
  )
}
