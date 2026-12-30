import { useState, type ReactNode } from 'react'

type RecipeKey = 'core' | 'react' | 'drag'

const RECIPES: Record<RecipeKey, { label: string; code: string }> = {
  core: {
    label: 'Core Physics',
    code: `import { Spring, fromAppleSpring } from 'tactile-spring'

const spring = new Spring(0, fromAppleSpring({
  duration: 0.45,
  bounce: 0.2,
}))

spring.retarget(240)
spring.step(1 / 60)

// Interrupt mid-flight: position & velocity remain continuous
spring.retarget(0)
console.log(spring.position, spring.velocity)`,
  },
  react: {
    label: 'React Hook',
    code: `import { useRef } from 'react'
import { fromAppleSpring } from 'tactile-spring'
import { useSpring } from 'tactile-spring/react'

export function TogglePill({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const spring = useSpring(
    0,
    (x) => {
      if (ref.current) ref.current.style.transform = \`translate3d(\${x}px, 0, 0)\`
    },
    fromAppleSpring({ duration: 0.4, bounce: 0.15 }),
  )

  return (
    <div ref={ref} onClick={() => spring.retarget(open ? 0 : 180)} />
  )
}`,
  },
  drag: {
    label: 'Drag + Rubber Band',
    code: `import { project, rubberBand } from 'tactile-spring'
import { useDrag, useSpring } from 'tactile-spring/react'

const spring = useSpring(0, (x) => {
  card.style.transform = \`translate3d(\${x}px, 0, 0)\`
})

const bind = useDrag('x', {
  start: () => spring.snap(spring.spring.position, 0),
  move: ({ delta }) => {
    const raw = origin + delta
    const x = raw < 0 ? rubberBand(raw, 130) : Math.min(raw, max)
    spring.snap(x, 0)
  },
  end: ({ velocity }) => {
    const projected = spring.spring.position + project(velocity)
    const target = projected > max / 2 ? max : 0
    spring.retarget(target, velocity)
  },
})`,
  },
}

const API_ITEMS = [
  {
    sig: 'new Spring(initial?, options?)',
    desc: 'Exact closed-form ODE solver with retarget(), snap(), step(dt), configure(), and resting.',
  },
  {
    sig: 'fromAppleSpring({ duration, bounce })',
    desc: 'Maps Apple perceptual duration and bounce (-1 < b < 1) into stiffness, damping, and mass.',
  },
  {
    sig: 'rubberBand(excess, dimension, c?)',
    desc: 'Odd, strictly monotone asymptotic resistance curve for dragging past boundaries.',
  },
  {
    sig: 'project(velocity, rate?)',
    desc: 'UIScrollView geometric deceleration projection returning resting displacement.',
  },
  {
    sig: 'useSpring(initial, write, options?)',
    desc: 'Imperative 60/120fps rAF driver writing directly to the DOM with zero per-frame React re-renders.',
  },
  {
    sig: 'useDrag(axis, handlers)',
    desc: 'Pointer-captured drag with 55ms windowed velocity sampling, stale-hold reset, and [data-no-drag].',
  },
]

function highlightLine(line: string): ReactNode[] {
  const commentIdx = line.indexOf('//')
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : ''

  const tokenRe =
    /('(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\b(?:import|from|export|const|let|return|new|function|if|type)\b|\b\d+(?:\.\d+)?\b)/g

  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = tokenRe.exec(codePart)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(codePart.slice(lastIndex, match.index))
    }
    const tok = match[0]
    let cls = 'tok-kw'
    if (tok.startsWith("'") || tok.startsWith('`')) cls = 'tok-str'
    else if (/^\d/.test(tok)) cls = 'tok-num'
    nodes.push(
      <span key={key++} className={cls}>
        {tok}
      </span>,
    )
    lastIndex = match.index + tok.length
  }

  if (lastIndex < codePart.length) {
    nodes.push(codePart.slice(lastIndex))
  }
  if (commentPart) {
    nodes.push(
      <span key={key++} className="tok-com">
        {commentPart}
      </span>,
    )
  }
  return nodes
}

export function RecipesSection() {
  const [tab, setTab] = useState<RecipeKey>('core')
  const [copied, setCopied] = useState(false)

  const current = RECIPES[tab]

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(current.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore if clipboard blocked
    }
  }

  return (
    <section className="section" aria-labelledby="api-heading">
      <div className="section-head">
        <div>
          <h2 id="api-heading" className="section-title">
            Minimal API &amp; Copyable Recipes
          </h2>
          <p className="section-lead">
            Import the zero-dependency physics core anywhere, or add the React hooks entrypoint for
            imperative DOM animation and reduced-motion support.
          </p>
        </div>
      </div>

      <div className="code-card">
        <div className="code-bar">
          <div className="code-tabs" role="tablist" aria-label="Code recipes">
            {(Object.keys(RECIPES) as RecipeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className="code-tab"
                data-active={tab === key}
                onClick={() => {
                  setTab(key)
                  setCopied(false)
                }}
              >
                {RECIPES[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="copy-btn" onClick={copyCode}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <pre className="code-pre">
          <code>
            {current.code.split('\n').map((line, i) => (
              <div key={i}>{line ? highlightLine(line) : '\u00A0'}</div>
            ))}
          </code>
        </pre>
      </div>

      <div className="api-grid">
        {API_ITEMS.map((item) => (
          <div key={item.sig} className="api-item">
            <div className="api-sig">{item.sig}</div>
            <p className="api-desc">{item.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
