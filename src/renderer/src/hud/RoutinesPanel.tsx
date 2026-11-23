import { useEffect, useState } from 'react'
import { briefingSummary, type RoutineSettings, type RoutinesState } from '@shared/routines'

const when = (ms: number): string => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** The morning briefing: schedule, run-now, and the last result (git subjects per project). */
export function RoutinesPanel(): React.JSX.Element {
  const [s, setS] = useState<RoutinesState | null>(null)
  useEffect(() => {
    void window.hub.routines.get().then(setS)
    return window.hub.routines.onState(setS)
  }, [])
  if (!s) return <p className="dim">Loading…</p>

  const save = (settings: RoutineSettings): void => {
    setS({ ...s, settings })
    void window.hub.routines.set(settings).then(setS)
  }
  const { settings, last } = s

  return (
    <div data-testid="routines-panel">
      <label className="row check">
        <input type="checkbox" checked={settings.enabled} onChange={(e) => save({ ...settings, enabled: e.target.checked })} />
        Morning briefing of git activity at
        <input
          type="time"
          data-testid="routines-time"
          value={settings.time}
          onChange={(e) => e.target.value && save({ ...settings, time: e.target.value })}
        />
      </label>
      <label className="row check">
        <input type="checkbox" checked={settings.weekdaysOnly} onChange={(e) => save({ ...settings, weekdaysOnly: e.target.checked })} />
        Weekdays only
      </label>
      <label className="row check">
        <input type="checkbox" checked={settings.toast} onChange={(e) => save({ ...settings, toast: e.target.checked })} />
        Toast when it is ready
      </label>
      <div className="row">
        <button data-testid="routines-run" disabled={s.running} onClick={() => void window.hub.routines.runNow().then(setS)}>
          {s.running ? 'Running…' : 'Run now'}
        </button>
        <span className="dim">
          {settings.lastRun ? `last run ${when(settings.lastRun)}` : 'never run'} · missed runs happen when the hub next starts
        </span>
      </div>
      {last && (
        <div data-testid="routines-last">
          <p>
            <strong>{briefingSummary(last)}</strong> <span className="dim">(since {when(last.since)})</span>
          </p>
          {last.projects.map((p) => (
            <div key={p.path}>
              <strong>{p.name}</strong>{' '}
              <span className="dim">
                {p.count} commit{p.count === 1 ? '' : 's'}
                {p.dirty > 0 ? ` · ${p.dirty} uncommitted` : ''}
              </span>
              <ul>
                {p.commits.map((c) => (
                  <li key={c.hash}>
                    <code>{c.hash}</code> {c.subject}
                  </li>
                ))}
                {p.count > p.commits.length && <li className="dim">…and {p.count - p.commits.length} more</li>}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
