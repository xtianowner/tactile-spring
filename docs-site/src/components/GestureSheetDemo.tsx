import { useEffect, useRef, useState } from 'react'
import { fromAppleSpring, project, rubberBand } from 'tactile-spring'
import {
  simulateReducedMotion,
  useDrag,
  useReducedMotion,
  useSpring,
} from 'tactile-spring/react'

const STOPS = ['Start', 'Center', 'End'] as const

export function GestureSheetDemo() {
  const railRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const projRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)

  const [maxTravel, setMaxTravel] = useState(480)
  const [activeStop, setActiveStop] = useState(0)
  const [projVisible, setProjVisible] = useState(false)
  const reduced = useReducedMotion()

  const originX = useRef(0)
  const hideTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const rail = railRef.current
    const card = cardRef.current
    if (!rail || !card) return
    const measure = () => {
      const inner = rail.clientWidth - 36 - card.offsetWidth
      setMaxTravel(Math.max(80, inner))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(rail)
    ro.observe(card)
    return () => ro.disconnect()
  }, [])

  const stopPositions = [0, maxTravel / 2, maxTravel]

  const ctrl = useSpring(
    0,
    (x) => {
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
      }
      if (readoutRef.current) {
        const overscroll = x < 0 ? x : x > maxTravel ? x - maxTravel : 0
        const status =
          Math.abs(overscroll) > 1
            ? `rubberBand ${overscroll > 0 ? '+' : ''}${Math.round(overscroll)}px`
            : `x ${Math.round(x)}px · v ${Math.round(ctrl.spring.velocity)}px/s`
        readoutRef.current.textContent = status
      }
    },
    fromAppleSpring({ duration: 0.42, bounce: 0.14 }),
  )

  // Keep active detent aligned when viewport resizes
  useEffect(() => {
    ctrl.retarget(stopPositions[activeStop])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxTravel])

  const clampRubber = (raw: number) => {
    if (raw < 0) return rubberBand(raw, 130, 0.55)
    if (raw > maxTravel) return maxTravel + rubberBand(raw - maxTravel, 130, 0.55)
    return raw
  }

  const drag = useDrag('x', {
    start() {
      // Pick up mid-flight at current position with zero discontinuity
      originX.current = ctrl.spring.position
      ctrl.snap(originX.current, 0)
    },
    move({ delta }) {
      ctrl.snap(clampRubber(originX.current + delta), 0)
    },
    end({ velocity, cancelled }) {
      const current = ctrl.spring.position
      const v = cancelled ? 0 : velocity
      const projected = current + project(v, 0.998)

      // Show projected landing dot briefly
      if (projRef.current && cardRef.current && Math.abs(v) > 80) {
        const clampedDot = Math.max(-12, Math.min(maxTravel + 12, projected))
        projRef.current.style.left = `${18 + cardRef.current.offsetWidth / 2 + clampedDot}px`
        setProjVisible(true)
        window.clearTimeout(hideTimer.current)
        hideTimer.current = window.setTimeout(() => setProjVisible(false), 650)
      }

      // Choose nearest detent to projected landing position
      let bestIdx = 0
      let bestDist = Infinity
      stopPositions.forEach((pos, idx) => {
        const d = Math.abs(pos - projected)
        if (d < bestDist) {
          bestDist = d
          bestIdx = idx
        }
      })
      setActiveStop(bestIdx)
      ctrl.retarget(stopPositions[bestIdx], v)
    },
  })

  const jumpTo = (idx: number) => {
    setActiveStop(idx)
    ctrl.retarget(stopPositions[idx])
  }

  return (
    <section className="section" aria-labelledby="gesture-heading">
      <div className="section-head">
        <div>
          <h2 id="gesture-heading" className="section-title">
            Interruptible Gesture &amp; Rubber-Band Sheet
          </h2>
          <p className="section-lead">
            Pull past the dashed bounds to feel logarithmic resistance, flick to project momentum
            onto the next detent, or catch the card mid-flight.
          </p>
        </div>
      </div>

      <div className="stage-card sheet-stage">
        <div ref={railRef} className="rail-wrap">
          <div className="rail-bounds" aria-hidden="true" />
          {[0, 0.5, 1].map((ratio, i) => (
            <div
              key={STOPS[i]}
              className="rail-detent"
              style={{
                left: `calc(18px + ${cardRef.current ? cardRef.current.offsetWidth / 2 : 76}px + ${
                  ratio * maxTravel
                }px)`,
              }}
              aria-hidden="true"
            />
          ))}
          <div ref={projRef} className="rail-projection" data-visible={projVisible} aria-hidden="true" />

          <div ref={cardRef} className="drag-card" {...drag}>
            <div className="drag-card-top">
              <span>{STOPS[activeStop]}</span>
              <span className="drag-card-grip" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
            <span ref={readoutRef} className="drag-card-sub mono-num">
              x 0px · v 0px/s
            </span>
          </div>
        </div>

        <div className="stage-footer">
          <div className="detent-pills" role="group" aria-label="Snap detents">
            {STOPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                className="seg-btn"
                data-active={activeStop === idx}
                onClick={() => jumpTo(idx)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="toggle-chip"
            data-active={reduced}
            onClick={() => simulateReducedMotion(!reduced)}
          >
            <span>Reduced motion: {reduced ? 'On' : 'Off'}</span>
          </button>
        </div>
      </div>
    </section>
  )
}
