/** The one shared resize handle (phase 56): drag it, use the arrow keys, double-click (or Enter) to reset. */
import { useRef } from 'react'
import { keySize, SIZES, type SizeKey } from '@shared/ui/shell'
import { getShell, setSize, useShell } from './shellStore'

interface Props {
  size: SizeKey
  /** 'x' = vertical bar that changes a width, 'y' = horizontal bar that changes a height. */
  axis: 'x' | 'y'
  /** +1: moving right / down grows the area; -1: it shrinks it (the handle is on the area's left / top). */
  grow?: 1 | -1
  /** 2 for a centred box, which grows on both sides. */
  factor?: 1 | 2
  /** The sized box is the previous sibling and only has a max-height: start from its real height. */
  limit?: boolean
  label: string
  className?: string
}

export function Splitter({ size, axis, grow = 1, factor = 1, limit, label, className }: Props): React.JSX.Element {
  const value = useShell().sizes[size]
  const drag = useRef<{ at: number; from: number } | null>(null)
  const pos = (e: React.PointerEvent): number => (axis === 'x' ? e.clientX : e.clientY)

  const move = (e: React.PointerEvent, save: boolean): void => {
    const d = drag.current
    if (d) setSize(size, d.from + (pos(e) - d.at) * grow * factor, save)
  }
  const end = (e: React.PointerEvent): void => {
    // A click without movement changes nothing.
    if (drag.current && pos(e) !== drag.current.at) move(e, true)
    drag.current = null
  }
  /** Where a drag starts: a short box under its limit would otherwise need a long dead drag to shrink. */
  const start = (el: Element): number => {
    const box = limit ? (el.previousElementSibling as HTMLElement | null)?.offsetHeight : undefined
    return box ? Math.min(box, getShell().sizes[size]) : getShell().sizes[size]
  }

  return (
    <div
      className={`splitter splitter-${axis}${className ? ` ${className}` : ''}`}
      role="separator"
      tabIndex={0}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuemin={SIZES[size].min}
      aria-valuemax={SIZES[size].max}
      aria-valuenow={value}
      data-size={size}
      title={`${label}: drag or use the arrow keys, double-click to reset`}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.focus()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { at: pos(e), from: start(e.currentTarget) }
      }}
      onPointerMove={(e) => {
        if (drag.current && pos(e) !== drag.current.at) move(e, false)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => setSize(size, SIZES[size].def)}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return
        const next = keySize(size, value, e.key, axis, grow, e.shiftKey)
        if (next === null) return
        e.preventDefault()
        e.stopPropagation()
        setSize(size, next)
      }}
    />
  )
}
