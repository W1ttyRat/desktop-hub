import { fmtDay, heatLevel } from './scale'
import { Frame, useChartFrame } from './Frame'
import { weekKey } from '@shared/metrics/usage'

export interface HeatDay {
  day: string
  value: number
  /** Tooltip detail, e.g. "3 sessions, 2 commits". */
  detail: string
}

const CELL = 14
const GAP = 3

/** Calendar grid: a column per week (Monday first), a row per weekday; days must be consecutive. */
export function Heatmap({ days, title }: { days: HeatDay[]; title: string }): React.JSX.Element {
  const frame = useChartFrame()
  const max = Math.max(0, ...days.map((d) => d.value))
  const weeks: string[] = []
  for (const d of days) {
    const w = weekKey(d.day)
    if (weeks[weeks.length - 1] !== w) weeks.push(w)
  }
  const dow = (day: string): number => {
    const [y, m, d] = day.split('-').map(Number)
    return (new Date(y, m - 1, d).getDay() + 6) % 7
  }
  const width = Math.max(1, weeks.length * (CELL + GAP))
  return (
    <Frame frame={frame} title={title} className="heat">
      <svg viewBox={`0 0 ${width} ${7 * (CELL + GAP)}`} style={{ width: '100%', maxWidth: width * 1.6 }} role="presentation">
        {days.map((d) => (
          <rect
            key={d.day}
            x={weeks.indexOf(weekKey(d.day)) * (CELL + GAP)}
            y={dow(d.day) * (CELL + GAP)}
            width={CELL}
            height={CELL}
            rx={3}
            className={`ch-heat l${heatLevel(d.value, max)}`}
            {...frame.mark(`${fmtDay(d.day)}: ${d.detail}`)}
          />
        ))}
      </svg>
    </Frame>
  )
}
