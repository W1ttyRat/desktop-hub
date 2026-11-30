/**
 * Free-roaming mascot (phase 27): where it can stand (perches from panel rectangles), which idle behavior it picks,
 * and a small walker that moves between perches without teleporting. Pure: time (`dt`) and randomness are passed in.
 */
import type { MascotState } from '../mascot/mascot'
import type { Facing, Pose } from '../mascot/pose'
import { ZapRunner, pickPattern, planHops, type MoveStyle } from '../mascot/zap'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Viewport {
  w: number
  h: number
}

/** A measured piece of the HUD. Bars (title bar, tab bar) are stood on at their bottom edge, panels on their top edge. */
export interface Surface {
  id: string
  kind: 'panel' | 'bar'
  rect: Rect
}

/** A line the character can stand on: feet at `y`, anywhere in [x0, x1]. */
export interface Perch {
  id: string
  kind: 'panel' | 'bar' | 'floor'
  x0: number
  x1: number
  y: number
}

const MIN_PERCH_W = 90
const EDGE_MIN = 28
/** Feet above this would put the head outside the window. */
const MIN_FEET_Y = 70

/** `half` = half the figure's width: the axis stays this far from every edge so the whole body is on screen. */
export function perchesFrom(surfaces: readonly Surface[], vp: Viewport, half = 0, figH = 0): Perch[] {
  // The drawn figure is `figH` tall above its feet; a perch whose feet sit nearer the window top than that hides the head.
  const minFeet = Math.max(MIN_FEET_Y, figH)
  const EDGE_MARGIN = Math.max(EDGE_MIN, half)
  const out: Perch[] = [{ id: 'floor', kind: 'floor', x0: EDGE_MARGIN, x1: Math.max(EDGE_MARGIN, vp.w - EDGE_MARGIN), y: vp.h - 6 }]
  for (const s of surfaces) {
    const r = s.rect
    const y = s.kind === 'bar' ? r.y + r.h : r.y
    const x0 = Math.max(0, r.x) + EDGE_MARGIN
    const x1 = Math.min(vp.w, r.x + r.w) - EDGE_MARGIN
    if (x1 - x0 < MIN_PERCH_W) continue
    if (y < minFeet || y > vp.h - 20) continue
    out.push({ id: s.id, kind: s.kind, x0, x1, y })
  }
  return out
}

/** Phase 58: where the roaming mascot may go inside the HUD window. */
export const ROAM_AREAS = ['anywhere', 'left', 'right', 'bottom', 'off'] as const
export type RoamArea = (typeof ROAM_AREAS)[number]
export const isRoamArea = (v: unknown): v is RoamArea => ROAM_AREAS.includes(v as RoamArea)

/** Fraction of the window height below which a perch counts as "bottom". */
const BOTTOM_FROM = 0.66

/** The perches cut down to the allowed side or area. The floor always stays (except when off), so there is a spot. */
export function limitPerches(perches: readonly Perch[], vp: Viewport, area: RoamArea): Perch[] {
  if (area === 'anywhere') return [...perches]
  if (area === 'off') return []
  if (area === 'bottom') return perches.filter((p) => p.kind === 'floor' || p.y >= vp.h * BOTTOM_FROM)
  const mid = vp.w / 2
  return perches.flatMap((p) => {
    const x0 = area === 'right' ? Math.max(p.x0, mid) : p.x0
    const x1 = area === 'left' ? Math.min(p.x1, mid) : p.x1
    if (x1 >= x0) return [{ ...p, x0, x1 }]
    if (p.kind !== 'floor') return []
    const x = area === 'left' ? p.x0 : p.x1
    return [{ ...p, x0: x, x1: x }]
  })
}

export const BEHAVIORS = ['wander', 'sit', 'peek', 'stretch', 'nap', 'lookCursor', 'inspect'] as const
export type Behavior = (typeof BEHAVIORS)[number]

export interface RoamContext {
  perches: readonly Perch[]
  viewport: Viewport
  /** Cursor in viewport coordinates, or null when unknown / outside. */
  cursor: { x: number; y: number } | null
  state: MascotState
  /** A session is running or a permission waits: the mascot watches rather than roams. */
  busy: boolean
}

/** Relative weights of the idle behaviors for this moment (0 = not possible). */
export function behaviorWeights(ctx: RoamContext): Record<Behavior, number> {
  const w: Record<Behavior, number> = { wander: 3, sit: 3, peek: 1, stretch: 1.5, nap: 0, lookCursor: ctx.cursor ? 2 : 0, inspect: 1.5 }
  if (ctx.perches.length < 2) {
    w.wander = 1
    w.inspect = 0
  }
  if (!ctx.perches.some((p) => p.kind === 'panel')) w.inspect = 0
  switch (ctx.state) {
    case 'sleeping':
      return { wander: 0, sit: 0, peek: 0, stretch: 0, nap: 1, lookCursor: 0, inspect: 0 }
    case 'happy':
      w.wander *= 2
      w.stretch *= 1.5
      break
    case 'sad':
    case 'worried':
      w.wander *= 0.3
      w.sit *= 2
      break
    case 'thinking':
    case 'talking':
      w.wander *= 0.4
      w.sit *= 1.5
      w.inspect *= 1.5
      break
    default:
      break
  }
  if (ctx.busy) {
    w.wander *= 0.3
    w.stretch *= 0.3
    w.sit *= 1.5
  }
  return w
}

/** Weighted pick; `r` in [0,1). Returns 'sit' if every weight is 0. */
export function pickBehavior(ctx: RoamContext, r: number): Behavior {
  const w = behaviorWeights(ctx)
  const total = BEHAVIORS.reduce((n, b) => n + w[b], 0)
  if (total <= 0) return 'sit'
  let x = Math.min(0.999999, Math.max(0, r)) * total
  for (const b of BEHAVIORS) {
    if (x < w[b]) return b
    x -= w[b]
  }
  return 'sit'
}

type Plan =
  | { kind: 'walk'; toX: number; speed: number }
  | { kind: 'zap'; run: ZapRunner; toPerch: string }
  | { kind: 'jump'; fromX: number; fromY: number; toX: number; toY: number; t: number; dur: number; arc: number; toPerch: string }

export const WALK_SPEED = 55
export const RUN_SPEED = 140

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

export interface RoamSnapshot {
  x: number
  y: number
  facing: Facing
  pose: Pose
  behavior: Behavior | 'directed'
  perch: string
  moving: boolean
  /** True while the character stands still: only then may it take clicks. */
  settled: boolean
}

export class Roamer {
  x: number
  y: number
  facing: Facing = 1
  pose: Pose = 'stand'
  behavior: Behavior | 'directed' = 'sit'
  perch = 'floor'
  private plan: Plan | null = null
  private hold = 0
  private holdPose: Pose = 'stand'
  private onArrive: { pose: Pose; hold: number } | null = null
  /** Phase 30: how it travels between spots. `zap` teleports (glitch out, gap, reveal); `smooth` is the old walk / jump. */
  style: MoveStyle = 'zap'
  /** Calm (reduced motion): single, slower zaps, never more than ~3 flashes per second. */
  calm = false
  /** Called whenever a new idle behavior starts (the layer uses it for the occasional remark). */
  onBegin: ((b: Behavior) => void) | null = null

  constructor(
    start: { x: number; y: number },
    private rand: () => number = Math.random
  ) {
    this.x = start.x
    this.y = start.y
  }

  get moving(): boolean {
    return this.plan !== null
  }

  /** The running zap, if any: the layer reads its view for the painter and `left` for the afterimage. */
  get zap(): ZapRunner | null {
    return this.plan?.kind === 'zap' ? this.plan.run : null
  }

  snapshot(): RoamSnapshot {
    return { x: this.x, y: this.y, facing: this.facing, pose: this.pose, behavior: this.behavior, perch: this.perch, moving: this.moving, settled: !this.plan }
  }

  /** Walk / jump to a perch (and somewhere on it), then strike `pose` for `hold` seconds. Used by "points at the relevant panel". */
  goTo(perches: readonly Perch[], id: string, pose: Pose = 'wave', hold = 3.5, toX?: number): boolean {
    const p = perches.find((q) => q.id === id)
    if (!p) return false
    this.behavior = 'directed'
    this.hold = 0
    this.onArrive = { pose, hold }
    this.startMove(p, toX ?? (p.x0 + p.x1) / 2, true)
    return true
  }

  /** Play a reaction pose right where it stands (surprised at an error, wave at a greeting). */
  react(pose: Pose, hold = 2): void {
    this.settleNow()
    this.plan = null
    this.behavior = 'directed'
    this.onArrive = null
    this.setHold(pose, hold)
  }

  /** Put it somewhere without a move, e.g. when the HUD is restored. */
  placeAt(x: number, y: number, perch: string): void {
    this.x = x
    this.y = y
    this.perch = perch
    this.plan = null
    this.hold = 0
    this.pose = 'stand'
  }

  private setHold(pose: Pose, seconds: number): void {
    this.pose = pose
    this.holdPose = pose
    this.hold = seconds
  }

  /** Cancel a running zap by finishing it where it was heading (never leave it mid-gap at the old perch). */
  private settleNow(): void {
    if (this.plan?.kind !== 'zap') return
    const t = this.plan.run.target
    this.x = t.x
    this.y = t.y
    this.perch = this.plan.toPerch
    this.plan = null
  }

  private startZap(p: Perch, x: number): void {
    const from = { x: this.x, y: this.y }
    const to = { x, y: p.y }
    const lo = Math.min(from.x, to.x) - 20
    const hi = Math.max(from.x, to.x) + 20
    const dist = Math.hypot(to.x - from.x, to.y - from.y)
    const pattern = pickPattern(dist, this.rand())
    const hops = planHops(from, to, pattern, this.calm, this.rand, (v) => clamp(v, lo, hi))
    this.plan = { kind: 'zap', run: new ZapRunner(hops, this.rand), toPerch: p.id }
    this.pose = 'stand'
    this.face(x - this.x)
  }

  private startMove(p: Perch, toX: number, fast: boolean): void {
    this.settleNow()
    const x = clamp(toX, p.x0, p.x1)
    if (this.style === 'zap') return this.startZap(p, x)
    if (p.id === this.perch) {
      const far = Math.abs(x - this.x) > 420
      this.plan = { kind: 'walk', toX: x, speed: fast || far ? RUN_SPEED : WALK_SPEED }
    } else {
      const dist = Math.hypot(x - this.x, p.y - this.y)
      this.plan = {
        kind: 'jump',
        fromX: this.x,
        fromY: this.y,
        toX: x,
        toY: p.y,
        t: 0,
        dur: clamp(0.45 + dist / 700, 0.45, 1.4),
        arc: clamp(30 + dist * 0.12, 30, 120),
        toPerch: p.id
      }
    }
    this.pose = this.plan.kind === 'jump' ? 'surprised' : this.plan.kind === 'walk' && this.plan.speed === RUN_SPEED ? 'run' : 'walk'
    this.face(x - this.x)
  }

  private face(dx: number): void {
    if (Math.abs(dx) > 1) this.facing = dx > 0 ? 1 : -1
  }

  private begin(b: Behavior, ctx: RoamContext): void {
    this.behavior = b
    this.onArrive = null
    this.onBegin?.(b)
    const r = (): number => this.rand()
    const here = ctx.perches.find((p) => p.id === this.perch)
    switch (b) {
      case 'sit':
        this.setHold('sit', 6 + r() * 8)
        break
      case 'stretch':
        this.setHold('stretch', 2.5 + r())
        break
      case 'nap':
        this.setHold('sleep', 12 + r() * 12)
        break
      case 'lookCursor':
        this.setHold('stand', 3 + r() * 3)
        break
      case 'peek': {
        const p = here ?? ctx.perches[0]
        if (!p) return this.setHold('sit', 4)
        this.onArrive = { pose: 'think', hold: 4 }
        this.startMove(p, r() < 0.5 ? p.x0 : p.x1, false)
        break
      }
      case 'inspect': {
        const panels = ctx.perches.filter((p) => p.kind === 'panel')
        const p = panels[Math.floor(r() * panels.length)]
        if (!p) return this.setHold('sit', 4)
        this.onArrive = { pose: 'think', hold: 4 }
        this.startMove(p, p.x0 + r() * (p.x1 - p.x0), false)
        break
      }
      case 'wander': {
        const others = ctx.perches.filter((p) => p.id !== this.perch)
        const pool = others.length && r() < 0.6 ? others : ctx.perches
        const p = pool[Math.floor(r() * pool.length)]
        if (!p) return this.setHold('sit', 4)
        this.onArrive = { pose: 'stand', hold: 1 + r() * 2 }
        this.startMove(p, p.x0 + r() * (p.x1 - p.x0), false)
        break
      }
    }
  }

  tick(dt: number, ctx: RoamContext): void {
    const step = Math.min(dt, 0.1)
    const here = ctx.perches.find((p) => p.id === this.perch)

    // The perch is gone (page changed): drop to the floor / the first remaining perch with a jump.
    if (!here && !(this.plan && (this.plan.kind === 'jump' || this.plan.kind === 'zap'))) {
      const next = ctx.perches[0]
      if (next) this.startMove(next, clamp(this.x, next.x0, next.x1), false)
      return this.advance(step, ctx)
    }
    if (here && !this.plan) {
      // The layout may have shifted under our feet: ease along with it and stay inside its extent.
      this.y += (here.y - this.y) * Math.min(1, step * 8)
      this.x = clamp(this.x, here.x0, here.x1)
    }

    // Mood overrides: asleep means napping; waking up ends the nap with a stretch.
    if (ctx.state === 'sleeping' && this.behavior !== 'nap' && !this.plan) this.begin('nap', ctx)
    else if (ctx.state !== 'sleeping' && this.behavior === 'nap') this.begin('stretch', ctx)

    this.advance(step, ctx)
  }

  private advance(dt: number, ctx: RoamContext): void {
    const p = this.plan
    if (p) {
      if (p.kind === 'zap') {
        p.run.update(dt)
        const at = p.run.at
        this.x = at.x
        this.y = at.y
        if (p.run.done) {
          this.perch = p.toPerch
          this.finishMove()
        }
      } else if (p.kind === 'walk') {
        const d = p.toX - this.x
        const mv = p.speed * dt
        this.face(d)
        if (Math.abs(d) <= mv) {
          this.x = p.toX
          this.finishMove()
        } else this.x += Math.sign(d) * mv
      } else {
        p.t += dt / p.dur
        const k = Math.min(1, p.t)
        const e = k * k * (3 - 2 * k)
        this.x = p.fromX + (p.toX - p.fromX) * e
        this.y = p.fromY + (p.toY - p.fromY) * e - 4 * p.arc * k * (1 - k)
        this.face(p.toX - p.fromX)
        if (p.t >= 1) {
          this.perch = p.toPerch
          this.x = p.toX
          this.y = p.toY
          this.finishMove()
        }
      }
      return
    }
    // Looking at the cursor is the eyes' job (gaze), never a turn-around: facing only follows her own movement.
    if (this.hold > 0) {
      this.hold -= dt
      this.pose = this.holdPose
      return
    }
    this.begin(pickBehavior(ctx, this.rand()), ctx)
  }

  private finishMove(): void {
    this.plan = null
    const a = this.onArrive
    this.onArrive = null
    if (a) this.setHold(a.pose, a.hold)
    else this.setHold('stand', 0.5)
  }
}
