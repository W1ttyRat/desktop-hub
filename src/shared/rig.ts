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

/** The pet window is a square this big (the largest pet height); the character sits at its bottom centre. */
export const PET_WINDOW = MASCOT_HEIGHTS.pet.large

/** Fraction of the canvas height where the soles are, so the canvas bottom edge is just below the feet. */
export const GROUND = 0.985

/** Bone lengths in head units `u` (u = 0.15 * canvas width). */
export const BONES = { torso: 2.3, armUp: 1.5, armLo: 1.4, thigh: 1.8, shin: 1.7, boot: 0.5 } as const
/** Shoulder joints sit this far (u) from the torso axis and below the shoulder line. */
export const SHOULDER = { x: 1.45, y: 0.35 } as const
/** Hip joints sit this far (u) from the pelvis centre. */
export const HIP_X = 0.55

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
    case 'think':
      return { ...base, head: -0.09, armR: limb(-0.35, 3.8) }
    case 'surprised': {
      const hop = Math.abs(Math.sin(t * 8))
      return {
        ...base,
        lift: hop * 0.5,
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
