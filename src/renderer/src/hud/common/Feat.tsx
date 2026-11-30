import { useState } from 'react'
import { usesClaude, type FeatureId } from '@shared/ui/features'

/** Label of a feature; in dev builds, features that call Claude get a distinct color and a small "Claude" tag. */
export function Feat({ id, children }: { id: FeatureId; children: React.ReactNode }): React.JSX.Element {
  if (!import.meta.env.DEV || !usesClaude(id)) return <>{children}</>
  return (
    <span className="uses-claude" data-testid={`uses-claude-${id}`}>
      {children}
      <span className="claude-tag">Claude</span>
    </span>
  )
}

/** One plain-language line under a panel title, with an optional "?" that expands a longer explanation. */
export function PanelIntro({ children, more }: { children: React.ReactNode; more?: React.ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div className="panel-intro" data-testid="panel-intro">
      <p className="dim">
        {children}
        {more && (
          <button className="info-btn" aria-expanded={open} aria-label="More information" onClick={() => setOpen(!open)}>
            ?
          </button>
        )}
      </p>
      {more && open && <div className="info-pop">{more}</div>}
    </div>
  )
}
