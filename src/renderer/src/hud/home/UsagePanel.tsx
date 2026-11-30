import { useEffect, useMemo, useState } from 'react'
import type { UsageData } from '@shared/ipc'
import { PanelIntro } from '../common/Feat'
import { PlanLimitsPanel } from './LimitMeters'
import { useStats } from './useStats'
import { SectionCard, Segmented, type Option } from '../../ui/controls'
import { Donut, LineChart, fmtDay, fmtMoney } from '../../charts'
import { groupUsage, HUB_KEY, sessionsUsage, totalTokens, type GroupBy, type SessionSort } from '@shared/metrics/usage'

const money = (n: number): string => `$${n.toFixed(n >= 100 ? 0 : 2)}`
const tok = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n))
const leaf = (p: string): string => p.split(/[\\/]/).filter(Boolean).pop() ?? p

const TABS: Option<GroupBy>[] = (['project', 'day', 'week', 'model'] as const).map((id) => ({ value: id, label: `By ${id}`, testId: `usage-by-${id}` }))

/** Where tokens and cost go: bars per project / day / week / model, plus a sortable list of sessions. */
export function UsagePanel(): React.JSX.Element {
  const [data, setData] = useState<UsageData | null>(null)
  const [by, setBy] = useState<GroupBy>('project')
  const [sort, setSort] = useState<SessionSort>('cost')
  const [note, setNote] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    const load = (): void => void window.hub.usage.get().then(setData)
    load()
    return window.hub.usage.onChanged(load)
  }, [])

  const { data: stats } = useStats(30, null)
  const groups = useMemo(() => (data ? groupUsage(data.entries, by) : []), [data, by])
  const sessions = useMemo(() => (data ? sessionsUsage(data.entries, sort) : []), [data, sort])
  if (!data) return <p className="dim">Loading…</p>

  const label = (key: string): string => (by === 'project' ? (key === HUB_KEY ? 'hub (one-shot calls)' : leaf(key)) : key)
  const max = Math.max(0.0001, ...groups.map((g) => g.costUsd))
  const charts = stats?.hasData ? (
    <SectionCard title="Last 30 days">
    <div className="usage-charts" data-testid="usage-charts">
      <LineChart title="Cost per day" format={fmtMoney} points={stats.days.map((d) => ({ label: fmtDay(d.day), value: d.costUsd }))} />
      <Donut
        title="Cost by project"
        format={fmtMoney}
        slices={stats.byProject.filter((s) => s.costUsd > 0).slice(0, 6).map((s) => ({ label: s.key === '' ? 'hub' : leaf(s.key), value: s.costUsd }))}
      />
    </div>
    </SectionCard>
  ) : null
  const total = groups.reduce((a, g) => a + g.costUsd, 0)

  const exportCsv = async (): Promise<void> => {
    const p = await window.hub.usage.exportCsv()
    setNote(p ? `Saved ${p}` : null)
  }

  return (
    <div className="usage" data-testid="usage-panel">
      <SectionCard title="Total">
        <PanelIntro>
          How many tokens and how much money your Claude sessions used, grouped by project, day, week or model. Numbers are estimates from
          what the sessions report, saved on this PC.
        </PanelIntro>
        <PlanLimitsPanel />
        <div className="row">
          <span className="dim">
            Total <strong data-testid="usage-total">{money(total)}</strong> across {data.entries.length} rows (estimates, not a bill)
          </span>
        </div>
      </SectionCard>
      {charts}
      <SectionCard title="Where it goes">
        <Segmented label="Group usage" options={TABS} value={by} onChange={(v) => setBy(v)} />
      {groups.length === 0 ? (
        <p className="dim">Nothing recorded yet. Usage is saved when a session answers.</p>
      ) : (
        <div className="usage-bars" data-testid="usage-bars">
          {groups.map((g) => (
            <div className="usage-bar-row" key={g.key} data-testid="usage-bar-row">
              <span className="label" title={g.key}>{label(g.key)}</span>
              <div className="usage-bar-track">
                <div className="usage-bar" style={{ width: `${(g.costUsd / max) * 100}%` }} />
              </div>
              <span title={`${tok(totalTokens(g))} tokens`}>{money(g.costUsd)} · {tok(totalTokens(g))}</span>
            </div>
          ))}
        </div>
      )}
      </SectionCard>

      <SectionCard title="Sessions">
      {sessions.length === 0 ? (
        <p className="dim">No sessions yet.</p>
      ) : (
        <table className="usage-table" data-testid="usage-sessions">
          <thead>
            <tr>
              <th>Session</th>
              <th>Project</th>
              <th className="sortable" onClick={() => setSort('date')}>Last day{sort === 'date' ? ' ▾' : ''}</th>
              <th className="sortable" onClick={() => setSort('tokens')}>Tokens{sort === 'tokens' ? ' ▾' : ''}</th>
              <th className="sortable" onClick={() => setSort('cost')}>Cost{sort === 'cost' ? ' ▾' : ''}</th>
            </tr>
          </thead>
          <tbody>
            {sessions.slice(0, 200).map((s) => (
              <tr key={s.sessionId} data-testid="usage-session-row">
                <td title={s.sessionId}>{data.titles[s.sessionId] ?? s.sessionId.slice(0, 8)}</td>
                <td title={s.project}>{leaf(s.project)}</td>
                <td>{s.lastDay}</td>
                <td>{tok(totalTokens(s))}</td>
                <td data-testid="usage-session-cost">${s.costUsd.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="row">
        <button className="btn" data-testid="usage-export" disabled={data.entries.length === 0} onClick={() => void exportCsv()}>
          Export CSV…
        </button>
        {confirmClear ? (
          <>
            <button
              className="btn danger"
              data-testid="usage-clear-confirm"
              onClick={() => void window.hub.usage.clear().then(() => setConfirmClear(false))}
            >
              Really clear all usage
            </button>
            <button className="btn" onClick={() => setConfirmClear(false)}>Cancel</button>
          </>
        ) : (
          <button className="btn danger" data-testid="usage-clear" disabled={data.entries.length === 0} onClick={() => setConfirmClear(true)}>
            Clear…
          </button>
        )}
        {note && <span className="dim">{note}</span>}
      </div>
      </SectionCard>
    </div>
  )
}
