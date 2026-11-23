import { useEffect, useState } from 'react'
import { PanelIntro } from './Feat'
import { REPORT_SOURCES, reportSummary, SOURCE_LABEL, type ReportSettings, type ReportState, type ReportTarget } from '@shared/report'

const when = (ms: number): string => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** The daily "needs your attention" report: settings (switches per source), run-now, and the last report. */
export function ReportPanel({ onJump }: { onJump: (t: ReportTarget) => void }): React.JSX.Element {
  const [s, setS] = useState<ReportState | null>(null)
  useEffect(() => {
    void window.hub.report.get().then(setS)
    return window.hub.report.onState(setS)
  }, [])
  if (!s) return <p className="dim">Loading…</p>

  const save = (settings: ReportSettings): void => {
    setS({ ...s, settings })
    void window.hub.report.set(settings).then(setS)
  }
  const { settings, last } = s

  return (
    <div data-testid="report-panel">
      <PanelIntro>
        A once-a-day list of things waiting for you: hub tasks that need an answer, Outlook mail, missed Windows notifications, git
        activity and open todos. Pick the sources below. It runs locally and does not use Claude.
      </PanelIntro>
      <label className="row check">
        <input type="checkbox" data-testid="report-enabled" checked={settings.enabled} onChange={(e) => save({ ...settings, enabled: e.target.checked })} />
        Show this report on the first launch of each day
      </label>
      <label className="row check">
        <input
          type="checkbox"
          data-testid="report-autostart"
          disabled={!s.autoStartAvailable}
          checked={settings.autoStart}
          onChange={(e) => save({ ...settings, autoStart: e.target.checked })}
        />
        Start with Windows (hidden in the tray, the mascot sits on the desktop)
      </label>
      {!s.autoStartAvailable && <p className="dim">Auto-start is only available in the installed app, not in dev.</p>}
      <label className="row check">
        <input type="checkbox" checked={settings.toast} onChange={(e) => save({ ...settings, toast: e.target.checked })} />
        Toast when it is ready
      </label>
      <h2 className="panel-title small">Sources</h2>
      {REPORT_SOURCES.map((k) => (
        <label className="row check" key={k}>
          <input
            type="checkbox"
            data-testid={`report-src-${k}`}
            checked={settings.sources[k]}
            onChange={(e) => save({ ...settings, sources: { ...settings.sources, [k]: e.target.checked } })}
          />
          {SOURCE_LABEL[k]}
        </label>
      ))}
      <label className="row check">
        <input type="checkbox" data-testid="report-subjects" checked={settings.subjects} onChange={(e) => save({ ...settings, subjects: e.target.checked })} />
        Also read notification titles and text (mail subjects and senders)
      </label>
      <p className="dim">
        Mail = Outlook notifications still waiting in the Windows action center (needs notification access). Titles and text stay in
        memory only and are never saved or sent to Claude; without this switch only counts are used.
      </p>
      <div className="row">
        <button className="btn primary" data-testid="report-run" disabled={s.running} onClick={() => void window.hub.report.runNow().then(setS)}>
          {s.running ? 'Gathering…' : 'Run now'}
        </button>
        <span className="dim">{settings.lastRun ? `last run ${when(settings.lastRun)}` : 'never run'}</span>
      </div>
      {last && (
        <div data-testid="report-last">
          <p>
            <strong>{reportSummary(last)}</strong> <span className="dim">({when(last.at)})</span>
          </p>
          {last.cards.map((c) => (
            <div className="report-card" key={c.source} data-testid={`report-card-${c.source}`}>
              <strong>{c.title}</strong> <span className="dim">{c.error ? '' : c.count}</span>
              {c.error && <p className="error">{c.error}</p>}
              <ul>
                {c.items.map((i) => (
                  <li key={i.id}>
                    <button className="report-link" onClick={() => onJump(i.target)}>
                      {i.text}
                    </button>
                    {i.detail && <span className="dim"> {i.detail}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
