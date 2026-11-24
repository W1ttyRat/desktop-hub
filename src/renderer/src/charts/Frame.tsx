import { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { moveSettings } from '../mascot/roamSettings'

/** Animations are off when the OS asks for reduced motion or the mascot's "calm" switch is on. */
export function reduceMotion(): boolean {
  try {
    return moveSettings.calm || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

interface Tip {
  x: number
  y: number
  below: boolean
  text: string
}

export interface MarkProps {
  tabIndex: 0
  role: 'img'
  'aria-label': string
  onMouseEnter: (e: React.MouseEvent<Element>) => void
  onMouseLeave: () => void
  onFocus: (e: React.FocusEvent<Element>) => void
  onBlur: () => void
}

export interface ChartFrame {
  frameRef: React.RefObject<HTMLDivElement | null>
  mark: (text: string) => MarkProps
  tip: Tip | null
}

/** Owns one HTML tooltip shown from both hover and keyboard focus of any mark inside the frame. */
export function useChartFrame(): ChartFrame {
  const frameRef = useRef<HTMLDivElement | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const show = useCallback((el: Element, text: string): void => {
    // Viewport coordinates: the tip is portalled to <body> so panel overflow and neighbouring panels can't clip or cover it.
    const r = el.getBoundingClientRect()
    const half = Math.min(140, text.length * 3.6 + 12)
    const x = Math.min(Math.max(r.left + r.width / 2, half + 4), Math.max(half + 4, window.innerWidth - half - 4))
    const below = r.top < 40
    setTip({ x, y: below ? r.bottom : r.top, below, text })
  }, [])
  const hide = useCallback(() => setTip(null), [])
  const mark = useCallback(
    (text: string): MarkProps => ({
      tabIndex: 0,
      role: 'img',
      'aria-label': text,
      onMouseEnter: (e) => show(e.currentTarget, text),
      onMouseLeave: hide,
      onFocus: (e) => show(e.currentTarget, text),
      onBlur: hide
    }),
    [show, hide]
  )
  return { frameRef, mark, tip }
}

export function Frame({
  frame, className, title, children, legend
}: {
  frame: ChartFrame
  className?: string
  title: string
  children: React.ReactNode
  legend?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={`chart ${reduceMotion() ? 'calm' : ''} ${className ?? ''}`} ref={frame.frameRef} role="group" aria-label={title}>
      {children}
      {legend && <div className="chart-legend">{legend}</div>}
      {frame.tip &&
        createPortal(
          <div className={`chart-tip${frame.tip.below ? ' below' : ''}`} style={{ left: frame.tip.x, top: frame.tip.y }} role="status">
            {frame.tip.text}
          </div>,
          document.body
        )}
    </div>
  )
}
