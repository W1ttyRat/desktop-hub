/**
 * Code-driven poses for a Live2D rig with arms (Volt): what a pose adds to the face, arms and whole body, how
 * visible she is and which effects show, `e` seconds after the pose started. Pure and tested.
 */
import type { FxSpot, MoodFace } from './mood'
import { track } from './mood'
import type { Pose } from './pose'
import type { BodyMotion } from './sprites'

export type PoseFace = Partial<MoodFace>

export interface PoseShow {
  face: PoseFace
  /** Replaces the clip's own wobble; null keeps it. */
  motion: BodyMotion | null
  alpha: number
  fx: FxSpot[]
}

/** Dance tempo, beats per second; the media host only says that something plays (same as sitting with music). */
const BEAT_HZ = 1.7
/** Length of the arrive and leave clips; the pet window hides right after. */
const BEAM_S = 0.5

const none = (): PoseShow => ({ face: {}, motion: null, alpha: 1, fx: [] })
const body = (m: Partial<BodyMotion>): BodyMotion => ({ dy: 0, dx: 0, rot: 0, sx: 1, sy: 1, ...m })
const fade = (k: number): number => Math.max(0, Math.min(1, k * 5, (1 - k) * 2.5))

/** Sparkles that fly out of (or into) the figure's middle; `k` 0..1 is how far out they are. */
function burst(k: number, out: boolean, alpha: number): FxSpot[] {
  const spread = out ? k : 1 - k
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2 + 0.4
    return { shape: 'sparkle' as const, x: 0.46 + Math.cos(a) * (0.12 + 0.3 * spread), y: 0.5 + Math.sin(a) * (0.2 + 0.28 * spread), r: 0.016 + (i % 2) * 0.01, alpha }
  })
}

/** `calm`: no arms, no extra body motion; the fade of arriving and leaving stays, it is a change of state. */
export function poseShow(pose: Pose, e: number, calm: boolean): PoseShow {
  switch (pose) {
    case 'wave': {
      if (calm) return none()
      const up = track(e, [[0, 0], [0.3, 1]])
      return {
        ...none(),
        // Only the arm waves; without this the clip's own wobble rocks the whole figure.
        motion: body({}),
        face: { waveR: 1, handR: Math.sin(e * 9) * up, headZ: 0.3 * up, brow: 0.2 * up, blush: 0.4 * up }
      }
    }
    case 'point': {
      if (calm) return none()
      const up = track(e, [[0, 0], [0.3, 1]])
      return { ...none(), motion: body({}), face: { pointL: 1, headX: -0.4 * up, eyeX: -0.6 * up, brow: 0.3 * up } }
    }
    case 'stretch': {
      if (calm) return none()
      const k = track(e % 4.2, [[0, 0], [1, 1], [2.8, 1], [3.8, 0]])
      return { ...none(), face: { stretch: k > 0.5 ? 1 : 0, armL: k, armR: k, elbowL: -0.8 * k, elbowR: -0.8 * k, headY: 0.35 * k, lean: -0.5 * k, shut: k > 0.4, mouth: 0.4 * k * (e % 4.2 > 1.2 && e % 4.2 < 2.4 ? 1 : 0) } }
    }
    case 'surprised': {
      const lift = track(e, [[0, 0], [0.22, 1]])
      const face: PoseFace = { brow: 0.9, mouth: 0.7, headY: 0.25, tilt: -0.5 }
      const fx: FxSpot[] = [{ shape: 'bang', x: 0.74, y: 0.1 - 0.02 * lift, r: 0.04, alpha: track(e, [[0, 0], [0.15, 1]]) }]
      if (calm) return { ...none(), face, fx }
      // Floats a little off the ground, bobbing slowly and shaking quickly.
      const shake = Math.sin(e * 38) * lift
      return {
        face: { ...face, armL: 0.45 * lift + shake * 0.08, armR: 0.45 * lift - shake * 0.08, elbowL: 0.5 * lift, elbowR: 0.5 * lift, headZ: shake * 0.2 },
        motion: body({ dy: -0.05 * lift + Math.sin(e * 3) * 0.006 * lift, dx: shake * 0.005, rot: Math.sin(e * 31) * 0.012 * lift, sx: 0.97, sy: 1.05 }),
        alpha: 1,
        fx
      }
    }
    case 'dance': {
      if (calm) return none()
      const w = e * BEAT_HZ
      const sway = Math.sin(Math.PI * w)
      const hop = Math.abs(sway)
      const on = Math.min(1, e * 4)
      return {
        face: {
          armL: (0.3 + 0.7 * sway) * on,
          armR: (0.3 - 0.7 * sway) * on,
          elbowL: 0.6 * on,
          elbowR: 0.6 * on,
          hand: on > 0.5 ? 1 : 0,
          headZ: sway * 0.9 * on,
          headY: (0.2 - 0.5 * (1 - hop) ** 3) * on,
          bodyZ: sway * 0.8 * on,
          brow: 0.3,
          mouth: 0.25 * hop,
          blush: 0.5 * on
        },
        motion: body({ dy: -hop * 0.035 * on, dx: sway * 0.022 * on, rot: sway * 0.05 * on, sy: 1 - 0.03 * (1 - hop) * on, sx: 1 + 0.02 * (1 - hop) * on }),
        alpha: 1,
        fx: []
      }
    }
    case 'arrive': {
      const k = Math.min(1, e / BEAM_S)
      const hello = calm ? {} : { armL: 0.5 * track(k, [[0.6, 0], [1, 1]]), elbowL: 0.9 * track(k, [[0.6, 0], [1, 1]]) }
      return {
        face: { ...hello, brow: 0.3, mouth: 0.2 * k, blush: 0.5 * k },
        // Beams in as a thin tall column that settles into the figure.
        motion: body(calm ? {} : { sx: track(e, [[0, 0.15], [0.25, 1.06], [BEAM_S, 1]]), sy: track(e, [[0, 1.25], [0.25, 0.96], [BEAM_S, 1]]), dy: -0.04 * (1 - k) ** 2 }),
        alpha: track(e, [[0, 0], [0.3, 1]]),
        fx: calm || k >= 1 ? [] : burst(k, false, fade(k))
      }
    }
    case 'leave': {
      const k = Math.min(1, e / BEAM_S)
      const bye = calm ? {} : { armL: 0.7 * track(k, [[0, 0], [0.3, 1]]), elbowL: 0.9 * track(k, [[0, 0], [0.3, 1]]), handL: Math.sin(e * 14) * 0.5 }
      return {
        face: { ...bye, mouth: 0.2, brow: 0.2 },
        // Squeezes into a tall thin column that rises, shrinks and fades.
        motion: body(calm ? {} : { sx: track(e, [[0, 1], [0.12, 1.05], [BEAM_S, 0.08]]), sy: track(e, [[0, 1], [0.12, 0.93], [BEAM_S, 1.5]]), dy: -0.12 * k * k }),
        alpha: track(e, [[0, 1], [0.1, 1], [BEAM_S, 0]]),
        fx: calm || k >= 1 ? [] : burst(k, true, fade(k))
      }
    }
    default:
      return none()
  }
}

/** Arms and a yawn while lying down or getting up; `lying` 0 stands .. 1 flat, `rising` while getting up. Not in calm mode. */
export function lieFace(lying: number, rising: boolean): PoseFace {
  const mid = Math.sin(Math.PI * lying)
  if (rising) return { armL: 0.8 * mid, armR: 0.8 * mid, elbowL: 0.5 * mid, elbowR: 0.5 * mid, mouth: 0.45 * mid, headY: 0.2 * mid }
  return { armL: -0.3 * mid, armR: -0.3 * mid, elbowL: 0.2 * mid, elbowR: 0.2 * mid }
}
