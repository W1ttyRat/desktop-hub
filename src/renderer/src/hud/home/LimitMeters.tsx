import {
  LEVEL_WORD, expireWindow, formatAsOf, formatCountdown, formatResetClock, formatResetShort, limitLevel, rejectedWindow,
  type LimitWindow, type LimitsSnapshot
} from '@shared/metrics/limits'
import { useLimits } from './useLimits'

const pctText = (p: number | null): string => (p === null ? '--' : `${Math.round(p)}%`)

function Meter(props: { name: string; w: LimitWindow | null; now: number; kind: 'five' | 'week'; big?: boolean; tip: string }): React.JSX.Element {
  const w = expireWindow(props.w, props.now)
  const level = limitLevel(w?.pct ?? null)
  const reset = formatResetShort(w?.resetsAt ?? null, props.now, props.kind)
  const word = LEVEL_WORD[level]
  return (
    <span
      className={`limit-meter ${level}${props.big ? ' big' : ''}`}
      role="meter"
      aria-label={`${props.name} limit used`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={w?.pct == null ? undefined : Math.round(w.pct)}
      aria-valuetext={w?.pct == null ? 'unknown' : `${Math.round(w.pct)} percent${word ? `, ${word}` : ''}`}
      title={props.tip}
      tabIndex={0}
      data-testid={`limit-${props.kind}`}
    >
      <span className="dim">{props.name}</span>
      <span className="limit-bar" aria-hidden>
        <span style={{ width: `${w?.pct ?? 0}%` }} />
      </span>
      <span className="limit-num">{pctText(w?.pct ?? null)}</span>
      {word && <span className="limit-word">{word}</span>}
      {reset && <span className="dim">resets {reset}</span>}
    </span>
  )
}

function tooltip(name: string, w: LimitWindow | null, s: LimitsSnapshot, now: number): string {
  const x = expireWindow(w, now)
  const parts = [`${name}: ${pctText(x?.pct ?? null)} used (account-wide)`]
  const at = formatResetClock(x?.resetsAt ?? null, now)
  const left = formatCountdown(x?.resetsAt ?? null, now)
  if (at) parts.push(`resets ${at}${left ? ` (in ${left})` : ''}`)
  if (s.plan) parts.push(`plan ${s.plan}`)
  const asOf = formatAsOf(s.asOf, now)
  if (asOf) parts.push(asOf)
  if (s.partial) parts.push('partial: from live events only')
  return parts.join(', ')
}

/** Compact readout in the chat status strip: 5-hour and weekly meters. Hidden when limits do not apply. */
export function LimitMeters(): React.JSX.Element | null {
  const { view, now } = useLimits()
  const s = view?.snapshot
  if (!s || !s.available) return null
  if (!s.fiveHour && !s.sevenDay) return null
  const rej = rejectedWindow(s, now)
  if (rej) {
    const at = formatResetClock(rej.resetsAt, now)
    return (
      <span className="limit-meter critical" role="status" data-testid="limit-rejected">
        Limit reached{at ? `, resets ${at}` : ''}
      </span>
    )
  }
  return (
    <span className="limit-strip" data-testid="limit-strip">
      <Meter name="5-hour" w={s.fiveHour} now={now} kind="five" tip={tooltip('5-hour limit', s.fiveHour, s, now)} />
      <Meter name="Week" w={s.sevenDay} now={now} kind="week" tip={tooltip('Weekly limit', s.sevenDay, s, now)} />
    </span>
  )
}

/** One line above the composer when the plan limit is reached (the composer stays enabled; the SDK decides). */
export function LimitNote(): React.JSX.Element | null {
  const { view, now } = useLimits()
  const s = view?.snapshot
  const rej = s && s.available ? rejectedWindow(s, now) : null
  if (!rej) return null
  const at = formatResetClock(rej.resetsAt, now)
  return (
    <p className="limit-note" role="status">
      Your {rej.kind === 'five' ? '5-hour' : 'weekly'} plan limit is reached{at ? `; it resets ${at}` : ''}. Messages may be refused until then.
    </p>
  )
}

function Countdown({ w, now }: { w: LimitWindow | null; now: number }): React.JSX.Element {
  const x = expireWindow(w, now)
  const left = formatCountdown(x?.resetsAt ?? null, now)
  const at = formatResetClock(x?.resetsAt ?? null, now)
  return <span className="dim limits-count">{left ? `Resets in ${left}${at ? ` (${at})` : ''}` : 'Reset time unknown'}</span>
}

/** Usage page: the full "Plan limits" panel. */
export function PlanLimitsPanel(): React.JSX.Element {
  const { view, now } = useLimits()
  const s = view?.snapshot
  const asOf = s ? formatAsOf(s.asOf, now) : null
  let body: React.JSX.Element
  if (!view || !s) body = <p className="dim">Loading…</p>
  else if (!s.available) body = <p className="dim">Plan limits do not apply to API keys. They only exist for a claude.ai subscription sign-in.</p>
  else if (!s.fiveHour && !s.sevenDay && s.models.length === 0) {
    body = <p className="dim">No limit data yet. Open a session to read your limits.</p>
  } else {
    body = (
      <div className="limits-grid">
        <Meter name="5-hour" w={s.fiveHour} now={now} kind="five" big tip={tooltip('5-hour limit', s.fiveHour, s, now)} />
        <Countdown w={s.fiveHour} now={now} />
        <Meter name="Week" w={s.sevenDay} now={now} kind="week" big tip={tooltip('Weekly limit', s.sevenDay, s, now)} />
        <Countdown w={s.sevenDay} now={now} />
        {s.models.map((m) => (
          <div key={m.label} className="limits-row">
            <span className="dim">Weekly, {m.label}</span>
            <span className="limit-num">{pctText(expireWindow(m, now)?.pct ?? null)}</span>
            <span className="dim">{m.resetsAt ? `resets ${formatResetClock(m.resetsAt, now)}` : ''}</span>
          </div>
        ))}
        {s.extra?.enabled && (
          <div className="limits-row">
            <span className="dim">Extra usage</span>
            <span className="limit-num">
              {s.extra.used !== null && s.extra.limit !== null
                ? `${s.extra.used} of ${s.extra.limit} ${s.extra.currency ?? ''}`.trim()
                : pctText(s.extra.pct)}
            </span>
          </div>
        )}
      </div>
    )
  }
  return (
    <section className="plan-limits" data-testid="plan-limits" aria-label="Plan limits">
      <div className="row">
        <h3>Plan limits</h3>
        {s?.plan && <span className="dim">plan {s.plan}</span>}
        {s?.partial && (
          <span className="dim" title="The detailed usage call is unavailable; showing what live events reported.">
            partial
          </span>
        )}
        {asOf && <span className="dim">{asOf}</span>}
        <button
          className="btn small"
          disabled={!view?.canRefresh}
          title={view?.canRefresh ? 'Read the limits now (at most once a minute)' : (view?.refreshNote ?? 'Not available')}
          onClick={() => void window.hub.limits.refresh()}
        >
          Refresh
        </button>
      </div>
      {body}
      {view && !view.canRefresh && view.refreshNote && s?.available && <p className="dim">{view.refreshNote}</p>}
      <p className="dim">Account-wide: shared with claude.ai and Claude on other devices, so numbers can move without activity here.</p>
    </section>
  )
}
