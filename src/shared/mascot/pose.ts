/** Body poses of the roaming mascot (phase 27) and the canvas transform each one implies. Pure and tested. */

export const POSES = ['stand', 'walk', 'run', 'sit', 'sleep', 'wave', 'point', 'think', 'surprised', 'stretch',
  // phase 34: pet-only poses; each is also the name of its sprite clip
  'perch', 'perch_music', 'dangle', 'tossed', 'land', 'laydown', 'laydown_sleep', 'dance', 'arrive', 'leave',
  // phase 63: drawn with the idle / perch clips plus an effect
  'watch', 'perch_watch'
] as const
export type Pose = (typeof POSES)[number]

export type Facing = 1 | -1

export const isPose = (v: unknown): v is Pose => typeof v === 'string' && (POSES as readonly string[]).includes(v)

/** Offsets as fractions of the canvas size, a rotation in radians and a squash/stretch scale, anchored at the bottom centre. */
export interface PoseTransform {
  dx: number
  dy: number
  rot: number
  sx: number
  sy: number
}

/** Time `t` in seconds. Deterministic, so it is testable and the pet window and the HUD agree. */
export function poseTransform(pose: Pose, t: number): PoseTransform {
  switch (pose) {
    case 'walk':
      return { dx: 0, dy: -Math.abs(Math.sin(t * 7)) * 0.025, rot: Math.sin(t * 7) * 0.05 + 0.03, sx: 1, sy: 1 }
    case 'run':
      return { dx: 0, dy: -Math.abs(Math.sin(t * 11)) * 0.05, rot: Math.sin(t * 11) * 0.06 + 0.12, sx: 1.03, sy: 0.97 }
    case 'sit':
      return { dx: 0, dy: 0.05, rot: Math.sin(t * 0.9) * 0.015, sx: 1.04, sy: 0.9 }
    case 'sleep':
      return { dx: 0, dy: 0.06, rot: 0.1 + Math.sin(t * 0.7) * 0.012, sx: 1.03, sy: 0.9 + Math.sin(t * 0.7) * 0.01 }
    case 'wave':
      return { dx: 0, dy: 0, rot: Math.sin(t * 9) * 0.1, sx: 1, sy: 1 }
    case 'point':
      return { dx: 0, dy: 0, rot: -0.04, sx: 1, sy: 1 }
    case 'think':
      return { dx: 0, dy: 0, rot: -0.09, sx: 1, sy: 1 }
    case 'surprised': {
      const hop = Math.abs(Math.sin(t * 8))
      return { dx: 0, dy: -hop * 0.04, rot: 0, sx: 0.96, sy: 1.08 }
    }
    case 'stretch': {
      const k = (Math.sin(t * 2.2) + 1) / 2
      return { dx: 0, dy: 0, rot: 0, sx: 1 - 0.06 * k, sy: 1 + 0.1 * k }
    }
    case 'dangle':
      return { dx: 0, dy: 0, rot: Math.sin(t * 6) * 0.08, sx: 1, sy: 1 }
    case 'tossed':
      return { dx: 0, dy: 0, rot: t * 9, sx: 1, sy: 1 }
    case 'dance':
      return { dx: Math.sin(t * 5) * 0.02, dy: -Math.abs(Math.sin(t * 5)) * 0.03, rot: Math.sin(t * 5) * 0.06, sx: 1, sy: 1 }
    case 'perch_music':
      return { dx: 0, dy: 0, rot: Math.sin(t * 3.2) * 0.05, sx: 1, sy: 1 }
    case 'laydown':
    case 'laydown_sleep':
      return { dx: 0, dy: 0.06, rot: Math.PI / 2, sx: 0.7, sy: 0.7 }
    case 'watch':
      return { dx: 0, dy: 0, rot: 0.04 + Math.sin(t * 1.2) * 0.01, sx: 1, sy: 1 }
    case 'perch_watch':
    case 'perch':
    case 'land':
    case 'arrive':
    case 'leave':
    case 'stand':
      return { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 }
  }
}
