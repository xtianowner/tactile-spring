import { useEffect, useRef, useState } from 'react'
import { fromAppleSpring } from 'tactile-spring'
import { useReducedMotion, useSpring } from 'tactile-spring/react'

const PRESETS = [
  { label: 'Snappy', duration: 0.32, bounce: 0.12 },
  { label: 'Smooth', duration: 0.52, bounce: 0 },
  { label: 'Bouncy', duration: 0.62, bounce: 0.38 },
] as const

export function SpringVsCssDemo() {
  const trackRef = useRef<HTMLDivElement>(null)
  const springPuckRef = useRef<HTMLDivElement>(null)
  const velRef = useRef<HTMLSpanElement>(null)

  const [travel, setTravel] = useState(640)
  const [atEnd, setAtEnd] = useState(false)
  const [duration, setDuration] = useState(0.55)
  const [bounce, setBounce] = useState(0.22)
  const [bursting, setBursting] = useState(false)
  const reduced = useReducedMotion()

  const timersRef = useRef<number[]>([])

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const measure = () => setTravel(Math.max(120, el.clientWidth - 12 - 40))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const springCtrl = useSpring(
    0,
    (x) => {
      if (springPuckRef.current) {
        springPuckRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
      }
      if (velRef.current) {
        velRef.current.textContent = `v = ${Math.round(springCtrl.spring.velocity)} px/s`
      }
    },
    fromAppleSpring({ duration, bounce }),
  )

  useEffect(() => {
    springCtrl.spring.configure(fromAppleSpring({ duration, bounce }))
  }, [duration, bounce, springCtrl])

  useEffect(() => {
    springCtrl.retarget(atEnd ? travel : 0)
  }, [atEnd, travel, springCtrl])

  useEffect(() => {
    return () => timersRef.current.forEach((id) => window.clearTimeout(id))
  }, [])

  const toggle = () => {
    setAtEnd((prev) => !prev)
  }

  const rapidFlip = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
    setBursting(true)
    setAtEnd((prev) => !prev)
    timersRef.current.push(
      window.setTimeout(() => setAtEnd((prev) => !prev), 155),
      window.setTimeout(() => setAtEnd((prev) => !prev), 320),
      window.setTimeout(() => setBursting(false), 360),
    )
  }

  return (
    <section className="section" aria-labelledby="race-heading">
      <div className="section-head">
        <div>
          <h2 id="race-heading" className="section-title">
            Apple Perceptual Spring vs CSS <code>cubic-bezier</code>
          </h2>
          <p className="section-lead">
            Tap rapidly mid-flight. CSS restarts from zero velocity on reversal; an analytical
            spring carries velocity smoothly through every interruption.
          </p>
        </div>
      </div>

      <div className="stage-card race-stage">
        <div className="race-tracks">
          <div className="race-row">
            <div className="race-row-head">
              <span className="race-label">
                <span className="swatch swatch-spring" />
                <span>tactile-spring</span>
              </span>
              <span ref={velRef} className="mono-num" style={{ color: 'var(--text-tertiary)' }}>
                v = 0 px/s
              </span>
            </div>
            <div ref={trackRef} className="race-track" onClick={toggle}>
              <div ref={springPuckRef} className="race-puck race-puck-spring" />
            </div>
          </div>

          <div className="race-row">
            <div className="race-row-head">
              <span className="race-label">
                <span className="swatch swatch-css" />
                <span>CSS cubic-bezier(0.22, 1, 0.36, 1)</span>
              </span>
              <span className="mono-num" style={{ color: 'var(--text-tertiary)' }}>
                resets velocity on reverse
              </span>
            </div>
            <div className="race-track" onClick={toggle}>
              <div
                className="race-puck race-puck-css"
                style={{
                  transform: `translate3d(${atEnd ? travel : 0}px, 0, 0)`,
                  transition: reduced
                    ? 'none'
                    : `transform ${duration.toFixed(2)}s cubic-bezier(0.22, 1, 0.36, 1)`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="race-controls">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={toggle}>
              Retarget
            </button>
            <button type="button" className="btn-secondary" onClick={rapidFlip} disabled={bursting}>
              Rapid Flip 3×
            </button>
          </div>

          <div className="detent-pills" role="group" aria-label="Spring presets">
            {PRESETS.map((p) => {
              const active =
                Math.abs(duration - p.duration) < 0.015 && Math.abs(bounce - p.bounce) < 0.015
              return (
                <button
                  key={p.label}
                  type="button"
                  className="seg-btn"
                  data-active={active}
                  onClick={() => {
                    setDuration(p.duration)
                    setBounce(p.bounce)
                  }}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="sliders">
          <label className="slider-field">
            <span className="slider-head">
              <span>duration</span>
              <strong className="mono-num">{duration.toFixed(2)}s</strong>
            </span>
            <input
              type="range"
              min={0.2}
              max={1.1}
              step={0.02}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>

          <label className="slider-field">
            <span className="slider-head">
              <span>bounce</span>
              <strong className="mono-num">{bounce.toFixed(2)}</strong>
            </span>
            <input
              type="range"
              min={-0.5}
              max={0.6}
              step={0.02}
              value={bounce}
              onChange={(e) => setBounce(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
    </section>
  )
}
