/** Pure helpers for the SVG chart kit (phase 31): scales, ticks, arcs, number formats. */

/** Round `max` up to a "nice" axis end (1, 2, 2.5, 5 x 10^k). Zero or bad input gives 1 so axes never divide by zero. */
export function niceMax(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(max))
  const f = max / pow
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return step * pow
}

/** `count + 1` evenly spaced tick values from 0 to the nice max. */
export function ticks(max: number, count = 4): number[] {
  const top = niceMax(max)
  return Array.from({ length: count + 1 }, (_, i) => (top * i) / count)
}

/**
 * Axis for a chart: its top value and tick values. With `integer` the ticks are whole numbers
 * (counts): the top is a whole number and the tick count divides it, so a max of 1 shows 0 and 1, not 1, 1, 1, 0.
 */
export function axis(max: number, integer = false, count = 4): { top: number; ticks: number[] } {
  if (!integer) return { top: niceMax(max), ticks: ticks(max, count) }
  const top = Math.max(1, Math.ceil(niceMax(max)))
  const n = top <= count ? top : ([4, 5, 2, 3].find((c) => top % c === 0) ?? count)
  return { top, ticks: Array.from({ length: n + 1 }, (_, i) => (top * i) / n) }
}

export interface Scale {
  (v: number): number
}

/** Linear map from [d0, d1] to [r0, r1]; a zero-width domain maps to the range start. */
export function linear(d0: number, d1: number, r0: number, r1: number): Scale {
  const span = d1 - d0
  return (v) => (span === 0 ? r0 : r0 + ((v - d0) / span) * (r1 - r0))
}

/** SVG "M x y L x y …" through the points; gaps are not supported (callers give a value for each x). */
export function linePath(pts: ReadonlyArray<readonly [number, number]>): string {
  return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
}

/** Same line closed down to `baseY`, for an area fill. */
export function areaPath(pts: ReadonlyArray<readonly [number, number]>, baseY: number): string {
  if (pts.length === 0) return ''
  const last = pts[pts.length - 1]
  const first = pts[0]
  return `${linePath(pts)} L${last[0].toFixed(2)} ${baseY} L${first[0].toFixed(2)} ${baseY} Z`
}

export interface Arc {
  index: number
  value: number
  fraction: number
  path: string
}

const pt = (cx: number, cy: number, r: number, a: number): string => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`

/**
 * Donut segments, starting at 12 o'clock and going clockwise. Zero/negative values and a zero total give no arcs;
 * a single full slice is drawn as two half arcs (an SVG arc cannot start and end at the same point).
 */
export function donutArcs(values: readonly number[], cx: number, cy: number, outer: number, inner: number): Arc[] {
  const total = values.reduce((a, v) => a + (v > 0 ? v : 0), 0)
  if (total <= 0) return []
  const arcs: Arc[] = []
  let a0 = -Math.PI / 2
  values.forEach((v, index) => {
    if (!(v > 0)) return
    const fraction = v / total
    const sweep = fraction * Math.PI * 2
    const a1 = a0 + Math.min(sweep, Math.PI * 2 - 1e-4)
    const large = sweep > Math.PI ? 1 : 0
    const path =
      fraction >= 0.9999
        ? `M${pt(cx, cy, outer, -Math.PI / 2)} A${outer} ${outer} 0 1 1 ${pt(cx, cy, outer, Math.PI / 2)} A${outer} ${outer} 0 1 1 ${pt(cx, cy, outer, -Math.PI / 2)} ` +
          `M${pt(cx, cy, inner, -Math.PI / 2)} A${inner} ${inner} 0 1 0 ${pt(cx, cy, inner, Math.PI / 2)} A${inner} ${inner} 0 1 0 ${pt(cx, cy, inner, -Math.PI / 2)} Z`
        : `M${pt(cx, cy, outer, a0)} A${outer} ${outer} 0 ${large} 1 ${pt(cx, cy, outer, a1)} L${pt(cx, cy, inner, a1)} A${inner} ${inner} 0 ${large} 0 ${pt(cx, cy, inner, a0)} Z`
    arcs.push({ index, value: v, fraction, path })
    a0 += sweep
  })
  return arcs
}

/** Heat level 0..4 (0 = nothing). Anything above zero is at least level 1 so a single event stays visible. */
export function heatLevel(v: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (!(v > 0) || !(max > 0)) return 0
  const f = v / max
  return f > 0.75 ? 4 : f > 0.5 ? 3 : f > 0.25 ? 2 : 1
}

/** Which labels to draw so at most ~`max` fit: every n-th index. */
export function labelStep(count: number, max: number): number {
  return Math.max(1, Math.ceil(count / Math.max(1, max)))
}

export const SERIES_COUNT = 6
/** Theme-following series colors: CSS variables `--c0..--c5` are defined per theme in hud.css. */
export const seriesColor = (i: number): string => `var(--c${((i % SERIES_COUNT) + SERIES_COUNT) % SERIES_COUNT})`

export const fmtMoney = (n: number): string => `$${n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)}`
export const fmtTokens = (n: number): string => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)))
export function fmtDuration(ms: number): string {
  const m = Math.round(ms / 60_000)
  if (m < 1) return ms > 0 ? '<1 min' : '0 min'
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}
/** "2026-03-09" -> "Mar 9" (no Date, so no time-zone shift). */
export function fmtDay(day: string): string {
  const [, m, d] = day.split('-').map(Number)
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] ?? '?'} ${d}`
}
