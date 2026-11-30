import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** Draws the amber signal edge (top-left): where you are, or what needs your eyes. */
  live?: boolean
  /** Mirrors the chamfer (top-left and bottom-right cut). */
  flip?: boolean
  className?: string
  /** Pad the content (default). Turn off when the child lays out its own padding. */
  padded?: boolean
}

/** Chamfered panel with a bordered diagonal. The shape lives in CSS (`.frame`); see theme tokens `--c`, `--edge`. */
export function Frame({ children, live = false, flip = false, className = '', padded = true }: Props): React.JSX.Element {
  const cls = ['frame', live ? 'live' : '', flip ? 'flip' : '', className].filter(Boolean).join(' ')
  return <div className={cls}>{padded ? <div className="frame-in">{children}</div> : children}</div>
}
