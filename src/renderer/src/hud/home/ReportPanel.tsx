import { useEffect, useState } from 'react'
import { PanelIntro } from '../common/Feat'
import { REPORT_SOURCES, reportSummary, SOURCE_LABEL, type ReportSettings, type ReportState, type ReportTarget } from '@shared/notifications/report'
import { SectionCard, Toggle } from '../../ui/controls'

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
    <div className="ui-stack" data-testid="report-panel">
      <SectionCard title="Latest report">
        <PanelIntro>
          A once-a-day list of things waiting for you: hub tasks that need an answer, Outlook mail, missed Windows notifications, git
          activity and open todos. Pick the sources below. It runs locally and does not use Claude.
        </PanelIntro>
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
      </SectionCard>
      <SectionCard title="When it runs">
        <Toggle
          label="Show this report on the first launch of each day"
          testId="report-enabled"
          checked={settings.enabled}
          onChange={(enabled) => save({ ...settings, enabled })}
        />
        <Toggle
          label="Start with Windows (hidden in the tray, the mascot sits on the desktop)"
          help={s.autoStartAvailable ? undefined : 'Auto-start is only available in the installed app, not in dev.'}
          testId="report-autostart"
          disabled={!s.autoStartAvailable}
          checked={settings.autoStart}
          onChange={(autoStart) => save({ ...settings, autoStart })}
        />
        <Toggle label="Toast when it is ready" checked={settings.toast} onChange={(toast) => save({ ...settings, toast })} />
      </SectionCard>
      <SectionCard title="Sources">
        {REPORT_SOURCES.map((k) => (
          <Toggle
            key={k}
            label={SOURCE_LABEL[k]}
            testId={`report-src-${k}`}
            checked={settings.sources[k]}
            onChange={(v) => save({ ...settings, sources: { ...settings.sources, [k]: v } })}
          />
        ))}
        <Toggle
          label="Also read notification titles and text (mail subjects and senders)"
          help="Mail = Outlook notifications still waiting in the Windows action center (needs notification access). Titles and text stay in memory only and are never saved or sent to Claude; without this switch only counts are used."
          testId="report-subjects"
          checked={settings.subjects}
          onChange={(subjects) => save({ ...settings, subjects })}
        />
      </SectionCard>
    </div>
  )
}
