import { areaPath, linear, linePath } from './scale'
import { Frame, useChartFrame } from './Frame'

export interface SparkPoint {
  label: string
  value: number
}

/** Tiny line + area without axes; the last point is marked. Hover/focus a dot for its value. */
export function Sparkline({
  points, format, title, height = 36
}: { points: SparkPoint[]; format: (v: number) => string; title: string; height?: number }): React.JSX.Element {
  const frame = useChartFrame()
  const W = 200
  const max = Math.max(0, ...points.map((p) => p.value))
  const x = linear(0, Math.max(1, points.length - 1), 3, W - 3)
  const y = linear(0, max || 1, height - 3, 3)
  const pts = points.map((p, i) => [x(i), y(p.value)] as const)
  return (
    <Frame frame={frame} title={title} className="spark">
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }} role="presentation">
        <path d={areaPath(pts, height - 3)} className="ch-area" />
        <path d={linePath(pts)} className="ch-line" vectorEffect="non-scaling-stroke" />
        {pts.map(([px, py], i) => (
          <circle key={i} cx={px} cy={py} r={i === pts.length - 1 ? 3 : 2.5} className={i === pts.length - 1 ? 'ch-dot last' : 'ch-dot hit'} {...frame.mark(`${points[i].label}: ${format(points[i].value)}`)} />
        ))}
      </svg>
    </Frame>
  )
}
