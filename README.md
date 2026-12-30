# tactile-spring

Zero-dependency analytical spring physics, Apple perceptual spring curves, logarithmic rubber-banding, and interruptible React hooks.

- **879 B** gzipped core (`tactile-spring`, 1,938 B minified)
- **1,304 B** gzipped React hooks (`tactile-spring/react`, 2,561 B minified)
- **Zero** runtime dependencies, full TypeScript types, dual ESM + CJS exports

![Mid-flight retargeting comparison between tactile-spring and CSS transitions](./assets/spring-vs-css.svg)

---

## Install

```bash
npm install tactile-spring
```

`react` (`^18 || ^19`) is an optional peer dependency and is only required when importing from `tactile-spring/react`.

---

## Quick Start

### Core Physics (Framework-Agnostic)

```ts
import { Spring, fromAppleSpring, project, rubberBand } from 'tactile-spring'

const spring = new Spring(0, fromAppleSpring({ duration: 0.45, bounce: 0.2 }))
spring.retarget(240)

// Advance by any delta time in seconds — exact at 30 Hz, 60 Hz, 120 Hz, or variable rAF
spring.step(1 / 60)

// Retarget mid-flight: position and velocity stay continuous
spring.retarget(0)

// Logarithmic over-scroll resistance past a boundary
const damped = rubberBand(excessPx, 140, 0.55)

// UIScrollView-style momentum landing projection
const landingOffset = project(velocityPxPerSec, 0.998)
```

### React Hooks (Zero Per-Frame Re-Renders)

```tsx
import { useRef } from 'react'
import { fromAppleSpring, project, rubberBand } from 'tactile-spring'
import { useDrag, useSpring } from 'tactile-spring/react'

export function TactileCard({ max = 280 }: { max?: number }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const origin = useRef(0)

  const ctrl = useSpring(
    0,
    (x) => {
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`
      }
    },
    fromAppleSpring({ duration: 0.42, bounce: 0.14 }),
  )

  const bind = useDrag('x', {
    start() {
      origin.current = ctrl.spring.position
      ctrl.snap(origin.current, 0)
    },
    move({ delta }) {
      const raw = origin.current + delta
      const x =
        raw < 0
          ? rubberBand(raw, 130)
          : raw > max
            ? max + rubberBand(raw - max, 130)
            : raw
      ctrl.snap(x, 0)
    },
    end({ velocity }) {
      const projected = ctrl.spring.position + project(velocity)
      const target = projected > max / 2 ? max : 0
      ctrl.retarget(target, velocity)
    },
  })

  return <div ref={cardRef} style={{ touchAction: 'pan-y' }} {...bind} />
}
```

---

## Why Analytical Spring > Euler Integration & CSS Transitions

1. **Velocity-preserving interruptions**: CSS `cubic-bezier` transitions discard velocity on target change, creating a harsh snap when users click or reverse mid-flight. `Spring.retarget()` keeps both position and velocity $C^1$-continuous.
2. **Frame-rate independent & unconditionally stable**: Euler integration drifts with frame drops and explodes on large time steps or high stiffness. `Spring.step(dt)` evaluates the exact closed-form ODE solution for underdamped, critically damped, and overdamped regimes — with cancellation-safe real-root arithmetic (`expm1`) near critical damping.
3. **Apple perceptual parameters**: `fromAppleSpring({ duration, bounce })` maps human-friendly perceptual duration and bounce (`-1 < bounce < 1`) continuously across zero into physical `(stiffness, damping, mass)`.
4. **Imperative DOM writes**: `useSpring` drives `requestAnimationFrame` outside React state, mutating transforms directly with zero per-frame reconciliations and automatic `prefers-reduced-motion` settlement.

---

## API Reference

### `tactile-spring` (Core)

| Export | Description |
| --- | --- |
| `new Spring(initial?, options?)` | Closed-form damped harmonic oscillator (`position`, `velocity`, `target`, `resting`, `configure()`, `retarget()`, `snap()`, `step()`). |
| `fromAppleSpring({ duration, bounce })` | Converts Apple perceptual `duration` (> 0s) and `bounce` (`-1 < b < 1`) to `{ stiffness, damping, mass }`. |
| `rubberBand(distance, dimension, constant = 0.55)` | Odd, strictly monotone asymptotic resistance for signed excess past an edge. |
| `project(initialVelocity, decelerationRate = 0.998)` | UIScrollView millisecond geometric series returning projected displacement. |
| `timeScale` / `setTimeScale(value)` | Global simulation speed multiplier (shared across core and React hooks). |

### `tactile-spring/react` (Optional React 18/19 Hooks)

| Export | Description |
| --- | --- |
| `useSpring(initial, write, options?)` | Stable imperative spring controller (`spring`, `retarget`, `snap`, `stop`, `reduce`) with automatic reduced-motion settlement. |
| `useDrag(axis, handlers)` | Pointer-captured `'x' \| 'y'` drag hook with 55 ms windowed velocity sampling, stale-hold zeroing, and `[data-no-drag]` opt-out. |
| `useFrame(draw, enabled?)` | Clamped `requestAnimationFrame` loop providing `{ dt, ms, fps, reduced }`. |
| `useReducedMotion()` / `reducedMotion()` / `simulateReducedMotion(bool)` | Reactive and imperative access to `prefers-reduced-motion` plus runtime override for testing/toggles. |
| `frameDelta(ms)` | Clamps a frame interval in milliseconds to `[0, 0.05] * timeScale` seconds. |

---

## 中文简介

`tactile-spring` 是一个零依赖、基于闭式解析解（closed-form ODE）的弹簧物理与手势动效库：

- **极致轻巧**：核心物理包 gzip 仅 **879 B**，可选 React Hooks 子入口 gzip 仅 **1,304 B**，支持 ESM / CJS 与完整 TypeScript 类型。
- **任意帧率精确一致**：不依赖欧拉积分步长，在欠阻尼、临界阻尼、过阻尼及近临界区均保持数值稳定，中途打断（`retarget`）连续保留速度，无 CSS 过渡的突兀折返。
- **完整触感原语**：内置 Apple 感知参数映射（`fromAppleSpring`）、对数橡皮筋越界阻尼（`rubberBand`）、UIScrollView 惯性落点预测（`project`）、零帧重渲染 `useSpring`、指针速度采样 `useDrag` 与自动减弱动态效果（`prefers-reduced-motion`）支持。

---

## License

[MIT](./LICENSE)
