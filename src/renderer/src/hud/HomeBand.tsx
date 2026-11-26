import { useEffect, useState } from 'react'
import type { AuthState } from '@shared/ipc'
import { Frame } from './Frame'
import { fmtMoney } from '../charts'
import { greeting, spentToday, statusSentence, tasksThisWeek } from './homeBrief'
import { useTasks } from './tasksStore'
import { useStats } from './useStats'
import { getShell, updateShell } from './shellStore'

/** Re-renders once a minute, on the minute (no per-second timer; nothing animates while idle). */
function useClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = (): void => {
      const d = new Date()
      setNow(d)
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50)
    }
    timer = setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return now
}

function Readout({ label, value, testId }: { label: string; value: string; testId: string }): React.JSX.Element {
  return (
    <div className="readout" data-testid={testId}>
      <span className="readout-label">{label}</span>
      <span className="readout-value">{value}</span>
    </div>
  )
}

/** Home header: greeting, one sentence about what is running, and four readouts. Uses the task tracker and the stats already in main. */
export function HomeBand({ auth }: { auth: AuthState }): React.JSX.Element {
  const now = useClock()
  const tasks = useTasks()
  const { data } = useStats(7, null)
  const sentence = statusSentence(tasks)
  const needsYou = tasks.some((t) => t.state === 'waiting')
  const link = auth.mode === 'api-key' ? 'API key' : auth.mode ? 'Local login' : 'Not signed in'
  return (
    <Frame live className="home-band">
      <button
        className="icon-btn band-hide"
        data-testid="hide-band"
        aria-label="Hide header band"
        title="Hide header band"
        onClick={() => updateShell({ collapsed: { ...getShell().collapsed, band: true } })}
      >
        ✕
      </button>
      <div className="home-band-grid">
        <div className="home-band-text">
          <h1 className="home-greeting">{greeting(now.getHours())}</h1>
          <p className={`home-sentence${needsYou ? ' needs' : ''}`} data-testid="home-sentence" aria-live="polite">
            {sentence}
          </p>
        </div>
        <div className="readouts">
          <Readout testId="readout-link" label="Link" value={link} />
          <Readout testId="readout-spent" label="Spent today" value={data ? fmtMoney(spentToday(data.days)) : '...'} />
          <Readout testId="readout-tasks" label="Tasks this week" value={data ? String(tasksThisWeek(data.days)) : '...'} />
          <Readout testId="readout-clock" label="Time" value={now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
        </div>
      </div>
    </Frame>
  )
}
