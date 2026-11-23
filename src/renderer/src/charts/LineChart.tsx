import { areaPath, axis, labelStep, linear, linePath } from './scale'
import { Frame, useChartFrame } from './Frame'

export interface LinePoint {
  label: string
  value: number
}

const W = 600
const H = 170
const PAD = { l: 38, r: 10, t: 8, b: 22 }

/** Line with area fill, y axis, thinned x labels and a focusable dot per point. */
export function LineChart({
  points, format, title, area = true, integer = false
}: { points: LinePoint[]; format: (v: number) => string; title: string; area?: boolean; integer?: boolean }): React.JSX.Element {
  const frame = useChartFrame()
  const { top, ticks: tk } = axis(Math.max(0, ...points.map((p) => p.value)), integer)
  const x = linear(0, Math.max(1, points.length - 1), PAD.l, W - PAD.r)
  const y = linear(0, top, H - PAD.b, PAD.t)
  const pts = points.map((p, i) => [x(i), y(p.value)] as const)
  const step = labelStep(points.length, 8)
  const dots = points.length <= 31
  return (
    <Frame frame={frame} title={title} className="lines">
      <svg viewBox={`0 0 ${W} ${H}`} role="presentation">
        {tk.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="ch-grid" />
            <text x={PAD.l - 4} y={y(t) + 3} textAnchor="end" className="ch-axis">{format(t)}</text>
          </g>
        ))}
        {area && <path d={areaPath(pts, H - PAD.b)} className="ch-area" />}
        <path d={linePath(pts)} className="ch-line" />
        {points.map((p, i) => (
          <g key={i}>
            {i % step === 0 && <text x={pts[i][0]} y={H - 6} textAnchor="middle" className="ch-axis">{p.label}</text>}
            {/* with many points the dots are invisible hit areas, so keyboard and hover still work */}
            <circle cx={pts[i][0]} cy={pts[i][1]} r={dots ? 3 : 4} className={dots ? 'ch-dot' : 'ch-dot hit'} {...frame.mark(`${p.label}: ${format(p.value)}`)} />
          </g>
        ))}
      </svg>
    </Frame>
  )
}
