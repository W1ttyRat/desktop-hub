/** Phase 62: break reminder settings on the Mascot page, with snooze and a button that runs the whole flow. */
import { useState, useSyncExternalStore } from 'react'
import { BREAK_MINUTES_RANGE, WORK_MINUTES_RANGE, type BreakSettings } from '@shared/breaks'
import { mascotDirector } from './director'
import { loadBreakSettings, saveBreakSettings } from './useMascotHost'

interface MinutesProps {
  testId: string
  value: number
  range: { min: number; max: number }
  disabled?: boolean
  onSave: (v: number) => void
}

/** Saves only whole in-range values, so the field can be cleared while typing. */
function Minutes({ testId, value, range, disabled, onSave }: MinutesProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="number"
      data-testid={testId}
      min={range.min}
      max={range.max}
      value={draft ?? value}
      disabled={disabled}
      style={{ width: 60, marginLeft: 6 }}
      onChange={(e) => {
        setDraft(e.target.value)
        const v = Number(e.target.value)
        if (Number.isInteger(v) && v >= range.min && v <= range.max) onSave(v)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

export function BreakControls(): React.JSX.Element {
  const [s, setS] = useState<BreakSettings>(loadBreakSettings)
  const [snoozed, setSnoozed] = useState(() => mascotDirector.breaksSnoozed)
  const state = useSyncExternalStore(mascotDirector.subscribeBreak, mascotDirector.getBreakState)
  const save = (patch: Partial<BreakSettings>): void => {
    const next = { ...s, ...patch }
    saveBreakSettings(next)
    setS(next)
  }
  return (
    <div className="row" data-testid="break-settings">
      <label className="dim">
        <input type="checkbox" data-testid="break-enabled" checked={s.enabled} onChange={(e) => save({ enabled: e.target.checked })} />{' '}
        break reminders
      </label>
      <label className="dim">
        after working
        <Minutes
          testId="break-work-minutes"
          value={s.workMinutes}
          range={WORK_MINUTES_RANGE}
          disabled={!s.enabled}
          onSave={(workMinutes) => save({ workMinutes })}
        />{' '}
        min
      </label>
      <label className="dim">
        break length
        <Minutes testId="break-length-minutes" value={s.breakMinutes} range={BREAK_MINUTES_RANGE} onSave={(breakMinutes) => save({ breakMinutes })} />{' '}
        min
      </label>
      <button
        className="btn"
        onClick={() => {
          mascotDirector.snoozeBreaks()
          setSnoozed(true)
        }}
      >
        {snoozed ? 'Snoozed (30 min)' : 'Snooze 30 min'}
      </button>
      <button className="btn" data-testid="break-now" disabled={state.phase === 'running'} onClick={() => mascotDirector.triggerBreak()}>
        Remind me now
      </button>
    </div>
  )
}
