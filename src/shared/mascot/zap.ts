/**
 * Phase 30: zap movement. Instead of walking, the mascot flickers out (wind-up glitch), is gone for a short static gap
 * and materializes elsewhere (scanline reveal + shock ring). Long hops may stutter through 2-3 micro-teleports.
 * Pure: time and randomness are passed in, so sequencing, clamping and the flash-rate cap are unit-tested.
 */

export const MOVE_STYLES = ['zap', 'smooth'] as const
export type MoveStyle = (typeof MOVE_STYLES)[number]
export const isMoveStyle = (v: unknown): v is MoveStyle => typeof v === 'string' && (MOVE_STYLES as readonly string[]).includes(v)

export type ZapPhase = 'out' | 'gap' | 'in'

export interface Point {
  x: number
  y: number
}

/** What the painter needs: the beat and its progress 0..1. `null` outside a zap (nothing extra is drawn or costs anything). */
export interface ZapView {
  phase: ZapPhase
  k: number
}

export interface HopTiming {
  out: number
  /** Gap range in seconds; the actual gap is drawn from it. */
  gapMin: number
  gapMax: number
  in: number
}

/** Normal: a full hop is about 0.45 s. The gap is 60-150 ms as specified. */
export const TIMING_NORMAL: HopTiming = { out: 0.16, gapMin: 0.06, gapMax: 0.15, in: 0.24 }
/** Stutter micro-teleports along a long hop. */
export const TIMING_MICRO: HopTiming = { out: 0.05, gapMin: 0.04, gapMax: 0.06, in: 0.07 }
/** Calm (reduced motion): slower, softer, one flash per hop. */
export const TIMING_CALM: HopTiming = { out: 0.22, gapMin: 0.12, gapMax: 0.15, in: 0.32 }

/** Calm mode never flashes faster than this many times per second (a flash = one full out+gap+in hop). */
export const CALM_MAX_FLASHES_PER_S = 3
export const CALM_MIN_HOP_PERIOD = 1 / CALM_MAX_FLASHES_PER_S

/** Hops of at least this length may stutter; shorter ones are a single zap. */
export const STUTTER_MIN_DIST = 300
const SETTLE_OFFSET = 60

export const hopPeriod = (t: HopTiming): number => t.out + (t.gapMin + t.gapMax) / 2 + t.in
export const timingFor = (calm: boolean): HopTiming => (calm ? TIMING_CALM : TIMING_NORMAL)

export interface Hop {
  from: Point
  to: Point
  timing: HopTiming
}

export type ZapPattern = 'single' | 'stutter' | 'settle'

/**
 * Hops from `from` to `to`. `single` is one zap; `stutter` (long hops only, never in calm mode) adds 2-3
 * micro-teleports along the way; `settle` lands a little short of the target and finishes with a small micro-hop
 * (zap-then-settle on a perch). `clampX` keeps intermediate points inside the perch / screen.
 */
export function planHops(from: Point, to: Point, pattern: ZapPattern, calm: boolean, rand: () => number, clampX: (x: number) => number = (x) => x): Hop[] {
  const main = timingFor(calm)
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  if (calm || pattern === 'single' || (pattern === 'stutter' && dist < STUTTER_MIN_DIST)) return [{ from, to, timing: main }]
  if (pattern === 'settle') {
    const side = to.x >= from.x ? -1 : 1
    const mid = { x: clampX(to.x + side * SETTLE_OFFSET), y: to.y }
    if (Math.abs(mid.x - to.x) < 10) return [{ from, to, timing: main }]
    return [
      { from, to: mid, timing: main },
      { from: mid, to, timing: TIMING_MICRO }
    ]
  }
  const n = 2 + Math.floor(rand() * 2) // 2-3 micro-teleports, then the real landing
  const hops: Hop[] = []
  let cur = from
  for (let i = 1; i <= n; i++) {
    const f = i / (n + 1)
    const p = { x: clampX(from.x + (to.x - from.x) * f + (rand() - 0.5) * 40), y: from.y + (to.y - from.y) * f - rand() * 30 }
    hops.push({ from: cur, to: p, timing: TIMING_MICRO })
    cur = p
  }
  hops.push({ from: cur, to, timing: main })
  return hops
}

export function pickPattern(dist: number, r: number): ZapPattern {
  if (dist >= STUTTER_MIN_DIST) return r < 0.55 ? 'stutter' : r < 0.8 ? 'settle' : 'single'
  return r < 0.25 ? 'settle' : 'single'
}

/** Keep a target box of `size` inside a monitor work area, like `clampPetPosition`. */
export function clampToArea(p: Point, size: number, area: { x: number; y: number; width: number; height: number }): Point {
  return {
    x: Math.min(area.x + area.width - size, Math.max(area.x, p.x)),
    y: Math.min(area.y + area.height - size, Math.max(area.y, p.y))
  }
}

/**
 * Runs a list of hops. `at` is where the character is drawn: the start of the hop during `out`, the target during
 * `gap` and `in`. Nothing is visible in the gap, so nothing is drawn (or clickable) at the old spot.
 */
export class ZapRunner {
  private i = 0
  private phase: ZapPhase = 'out'
  private t = 0
  private gap: number
  /** Set for one update when the character has just left a spot (the layer draws a fading afterimage there). */
  left: Point | null = null

  constructor(
    private hops: readonly Hop[],
    private rand: () => number = Math.random
  ) {
    if (hops.length === 0) throw new Error('ZapRunner needs at least one hop')
    this.gap = this.drawGap()
  }

  private get hop(): Hop {
    return this.hops[Math.min(this.i, this.hops.length - 1)]
  }

  private get len(): number {
    const h = this.hop.timing
    return this.phase === 'out' ? h.out : this.phase === 'gap' ? this.gap : h.in
  }

  private drawGap(): number {
    const h = this.hop.timing
    return h.gapMin + this.rand() * (h.gapMax - h.gapMin)
  }

  get done(): boolean {
    return this.i >= this.hops.length
  }

  get at(): Point {
    if (this.done) return this.target
    const h = this.hop
    return this.phase === 'out' ? h.from : h.to
  }

  get target(): Point {
    return this.hops[this.hops.length - 1].to
  }

  get view(): ZapView | null {
    if (this.done) return null
    const len = this.len
    return { phase: this.phase, k: len > 0 ? Math.min(1, this.t / len) : 1 }
  }

  /** True only while the character is drawn: never during the gap. */
  get visible(): boolean {
    return !this.done && this.phase !== 'gap'
  }

  update(dt: number): void {
    this.left = null
    let rest = dt
    while (rest > 0 && !this.done) {
      const room = this.len - this.t
      if (rest < room) {
        this.t += rest
        return
      }
      rest -= room
      this.t = 0
      if (this.phase === 'out') {
        this.phase = 'gap'
        this.left = this.hop.from
      } else if (this.phase === 'gap') this.phase = 'in'
      else {
        this.i++
        this.phase = 'out'
        if (!this.done) this.gap = this.drawGap()
      }
    }
  }

  /** Total duration of the planned hops (mean gap). */
  get duration(): number {
    return this.hops.reduce((n, h) => n + hopPeriod(h.timing), 0)
  }
}

/**
 * A one-shot effect without movement (the pet window and the HUD coming back): `play('out', s)` fades out and then
 * holds the invisible gap; `play('in', s)` reveals and ends; `clear()` stops.
 */
export class ZapFx {
  private phase: ZapPhase | null = null
  private dur = 0
  private t = 0

  play(phase: 'out' | 'in', seconds: number): void {
    this.phase = phase
    this.dur = Math.max(0.01, seconds)
    this.t = 0
  }

  clear(): void {
    this.phase = null
  }

  update(dt: number): void {
    if (!this.phase || this.phase === 'gap') return
    this.t += dt
    if (this.t < this.dur) return
    if (this.phase === 'out') {
      this.phase = 'gap'
      this.t = 0
    } else this.phase = null
  }

  get view(): ZapView | null {
    if (!this.phase) return null
    return { phase: this.phase, k: this.phase === 'gap' ? 0 : Math.min(1, this.t / this.dur) }
  }
}
