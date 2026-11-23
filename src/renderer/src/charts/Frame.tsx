import { useCallback, useRef, useState } from 'react'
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
    const f = frameRef.current
    if (!f) return
    const fr = f.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const x = Math.min(Math.max(r.left + r.width / 2 - fr.left, 50), Math.max(50, fr.width - 50))
    setTip({ x, y: r.top - fr.top, text })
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
      {frame.tip && (
        <div className="chart-tip" style={{ left: frame.tip.x, top: frame.tip.y }} role="status">
          {frame.tip.text}
        </div>
      )}
    </div>
  )
}
