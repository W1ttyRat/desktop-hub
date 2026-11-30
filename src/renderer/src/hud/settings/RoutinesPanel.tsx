import { useEffect, useState } from 'react'
import { PanelIntro } from '../common/Feat'
import { briefingSummary, type RoutineSettings, type RoutinesState } from '@shared/notifications/routines'
import { Field, SectionCard, Toggle } from '../../ui/controls'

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
    <div className="ui-stack" data-testid="routines-panel">
      <SectionCard title="Daily git summary">
      <PanelIntro
        more={
          <>
            <p>
              Every run looks at each of your projects with plain git: new commits since the last run and files with uncommitted changes.
              It never calls Claude.
            </p>
            <p>
              If the PC was off or the hub was closed at the chosen time, the run is not lost: the hub does it as soon as it starts the
              next time (a "missed run").
            </p>
          </>
        }
      >
        A daily summary of what changed in your projects: new commits and uncommitted changes since the last run.
      </PanelIntro>
        <Toggle label="Run the git summary every day" checked={settings.enabled} onChange={(enabled) => save({ ...settings, enabled })} />
        <Field label="Run at" htmlFor="routines-time">
          <input
            id="routines-time"
            type="time"
            className="ui-input"
            data-testid="routines-time"
            value={settings.time}
            onChange={(e) => e.target.value && save({ ...settings, time: e.target.value })}
          />
        </Field>
        <Toggle label="Weekdays only" checked={settings.weekdaysOnly} onChange={(weekdaysOnly) => save({ ...settings, weekdaysOnly })} />
        <Toggle label="Show a Windows notification when the summary is ready" checked={settings.toast} onChange={(toast) => save({ ...settings, toast })} />
        <div className="row">
          <button className="btn primary" data-testid="routines-run" disabled={s.running} onClick={() => void window.hub.routines.runNow().then(setS)}>
            {s.running ? 'Running…' : 'Run now'}
          </button>
          <span className="dim">
            {settings.lastRun ? `last run ${when(settings.lastRun)}` : 'never run'} · if the hub was closed at that time, it runs on the next start
          </span>
        </div>
      </SectionCard>
      {last && (
        <SectionCard title="Last summary">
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
        </SectionCard>
      )}
    </div>
  )
}
