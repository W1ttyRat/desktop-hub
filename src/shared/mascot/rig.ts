/**
 * Phase 29: the full-body Shard rig. A small 2D skeleton (hip, shoulders, elbows, knees) whose joint angles come from
 * per-pose keyframes. Pure and tested; the canvas drawing only reads the solved joint positions.
 *
 * Angles are radians measured from "straight down", positive toward screen +x (`facing` mirrors the whole canvas).
 * A limb is `a` (upper segment, absolute to its parent frame) and `b` (lower segment, relative to the upper one).
 */
import type { Pose } from './pose'

/** Canvas height / width of the full-body character. */
export const MASCOT_ASPECT = 1.55

/**
 * Phase 59: extra canvas on each side, as a share of the figure box width, for hair and tilts that swing past the box
 * (the widest body motion, `dance`, needs 0.19). The result still fits the square pet window.
 */
export const CANVAS_BLEED = 0.2
/** The bleed in CSS px, snapped to whole device px so pixel art stays crisp. */
export const canvasBleed = (width: number, dpr: number): number => Math.round(width * CANVAS_BLEED * dpr) / dpr

export type MascotScale = 'small' | 'medium' | 'large'
export const MASCOT_SCALES: readonly MascotScale[] = ['small', 'medium', 'large']
export const isMascotScale = (v: unknown): v is MascotScale => v === 'small' || v === 'medium' || v === 'large'

/** Character height in px for each place it is shown. */
export const MASCOT_HEIGHTS = {
  panel: { small: 240, medium: 300, large: 380 },
  roam: { small: 120, medium: 150, large: 190 },
  pet: { small: 220, medium: 280, large: 360 }
} as const
export type MascotPlace = keyof typeof MASCOT_HEIGHTS

export const presetSizes = (s: MascotScale): MascotSizes => ({
  panel: MASCOT_HEIGHTS.panel[s],
  roam: MASCOT_HEIGHTS.roam[s],
  pet: MASCOT_HEIGHTS.pet[s]
})

/** The preset these sizes match exactly, or null for a custom mix. */
export const presetOf = (v: MascotSizes): MascotScale | null =>
  MASCOT_SCALES.find((s) => MASCOT_PLACES.every((p) => MASCOT_HEIGHTS[p][s] === v[p])) ?? null

export function clampSize(place: MascotPlace, v: unknown): number {
  const { min, max } = MASCOT_LIMITS[place]
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : MASCOT_HEIGHTS[place].medium
}

/** Any stored or received value to valid sizes. A pre-phase-58 preset name (the old saved scale) is migrated. */
export function sanitizeSizes(raw: unknown): MascotSizes {
  if (isMascotScale(raw)) return presetSizes(raw)
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<MascotPlace, unknown>>
  return { panel: clampSize('panel', r.panel), roam: clampSize('roam', r.roam), pet: clampSize('pet', r.pet) }
}

/**
 * Phase 58: the free size range per place, in px. The drawn strips are 384 px tall, so the upper limits stay near that;
 * the Live2D canvas renders at the screen's own resolution at any size.
 */
export const MASCOT_LIMITS = {
  panel: { min: 160, max: 480 },
  roam: { min: 80, max: 280 },
  pet: { min: 140, max: 480 }
} as const

export type MascotSizes = Record<MascotPlace, number>
export const MASCOT_PLACES: readonly MascotPlace[] = ['panel', 'roam', 'pet']

/** Fraction of the canvas height where the soles are, so the canvas bottom edge is just below the feet. */
export const GROUND = 0.985

/** Hip height (u above the seat's legs-end line) of the perch pose: constant, so the seat point never bobs. */
export const PERCH_HIP = 1.7

/** Bone lengths in head units `u` (phase 32: u = head width = `SHARD_DIMS.unit` * canvas width). */
export const BONES = { torso: 1.3, armUp: 0.62, armLo: 0.55, thigh: 0.8, shin: 0.74, boot: 0.24 } as const
/** Shoulder joints sit this far (u) from the torso axis and below the shoulder line. */
export const SHOULDER = { x: 0.58, y: 0.12 } as const
/** Hip joints sit this far (u) from the pelvis centre. */
export const HIP_X = 0.18

/**
 * Phase 32 proportions in u (u = head width), shared by the drawer, the pet hit-test and the tests.
 * Slim figure: head about 1.0u wide and ~1.05u tall, shoulders 1.0u tapering to a 0.6u waist.
 */
export const SHARD_DIMS = {
  /** u as a fraction of the canvas width. */
  unit: 0.3,
  /** Torso axis as a fraction of the canvas width (the hair crest sweeps right, so the figure sits left of centre). */
  axisX: 0.46,
  head: { w: 1.0, h: 1.05 },
  /** Face centre above the shoulder line, and how much the head grows from the phase 27 face (face half-width 0.92 -> 0.5). */
  faceY: -0.66,
  headScale: 0.543,
  neckHalf: 0.14,
  shoulders: 1.0,
  waist: 0.6,
  hips: 0.68,
  upperArm: 0.18,
  foreArm: 0.12,
  thighTop: 0.26,
  thighBottom: 0.15,
  shin: 0.1,
  boot: 0.28,
  /** Total widths (u) of the widest decorations. */
  pauldrons: 1.3,
  hair: 1.9,
  /** Outline weights in u: outer contour and inner lines. */
  outline: 0.05,
  inner: 0.025
} as const

export interface Limb {
  a: number
  b: number
}

export interface Rig {
  /** Torso lean around the hip (radians, + = toward +x). */
  lean: number
  /** Extra head tilt (radians). */
  head: number
  /** Whole body lifted off the ground (u), for hops. */
  lift: number
  /** Coat tail swing, -1..1. */
  coat: number
  armL: Limb
  armR: Limb
  legL: Limb
  legR: Limb
}

const limb = (a: number, b: number): Limb => ({ a, b })

/** Target rig for a pose at time `t` seconds. Deterministic. */
export function rigFor(pose: Pose, t: number): Rig {
  const breathe = Math.sin(t * 1.6)
  const base: Rig = {
    lean: 0,
    head: 0,
    lift: 0,
    coat: Math.sin(t * 1.3) * 0.25,
    armL: limb(-0.12 - breathe * 0.02, -0.08),
    armR: limb(0.12 + breathe * 0.02, 0.08),
    legL: limb(-0.07, 0),
    legR: limb(0.07, 0)
  }
  switch (pose) {
    case 'stand':
      return base
    case 'arrive':
    case 'leave':
    case 'land':
      return base
    case 'watch':
      return { ...base, lean: 0.03, head: 0.08 }
    case 'perch':
    case 'perch_watch':
    case 'perch_music': {
      // Sitting on a window edge, legs dangling and swinging; the hip stays at PERCH_HIP whatever the legs do.
      const music = pose === 'perch_music'
      const sw = Math.sin(t * (music ? 2 : 1.8))
      const r: Rig = {
        ...base,
        lean: music ? Math.sin(t) * 0.07 : 0.02,
        head: music ? Math.sin(t + 0.6) * 0.1 : 0,
        armL: limb(music ? -0.5 + Math.sin(t * 2) * 0.5 : -0.3, music ? 0.5 : 0.1),
        armR: limb(music ? 0.5 + Math.sin(t * 2 + 1) * 0.5 : 0.3, music ? -0.5 : -0.1),
        legL: limb(-0.08 + sw * 0.22, -0.55 - Math.max(0, sw) * 0.5),
        legR: limb(0.08 - sw * 0.22, -0.55 - Math.max(0, -sw) * 0.5)
      }
      return { ...r, lift: PERCH_HIP - hipHeight(r) }
    }
    case 'dangle': {
      // Held by the collar: arms flail upward, legs kick, the whole body hangs a little off the ground.
      const s = Math.sin(t * 9)
      const c = Math.cos(t * 9)
      return {
        ...base,
        lift: 0.35,
        lean: s * 0.05,
        head: -0.1,
        coat: s,
        armL: limb(-1.9 - c * 0.5, -0.5 * s),
        armR: limb(1.9 + s * 0.5, 0.5 * c),
        legL: limb(-0.2 + s * 0.45, -0.7 - Math.max(0, c) * 0.4),
        legR: limb(0.2 + c * 0.45, -0.7 - Math.max(0, s) * 0.4)
      }
    }
    case 'tossed': {
      const s = Math.sin(t * 9)
      return {
        ...base,
        lift: 0.2,
        coat: s,
        armL: limb(-2.6, 0.3 * s),
        armR: limb(2.6, -0.3 * s),
        legL: limb(-0.5, -0.6),
        legR: limb(0.5, -0.6)
      }
    }
    case 'laydown':
    case 'laydown_sleep':
      return {
        ...base,
        head: 0.05,
        armL: limb(-0.3, 0.3),
        armR: limb(0.3, -0.3),
        legL: limb(-0.1, 0.05),
        legR: limb(0.1, -0.05)
      }
    case 'dance': {
      const beat = Math.sin(t * 5)
      const half = Math.sin(t * 2.5)
      return {
        ...base,
        lean: half * 0.12,
        head: half * 0.12,
        lift: Math.abs(beat) * 0.08,
        coat: beat,
        armL: limb(-1.0 - beat * 1.2, -0.6),
        armR: limb(1.0 - beat * 1.2, 0.6),
        legL: limb(-0.12 + half * 0.2, Math.max(0, -beat) * -0.5),
        legR: limb(0.12 + half * 0.2, Math.max(0, beat) * -0.5)
      }
    }
    case 'walk':
    case 'run': {
      const run = pose === 'run'
      const ph = t * (run ? 11 : 7)
      const amp = run ? 0.7 : 0.5
      const bend = run ? 1.25 : 0.75
      const s = Math.sin(ph)
      const c = Math.cos(ph)
      const elbow = run ? 1.3 : 0.5
      const legL = limb(s * amp, -Math.max(0, c) * bend)
      const legR = limb(-s * amp, -Math.max(0, -c) * bend)
      return {
        lean: run ? 0.2 : 0.06,
        head: 0,
        lift: run ? Math.abs(s) * 0.12 : 0,
        coat: s,
        armL: limb(-0.12 + legR.a * (run ? 1 : 0.8), elbow),
        armR: limb(0.12 + legL.a * (run ? 1 : 0.8), elbow),
        legL,
        legR
      }
    }
    case 'sit':
      return {
        ...base,
        armL: limb(-0.45, 0.25),
        armR: limb(0.45, -0.25),
        legL: limb(-1.1, 1.0),
        legR: limb(1.1, -1.0)
      }
    case 'sleep':
      return {
        ...base,
        lean: 0.28 + Math.sin(t * 0.8) * 0.015,
        head: 0.12,
        armL: limb(-0.35, 0.3),
        armR: limb(0.35, -0.3),
        legL: limb(-1.1, 1.0),
        legR: limb(1.1, -1.0)
      }
    case 'wave':
      return { ...base, lean: Math.sin(t * 4.5) * 0.03, armR: limb(2.8, Math.sin(t * 9) * 0.5) }
    case 'point':
      return { ...base, head: -0.05, armL: limb(-1.6, 0) }
    case 'think':
      return { ...base, head: -0.09, armR: limb(-0.35, 3.8) }
    case 'surprised': {
      const hop = Math.abs(Math.sin(t * 8))
      return {
        ...base,
        lift: hop * 0.35,
        armL: limb(-2.3, -0.2),
        armR: limb(2.3, 0.2),
        legL: limb(-0.25, 0.1 * hop),
        legR: limb(0.25, -0.1 * hop)
      }
    }
    case 'stretch': {
      const k = (Math.sin(t * 2.2) + 1) / 2
      return { ...base, lean: -0.1 * k, armL: limb(-(2.6 + 0.5 * k), 0), armR: limb(2.6 + 0.5 * k, 0) }
    }
  }
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const mixLimb = (a: Limb, b: Limb, k: number): Limb => ({ a: mix(a.a, b.a, k), b: mix(a.b, b.b, k) })

/** Linear blend of two rigs (k = 0 gives `a`, 1 gives `b`). */
export function lerpRig(a: Rig, b: Rig, k: number): Rig {
  return {
    lean: mix(a.lean, b.lean, k),
    head: mix(a.head, b.head, k),
    lift: mix(a.lift, b.lift, k),
    coat: mix(a.coat, b.coat, k),
    armL: mixLimb(a.armL, b.armL, k),
    armR: mixLimb(a.armR, b.armR, k),
    legL: mixLimb(a.legL, b.legL, k),
    legR: mixLimb(a.legR, b.legR, k)
  }
}

/** Eases the drawn rig toward the pose's target so pose changes glide instead of snapping. */
export class RigSmoother {
  current: Rig
  constructor(start: Rig = rigFor('stand', 0)) {
    this.current = start
  }
  /** `rate` is 1/seconds; ~12 settles in a quarter of a second. */
  update(target: Rig, dt: number, rate = 12): Rig {
    this.current = lerpRig(this.current, target, 1 - Math.exp(-Math.max(0, dt) * rate))
    return this.current
  }
}

export interface Vec {
  x: number
  y: number
}

/** Forward kinematics of a two-segment limb from `origin`; lengths in the same unit as `origin`. */
export function solveLimb(origin: Vec, l: Limb, up: number, lo: number): { mid: Vec; end: Vec } {
  const mid = { x: origin.x + Math.sin(l.a) * up, y: origin.y + Math.cos(l.a) * up }
  const w = l.a + l.b
  return { mid, end: { x: mid.x + Math.sin(w) * lo, y: mid.y + Math.cos(w) * lo } }
}

/** Legs with the hip at the pelvis centre (0, 0), in u. `ankle` is the end of the shin. */
export function solveLegs(r: Rig): { L: { knee: Vec; ankle: Vec }; R: { knee: Vec; ankle: Vec } } {
  const L = solveLimb({ x: -HIP_X, y: 0 }, r.legL, BONES.thigh, BONES.shin)
  const R = solveLimb({ x: HIP_X, y: 0 }, r.legR, BONES.thigh, BONES.shin)
  return { L: { knee: L.mid, ankle: L.end }, R: { knee: R.mid, ankle: R.end } }
}

/** How far (u) the lowest sole hangs below the pelvis; the hip is placed this high above the ground so the feet stay anchored. */
export function hipHeight(r: Rig): number {
  const { L, R } = solveLegs(r)
  return Math.max(L.ankle.y, R.ankle.y) + BONES.boot
}
