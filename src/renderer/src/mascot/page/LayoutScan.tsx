/** Phase 67, design C "Anatomy scan": parts of the live mascot are labelled; each label opens its settings. */
import { useLayoutEffect, useRef, useState } from 'react'
import { Mascot } from '../Mascot'
import { SpeechBubble } from '../SpeechBubble'
import type { AnimationTest } from '../useAnimationTest'
import { Card, type CardId } from './cards'
import { CharacterPicker } from './parts'

interface Part {
  id: string
  name: string
  hint: string
  side: 'left' | 'right'
  /** Label height and the point it connects to, as fractions: of the blueprint, and of the figure canvas. */
  top: number
  x: number
  y: number
  cards: CardId[]
}

const PARTS: Part[] = [
  { id: 'mind', name: 'Mind', hint: 'Reactions', side: 'left', top: 0.12, x: 0.5, y: 0.2, cards: ['bond', 'claude', 'you'] },
  { id: 'voice', name: 'Voice', hint: 'Speech and breaks', side: 'right', top: 0.2, x: 0.51, y: 0.42, cards: ['speech', 'breaks'] },
  { id: 'form', name: 'Form', hint: 'Look and size', side: 'left', top: 0.42, x: 0.47, y: 0.55, cards: ['look', 'size', 'packs'] },
  { id: 'reach', name: 'Reach', hint: 'Desktop pet', side: 'right', top: 0.47, x: 0.62, y: 0.62, cards: ['pet', 'companion'] },
  { id: 'stride', name: 'Stride', hint: 'Movement', side: 'left', top: 0.72, x: 0.46, y: 0.88, cards: ['movement'] },
  { id: 'diag', name: 'Diagnostics', hint: 'Test lab', side: 'right', top: 0.74, x: 0.54, y: 0.74, cards: ['anims', 'events'] }
]

interface Wire {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Lines from each label to its point on the figure, re-measured when the blueprint or the figure resizes. */
function useWires(): [React.RefObject<HTMLDivElement | null>, Wire[]] {
  const ref = useRef<HTMLDivElement>(null)
  const [wires, setWires] = useState<Wire[]>([])
  useLayoutEffect(() => {
    const root = ref.current
    const figure = root?.querySelector('canvas')
    if (!root || !figure) return
    const measure = (): void => {
      const box = root.getBoundingClientRect()
      const fig = figure.getBoundingClientRect()
      setWires(
        PARTS.flatMap((p) => {
          const el = root.querySelector(`[data-part="${p.id}"]`)
          if (!el) return []
          const r = el.getBoundingClientRect()
          return [
            {
              id: p.id,
              x1: (p.side === 'left' ? r.right : r.left) - box.left,
              y1: r.top + r.height / 2 - box.top,
              x2: fig.left + fig.width * p.x - box.left,
              y2: fig.top + fig.height * p.y - box.top
            }
          ]
        })
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(figure)
    measure()
    return () => observer.disconnect()
  }, [])
  return [ref, wires]
}

export function LayoutScan({ test }: { test: AnimationTest }): React.JSX.Element {
  const [selected, setSelected] = useState('mind')
  const [ref, wires] = useWires()
  const part = PARTS.find((p) => p.id === selected) ?? PARTS[0]
  return (
    <div className="mp-scan">
      <div className="mp-scan-left">
        <div className="mp-blueprint" ref={ref}>
          <div className="mp-sweep" aria-hidden="true" />
          <div className="mp-figure">
            <Mascot controller={test.preview} />
          </div>
          <svg aria-hidden="true">
            {wires.map((w) => (
              <g key={w.id} className={w.id === part.id ? 'on' : ''}>
                <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
                <circle cx={w.x2} cy={w.y2} r={4} />
              </g>
            ))}
          </svg>
          {PARTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`mp-part ${p.side}`}
              data-part={p.id}
              data-testid={`mascot-part-${p.id}`}
              aria-pressed={p.id === part.id}
              style={{ top: `${p.top * 100}%` }}
              onClick={() => setSelected(p.id)}
            >
              <b>{p.name}</b>
              <small>{p.hint}</small>
            </button>
          ))}
        </div>
        <SpeechBubble />
        <CharacterPicker />
      </div>
      <div className="mp-scan-cards">
        {part.cards.map((id) => (
          <Card key={id} id={id} test={test} />
        ))}
      </div>
    </div>
  )
}
