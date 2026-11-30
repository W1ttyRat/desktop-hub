/** Phase 62: the break offer, countdown and "over" card. Used in the HUD and in the desktop pet window. */
import { useEffect, useState } from 'react'
import { formatCountdown, type BreakAction, type BreakState } from '@shared/pet/breaks'
import './breakCard.css'

function TimeLeft({ endsAt }: { endsAt: number }): React.JSX.Element {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  return (
    <span className="break-time" data-testid="break-time">
      {formatCountdown(endsAt - now)}
    </span>
  )
}

interface Props {
  state: BreakState
  onAction: (a: BreakAction) => void
  className?: string
}

export function BreakCard({ state, onAction, className = '' }: Props): React.JSX.Element | null {
  if (state.phase === 'none') return null
  const button = (action: BreakAction, label: string, primary = false): React.JSX.Element => (
    <button type="button" className={primary ? 'primary' : ''} data-testid={`break-${action}`} onClick={() => onAction(action)}>
      {label}
    </button>
  )
  return (
    <div className={`break-card ${className}`} role="group" aria-label="Break" data-testid="break-card" data-phase={state.phase}>
      {/* Only the text that changes once per phase is announced, not every second of the countdown. */}
      <span aria-live="polite">{state.phase === 'offer' ? 'Time for a break?' : state.phase === 'over' ? 'Break is over' : 'On a break'}</span>
      {state.phase === 'running' && <TimeLeft key={state.endsAt} endsAt={state.endsAt} />}
      <span className="break-buttons">
        {state.phase === 'offer' && (
          <>
            {button('start', 'Start break', true)}
            {button('snooze', 'Snooze')}
          </>
        )}
        {state.phase === 'running' && (
          <>
            {button('play', 'Play', true)}
            {button('cancel', 'Cancel')}
          </>
        )}
        {state.phase === 'over' && button('dismiss', 'OK', true)}
      </span>
    </div>
  )
}
