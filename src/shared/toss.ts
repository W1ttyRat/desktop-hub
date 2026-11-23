/**
 * Phase 34: throwing the pet. While dragged she dangles; on release the throw velocity is measured from the last
 * cursor samples and she flies with gravity and light air drag, bounces once off the screen edges, and lands on the
 * nearest surface below (taskbar top or a window edge). Pure and tested: all positions are the FEET point in DIPs.
 */

export interface Sample {
  x: number
  y: number
  /** ms */
  t: number
}

/** Only samples this recent count towards the throw velocity. */
export const SAMPLE_WINDOW_MS = 120
export const MAX_SPEED = 3200
/** A release slower than this is just "put down": she drops straight down. */
export const MIN_THROW = 140

export interface Vel {
  vx: number
  vy: number
}

/** Velocity (DIPs / s) from the cursor samples of a drag, newest last; clamped to `MAX_SPEED`. */
export function releaseVelocity(samples: readonly Sample[]): Vel {
  if (samples.length < 2) return { vx: 0, vy: 0 }
  const end = samples[samples.length - 1]
  const from = samples.find((s) => end.t - s.t <= SAMPLE_WINDOW_MS) ?? samples[0]
  const dt = end.t - from.t
  if (dt < 8) return { vx: 0, vy: 0 }
  let vx = ((end.x - from.x) / dt) * 1000
  let vy = ((end.y - from.y) / dt) * 1000
  const sp = Math.hypot(vx, vy)
  if (sp > MAX_SPEED) {
    vx = (vx / sp) * MAX_SPEED
    vy = (vy / sp) * MAX_SPEED
  }
  return Math.hypot(vx, vy) < MIN_THROW ? { vx: 0, vy: 0 } : { vx, vy }
}

export interface Body extends Vel {
  /** Feet point. */
  x: number
  y: number
  bounces: number
  /** Total time in flight (s), for the tumble spin and as a safety stop. */
  age: number
}

/** A horizontal surface she can land on: y and the x range. */
export interface Surface {
  /** Set for window edges: which window it is, so a landing can become a perch. */
  winId?: number
  y: number
  x0: number
  x1: number
}

export interface Field {
  /** Where the feet may be: the union's bounding box of the displays' work areas, kept simple (per display for the floor). */
  bounds: { x0: number; x1: number; top: number }
  surfaces: readonly Surface[]
  calm: boolean
}

export const GRAVITY = 2600
export const AIR_DRAG = 0.6
export const RESTITUTION = 0.45
/** Calm mode: throws are softened to a short glide, with no bounce. */
export const CALM_MAX = 520
export const CALM_DRAG = 5
export const MAX_FLIGHT_S = 4

export function startBody(feet: { x: number; y: number }, v: Vel, calm: boolean): Body {
  let { vx, vy } = v
  if (calm) {
    const sp = Math.hypot(vx, vy)
    const k = sp > CALM_MAX ? CALM_MAX / sp : 1
    vx *= k * 0.6
    vy = Math.max(0, vy * k * 0.6)
  }
  return { x: feet.x, y: feet.y, vx, vy, bounces: 0, age: 0 }
}

export interface StepResult {
  body: Body
  /** Set when she touched down this step. */
  landed: Surface | null
  /** Set when she bounced off an edge this step. */
  bounced: boolean
}

/**
 * Advances the throw by `dt` seconds (callers keep steps small, ~16 ms). Landing: the feet cross a surface from
 * above while moving down. `surfaces` must include the screen floor (taskbar top) as a wide segment.
 */
export function stepToss(b: Body, dt: number, f: Field): StepResult {
  const drag = Math.exp(-(f.calm ? CALM_DRAG : AIR_DRAG) * dt)
  let vx = b.vx * drag
  let vy = f.calm ? b.vy * drag + GRAVITY * 0.35 * dt : (b.vy + GRAVITY * dt) * drag
  const px = b.x
  const py = b.y
  let x = px + vx * dt
  let y = py + vy * dt
  let bounces = b.bounces
  let bounced = false
  if (x < f.bounds.x0 || x > f.bounds.x1) {
    x = x < f.bounds.x0 ? f.bounds.x0 : f.bounds.x1
    if (!f.calm && bounces < 1) {
      vx = -vx * RESTITUTION
      bounces++
      bounced = true
    } else vx = 0
  }
  if (y < f.bounds.top) {
    y = f.bounds.top
    if (!f.calm && bounces < 1 && vy < 0) {
      vy = -vy * RESTITUTION
      bounces++
      bounced = true
    } else vy = Math.max(0, vy)
  }
  let landed: Surface | null = null
  if (vy > 0) {
    // The highest surface crossed between the old and new feet position (so a thin window edge cannot be skipped).
    for (const s of f.surfaces) {
      if (x < s.x0 || x > s.x1) continue
      if (py <= s.y + 0.5 && y >= s.y && (!landed || s.y < landed.y)) landed = s
    }
  }
  const age = b.age + dt
  if (!landed && age > MAX_FLIGHT_S) landed = f.surfaces.reduce((best, s) => (s.y < best.y ? s : best), f.surfaces[0] ?? { y, x0: x, x1: x })
  if (landed) y = landed.y
  return { body: { x, y, vx: landed ? 0 : vx, vy: landed ? 0 : vy, bounces, age }, landed, bounced }
}
