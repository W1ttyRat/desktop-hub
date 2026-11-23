import { donutArcs, seriesColor } from './scale'
import { Frame, useChartFrame } from './Frame'

export interface DonutSlice {
  label: string
  value: number
}

/** Donut with a centre label and a legend; colors follow the slice index. */
export function Donut({
  slices, format, title, centre
}: { slices: DonutSlice[]; format: (v: number) => string; title: string; centre?: string }): React.JSX.Element {
  const frame = useChartFrame()
  const total = slices.reduce((a, s) => a + (s.value > 0 ? s.value : 0), 0)
  const arcs = donutArcs(slices.map((s) => s.value), 60, 60, 54, 34)
  return (
    <Frame
      frame={frame}
      title={title}
      className="donut"
      legend={slices.map((s, i) => (
        <span key={s.label + i} className="chart-key"><i style={{ background: seriesColor(i) }} />{s.label} · {format(s.value)}</span>
      ))}
    >
      <svg viewBox="0 0 120 120" role="presentation" style={{ width: 140, height: 140 }}>
        {arcs.length === 0 && <circle cx="60" cy="60" r="44" className="ch-empty" />}
        {arcs.map((a) => (
          <path key={a.index} d={a.path} fillRule="evenodd" className="ch-slice" style={{ fill: seriesColor(a.index) }} {...frame.mark(`${slices[a.index].label}: ${format(a.value)} (${Math.round(a.fraction * 100)}%)`)} />
        ))}
        <text x="60" y="64" textAnchor="middle" className="ch-centre">{centre ?? format(total)}</text>
      </svg>
    </Frame>
  )
}
