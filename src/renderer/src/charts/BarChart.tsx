import { axis, labelStep, linear, seriesColor } from './scale'
import { Frame, useChartFrame } from './Frame'

export interface BarDatum {
  label: string
  value: number
}

const W = 600
const H = 170
const PAD = { l: 38, r: 8, t: 8, b: 22 }

/** Vertical bars with a y axis, labels thinned to fit, and a tooltip per bar. */
export function BarChart({
  data, format, title, color = 0, integer = false
}: { data: BarDatum[]; format: (v: number) => string; title: string; color?: number; integer?: boolean }): React.JSX.Element {
  const frame = useChartFrame()
  const { top, ticks: tk } = axis(Math.max(0, ...data.map((d) => d.value)), integer)
  const y = linear(0, top, H - PAD.b, PAD.t)
  const slot = (W - PAD.l - PAD.r) / Math.max(1, data.length)
  const step = labelStep(data.length, 10)
  return (
    <Frame frame={frame} title={title} className="bars">
      <svg viewBox={`0 0 ${W} ${H}`} role="presentation">
        {tk.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="ch-grid" />
            <text x={PAD.l - 4} y={y(t) + 3} textAnchor="end" className="ch-axis">{format(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.l + i * slot
          const bw = Math.max(2, slot * 0.7)
          return (
            <g key={i}>
              <rect x={x + (slot - bw) / 2} y={y(d.value)} width={bw} height={Math.max(0, y(0) - y(d.value))} rx={1.5} className="ch-bar" style={{ fill: seriesColor(color) }} {...frame.mark(`${d.label}: ${format(d.value)}`)} />
              {i % step === 0 && <text x={x + slot / 2} y={H - 6} textAnchor="middle" className="ch-axis">{d.label}</text>}
            </g>
          )
        })}
      </svg>
    </Frame>
  )
}

export interface StackSeries {
  name: string
  values: number[]
}

/** Stacked bars: one column per label, one segment per series (colors by series index, with a legend). */
export function StackedBars({
  labels, series, format, title, integer = false
}: { labels: string[]; series: StackSeries[]; format: (v: number) => string; title: string; integer?: boolean }): React.JSX.Element {
  const frame = useChartFrame()
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0))
  const { top, ticks: tk } = axis(Math.max(0, ...totals), integer)
  const y = linear(0, top, H - PAD.b, PAD.t)
  const slot = (W - PAD.l - PAD.r) / Math.max(1, labels.length)
  const step = labelStep(labels.length, 10)
  return (
    <Frame
      frame={frame}
      title={title}
      className="bars"
      legend={series.map((s, i) => (
        <span key={s.name} className="chart-key"><i style={{ background: seriesColor(i) }} />{s.name}</span>
      ))}
    >
      <svg viewBox={`0 0 ${W} ${H}`} role="presentation">
        {tk.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="ch-grid" />
            <text x={PAD.l - 4} y={y(t) + 3} textAnchor="end" className="ch-axis">{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const x = PAD.l + i * slot
          const bw = Math.max(2, slot * 0.7)
          let base = 0
          return (
            <g key={i}>
              {series.map((s, si) => {
                const v = s.values[i] ?? 0
                const from = base
                base += v
                return v > 0 ? (
                  <rect key={si} x={x + (slot - bw) / 2} y={y(from + v)} width={bw} height={Math.max(0, y(from) - y(from + v))} className="ch-bar" style={{ fill: seriesColor(si) }} {...frame.mark(`${l} · ${s.name}: ${format(v)}`)} />
                ) : null
              })}
              {i % step === 0 && <text x={x + slot / 2} y={H - 6} textAnchor="middle" className="ch-axis">{l}</text>}
            </g>
          )
        })}
      </svg>
    </Frame>
  )
}
