import { useState } from 'react'
import { PERIODS, type StatsData, type StatsPeriod } from '@shared/metrics/stats'
import { PanelIntro } from '../common/Feat'
import { useStats } from './useStats'
import { SectionCard, Segmented } from '../../ui/controls'
import {
  BarChart, Donut, Heatmap, LineChart, Sparkline, StackedBars, StatTile,
  fmtDay, fmtDuration, fmtMoney, fmtTokens
} from '../../charts'

const leaf = (p: string): string => (p === '' ? 'hub' : (p.split(/[\\/]/).filter(Boolean).pop() ?? p))
const n0 = (n: number): string => String(Math.round(n))
const loading = <p className="dim">Loading…</p>
const empty = <p className="dim" data-testid="stats-empty">Nothing recorded in this period yet. Charts fill in as you use sessions, git and todos.</p>

/** Top slices by cost, the rest folded into "other" (so the donut and legend stay readable). */
function topSlices(d: StatsData, by: 'byProject' | 'byModel', max = 5): Array<{ label: string; value: number }> {
  const list = d[by].filter((s) => s.costUsd > 0)
  const head = list.slice(0, max).map((s) => ({ label: by === 'byProject' ? leaf(s.key) : s.key, value: s.costUsd }))
  const rest = list.slice(max).reduce((a, s) => a + s.costUsd, 0)
  return rest > 0 ? [...head, { label: 'other', value: rest }] : head
}

const activityDays = (d: StatsData): Array<{ day: string; value: number; detail: string }> =>
  d.days.map((x) => ({
    day: x.day,
    value: x.sessions + x.commits,
    detail: `${x.sessions} session${x.sessions === 1 ? '' : 's'}, ${x.commits} commit${x.commits === 1 ? '' : 's'}`
  }))

export function PeriodSwitch({ value, onChange }: { value: StatsPeriod; onChange: (p: StatsPeriod) => void }): React.JSX.Element {
  const options = PERIODS.map((p) => ({ value: String(p), label: `${p} days`, testId: `stats-period-${p}` }))
  return <Segmented label="Period" options={options} value={String(value)} onChange={(v) => onChange(Number(v) as StatsPeriod)} />
}

/** Home → Statistics: tiles and all the charts for 7 / 30 / 90 days. */
export function StatsPage(): React.JSX.Element {
  const [days, setDays] = useState<StatsPeriod>(30)
  const [confirm, setConfirm] = useState(false)
  const { data, error } = useStats(days, null)
  if (error) return <p className="error">{error}</p>
  if (!data) return loading
  const { totals: t } = data
  const labels = data.days.map((x) => fmtDay(x.day))
  const busiest = data.hours.indexOf(Math.max(...data.hours))
  return (
    <div className="stats ui-stack" data-testid="stats-page">
      <SectionCard>
        <PanelIntro>
          How much you used Claude, committed and finished, as charts. Built from the usage list, your git history, your todos and a small
          event log (time, kind and project only, no text) saved on this PC.
        </PanelIntro>
        <PeriodSwitch value={days} onChange={setDays} />
        {data.hasData && (
          <div className="stat-tiles" data-testid="stats-tiles">
            <StatTile testId="tile-cost" label="Cost" value={fmtMoney(t.costUsd)} hint={`${fmtTokens(t.tokens)} tokens`} />
            <StatTile testId="tile-sessions" label="Sessions" value={n0(t.sessions)} hint={t.runMs > 0 ? `~${fmtDuration(t.runMs)} of work` : undefined} />
            <StatTile testId="tile-commits" label="Commits" value={n0(t.commits)} />
            <StatTile testId="tile-todos" label="Todos done" value={n0(t.todosDone)} hint={`${data.todo.open} open`} />
            <StatTile testId="tile-tasks" label="Tasks" value={`${t.tasksDone} / ${t.tasksFailed}`} hint="done / failed" />
          </div>
        )}
      </SectionCard>
      {!data.hasData ? (
        empty
      ) : (
        <>
          <SectionCard title="Cost over time">
            <LineChart title="Cost per day" format={fmtMoney} points={data.days.map((d, i) => ({ label: labels[i], value: d.costUsd }))} />
          </SectionCard>
          <div className="stats-cols">
            <SectionCard title="Usage by project">
              <Donut title="Cost by project" format={fmtMoney} slices={topSlices(data, 'byProject')} />
            </SectionCard>
            <SectionCard title="Model split">
              <Donut title="Cost by model" format={fmtMoney} slices={topSlices(data, 'byModel')} />
            </SectionCard>
          </div>
          <SectionCard title="Activity" sub="Sessions plus commits per day.">
            <Heatmap title="Activity per day" days={activityDays(data)} />
          </SectionCard>
          <SectionCard title="Sessions and commits per day">
            <StackedBars
              title="Sessions and commits per day"
              format={n0} integer
              labels={labels}
              series={[
                { name: 'Sessions', values: data.days.map((d) => d.sessions) },
                { name: 'Commits', values: data.days.map((d) => d.commits) }
              ]}
            />
          </SectionCard>
          <SectionCard title="Busiest hours" sub={`Turns you started, by hour of day${data.hours[busiest] > 0 ? ` (most at ${String(busiest).padStart(2, '0')}:00)` : ''}.`}>
            <BarChart title="Turns by hour" format={n0} integer color={1} data={data.hours.map((v, h) => ({ label: String(h).padStart(2, '0'), value: v }))} />
            <p className="dim small" data-testid="stats-extras">
              {t.turns} turns · {t.tools} tool calls · {t.permissions} permission asks · {t.pokes} pokes · {t.praises} praises
            </p>
          </SectionCard>
        </>
      )}
      <div className="row">
        {confirm ? (
          <>
            <button className="btn danger" data-testid="stats-clear-confirm" onClick={() => void window.hub.stats.clear().then(() => setConfirm(false))}>
              Really clear the event log
            </button>
            <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
          </>
        ) : (
          <button className="btn" data-testid="stats-clear" onClick={() => setConfirm(true)}>Clear event log…</button>
        )}
        <span className="dim small">Clears busiest hours, run time, todo and mascot counts. Usage and git stay.</span>
      </div>
    </div>
  )
}

/** Dashboard: usage sparkline panel. */
export function UsageSparkPanel(): React.JSX.Element {
  const { data } = useStats(30, null)
  if (!data) return loading
  const week = data.days.slice(-7).reduce((a, d) => a + d.costUsd, 0)
  return (
    <div className="mini-panel" data-testid="panel-stat-usage">
      <PanelIntro>Cost per day for the last 30 days.</PanelIntro>
      {!data.hasData ? empty : (
        <>
          <div className="stat-tiles">
            <StatTile label="Last 30 days" value={fmtMoney(data.totals.costUsd)} hint={`${fmtTokens(data.totals.tokens)} tokens`} />
            <StatTile label="Last 7 days" value={fmtMoney(week)} />
          </div>
          <Sparkline title="Cost per day" format={fmtMoney} height={60} points={data.days.map((d) => ({ label: fmtDay(d.day), value: d.costUsd }))} />
        </>
      )}
    </div>
  )
}

/** Dashboard: activity heatmap panel (sessions + commits, 90 days). */
export function ActivityPanel(): React.JSX.Element {
  const { data } = useStats(90, null)
  if (!data) return loading
  return (
    <div className="mini-panel" data-testid="panel-stat-activity">
      <PanelIntro>Sessions and commits per day, last 90 days. Darker means busier.</PanelIntro>
      {!data.hasData ? empty : <Heatmap title="Activity per day" days={activityDays(data)} />}
    </div>
  )
}

/** Dashboard: tasks and todos summary. */
export function TasksStatPanel(): React.JSX.Element {
  const { data } = useStats(30, null)
  if (!data) return loading
  const t = data.totals
  const total = t.tasksDone + t.tasksFailed
  return (
    <div className="mini-panel" data-testid="panel-stat-tasks">
      <PanelIntro>Finished and failed background tasks and todos, last 30 days.</PanelIntro>
      {!data.hasData ? empty : (
        <>
          <div className="stat-tiles">
            <StatTile label="Tasks done" value={n0(t.tasksDone)} hint={total ? `${Math.round((t.tasksDone / total) * 100)}% ok` : undefined} />
            <StatTile label="Failed" value={n0(t.tasksFailed)} />
            <StatTile label="Todos done" value={n0(t.todosDone)} hint={`${data.todo.open} open`} />
          </div>
          <BarChart title="Tasks done per day" format={n0} integer data={data.days.map((d) => ({ label: fmtDay(d.day), value: d.tasksDone }))} />
        </>
      )}
    </div>
  )
}

/** Project page: commits and sessions per week, cost trend, todo burn-down, most changed files. */
export function ProjectStatsPanel({ path }: { path: string }): React.JSX.Element {
  const { data, error } = useStats(90, path)
  if (error) return <p className="error">{error}</p>
  if (!data) return loading
  const weekLabels = data.weeks.map((w) => fmtDay(w.week))
  return (
    <div className="mini-panel" data-testid="panel-project-stats">
      <PanelIntro>This project over the last 90 days: git commits, Claude sessions, cost, todos and the files touched most.</PanelIntro>
      {!data.hasData ? empty : (
        <>
          <h3 className="panel-title">Per week</h3>
          <StackedBars
            title="Commits and sessions per week"
            format={n0} integer
            labels={weekLabels}
            series={[
              { name: 'Commits', values: data.weeks.map((w) => w.commits) },
              { name: 'Sessions', values: data.weeks.map((w) => w.sessions) }
            ]}
          />
          <h3 className="panel-title">Cost trend</h3>
          <Sparkline title="Cost per day" format={fmtMoney} height={50} points={data.days.map((d) => ({ label: fmtDay(d.day), value: d.costUsd }))} />
          <h3 className="panel-title">Todo burn-down</h3>
          <p className="dim small">Open todos over time (approximate: counted from the todos you added and finished since the log started).</p>
          <LineChart title="Open todos" format={n0} integer area={false} points={data.todo.burndown.map((b) => ({ label: fmtDay(b.day), value: b.open }))} />
          <h3 className="panel-title">Most changed files</h3>
          {data.files.length === 0 ? (
            <p className="dim">No commits in this period.</p>
          ) : (
            <ul className="stat-files" data-testid="stats-files">
              {data.files.map((f) => (
                <li key={f.file} tabIndex={0} title={f.file}><span>{f.file}</span><strong>{f.count}</strong></li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
