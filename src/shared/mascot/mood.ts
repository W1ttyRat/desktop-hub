/**
 * Phase 64: the happy, worried, sad and think animations. Each mood has three variants, each a short gesture
 * (anticipation, action, settle) followed by a quiet hold, plus small effects around the head. Pure and tested.
 */
import type { BodyMotion, ClipName } from './sprites'

export const MOODS = ['happy', 'worried', 'sad', 'think'] as const
export type Mood = (typeof MOODS)[number]
export const isMood = (clip: ClipName): clip is Mood => (MOODS as readonly string[]).includes(clip)
export const MOOD_VARIANTS = 3

/** Added to the model's face and head. Angles and eyes are look units (-1..1); zero changes nothing. */
export interface MoodFace {
  headX: number
  headY: number
  headZ: number
  bodyZ: number
  eyeX: number
  eyeY: number
  brow: number
  /** Mouth opening 0..1. */
  mouth: number
  /** Eyes shut (a happy squint, a slow sad blink). */
  shut: boolean
  /** Rigs with arms only (Volt): blush 0..1, brow tilt (+1 inner ends down, -1 up), lean forward -1..1. */
  blush?: number
  tilt?: number
  lean?: number
  /** Eye smile 0..1, brow bend -1..1 (+1 happy arch) and tears 0..1. */
  smile?: number
  browForm?: number
  tear?: number
  /** Deforming rigs only: eyelids lowered 0..1 and a mouth form offset (-1 a pout). */
  lid?: number
  form?: number
  /** Shoulder and elbow per side, -1..1 (0 = hanging), and the wrist, -1..1. */
  armL?: number
  armR?: number
  elbowL?: number
  elbowR?: number
  handL?: number
  handR?: number
  /** Hand pose 0 open, 1 fist, 2 relaxed, 3 pointing; not eased, both hands. */
  hand?: number
  /** Painted waving arm per side (screen left / right), shown above 0.5; `handL`/`handR` swing its forearm. */
  waveL?: number
  waveR?: number
  /** Painted pointing arm (screen left) and both painted raised arms, shown above 0.5. */
  pointL?: number
  stretch?: number
}

/** The numeric face keys that only a rig with arms uses. */
export const ARM_KEYS = ['blush', 'tilt', 'lean', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'smile', 'browForm', 'tear'] as const

export type FxShape = 'sparkle' | 'heart' | 'drop' | 'question' | 'dot' | 'puff' | 'zzz' | 'bang'

export interface FxSpot {
  shape: FxShape
  /** Fractions of the figure box width / height. */
  x: number
  y: number
  /** Fraction of the figure height. */
  r: number
  alpha: number
}

export interface MoodFrame {
  /** Whole-body motion about the feet; small, since the face carries the emotion on a model. */
  motion: BodyMotion
  face: MoodFace
  fx: FxSpot[]
}

/** Seconds from one gesture to the next. */
export const MOOD_PERIOD: Record<Mood, number> = { happy: 3.6, worried: 3.8, sad: 5.5, think: 4.8 }
/** Calm mode: the face stays readable, the body is still and there are no effects. */
const CALM_FACE = 0.45

/** Eased value through `[time, value]` keys; holds the first and last value outside them. */
export function track(u: number, keys: readonly (readonly [number, number])[]): number {
  if (u <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]
    if (u > t1) continue
    const [t0, v0] = keys[i - 1]
    const k = (u - t0) / Math.max(1e-6, t1 - t0)
    return v0 + (v1 - v0) * k * k * (3 - 2 * k)
  }
  return keys[keys.length - 1][1]
}

/** 0..1 through the window `from`..`from + len`, or null outside it. */
const span = (u: number, from: number, len: number): number | null => (u < from || u >= from + len ? null : (u - from) / len)
/** Fades in fast and out slowly over 0..1. */
const fade = (k: number): number => Math.min(1, k * 5, (1 - k) * 2.5)

const still = (): BodyMotion => ({ dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 })
const rest = (): MoodFace => ({ headX: 0, headY: 0, headZ: 0, bodyZ: 0, eyeX: 0, eyeY: 0, brow: 0, mouth: 0, shut: false })
/** Squash (negative) or stretch of the whole body, keeping its area about the same. */
const squash = (m: BodyMotion, v: number): BodyMotion => ({ ...m, sy: 1 + v, sx: 1 - v * 0.6 })

/** Things that rise from the shoulders, alternating sides. */
function rising(u: number, shape: FxShape, count: number, from: number, gap: number, life: number): FxSpot[] {
  const out: FxSpot[] = []
  for (let i = 0; i < count; i++) {
    const k = span(u, from + i * gap, life)
    if (k === null) continue
    const side = i % 2 === 0 ? 1 : -1
    out.push({ shape, x: 0.46 + side * (0.27 + 0.05 * (i % 3)) + Math.sin(k * 5 + i) * 0.025, y: 0.34 - k * 0.24 - (i % 3) * 0.02, r: 0.022, alpha: fade(k) })
  }
  return out
}

type Gesture = (u: number) => MoodFrame

/** A small hop: crouch, jump with a laugh, land, settle into a smile. */
const cheer: Gesture = (u) => {
  const hop = track(u, [[0.2, 0], [0.38, 1], [0.58, 0]])
  const up = track(u, [[0.15, 0], [0.36, 1], [1.4, 0.8], [2.6, 0.5], [3.4, 0]])
  const m = squash(still(), track(u, [[0, 0], [0.18, -0.03], [0.32, 0.025], [0.58, 0], [0.66, -0.022], [0.82, 0.008], [1, 0]]))
  const burst = span(u, 0.3, 1.1)
  const fx: FxSpot[] =
    burst === null
      ? []
      : [-2.6, -1.9, -1.25, -0.55, 0.05].map((a, i) => ({
          shape: 'sparkle' as const,
          x: 0.46 + Math.cos(a) * (0.26 + 0.16 * burst),
          y: 0.19 + Math.sin(a) * (0.1 + 0.07 * burst),
          r: 0.018 + (i % 2) * 0.01,
          alpha: fade(burst)
        }))
  return {
    motion: { ...m, dy: -hop * 0.045 },
    face: {
      ...rest(),
      headY: track(u, [[0, 0], [0.18, -0.25], [0.38, 0.45], [0.7, -0.1], [1.1, 0.12]]),
      headZ: track(u, [[0.6, 0], [1.3, 0.55], [2.4, 0.45], [3.2, 0]]),
      brow: 0.2,
      mouth: track(u, [[0.18, 0], [0.34, 0.85], [0.9, 0.6], [1.3, 0]]),
      shut: u > 0.3 && u < 1.05,
      armL: up * 0.95,
      armR: up * 0.95,
      elbowL: up * 0.8,
      elbowR: up * 0.8,
      hand: up > 0.3 ? 1 : 0,
      waveL: up > 0.3 ? 1 : 0,
      waveR: up > 0.3 ? 1 : 0,
      handL: Math.sin(u * 11) * up,
      handR: Math.sin(u * 11) * up,
      blush: track(u, [[0.2, 0], [0.7, 0.8], [3, 0.8], [3.6, 0]]),
      smile: track(u, [[0.1, 0], [0.4, 1], [3, 1], [3.6, 0]]),
      browForm: 1
    },
    fx
  }
}

/** A happy sway from side to side with closed eyes while hearts float up. */
const sway: Gesture = (u) => {
  const side = track(u, [[0, 0], [0.2, -0.25], [0.75, 1], [1.5, -0.9], [2.2, 0.55], [2.9, 0]])
  return {
    motion: { ...squash(still(), track(u, [[0, 0], [0.2, -0.016], [0.5, 0.01], [0.9, 0]])), rot: side * 0.018 },
    face: {
      ...rest(),
      headZ: side * 0.9,
      headX: side * 0.25,
      bodyZ: side * 0.7,
      headY: 0.15,
      brow: 0.15,
      mouth: track(u, [[0.5, 0], [0.8, 0.35], [1.4, 0]]),
      shut: u > 0.55 && u < 2.2,
      armL: 0.2 + side * 0.45,
      armR: 0.2 - side * 0.45,
      elbowL: 0.3,
      elbowR: 0.3,
      blush: 0.9,
      smile: track(u, [[0.2, 0], [0.55, 1], [2.4, 1], [2.9, 0]]),
      browForm: 1
    },
    fx: rising(u, 'heart', 4, 0.5, 0.42, 1.5)
  }
}

/** A flinch, then a lowered head with darting eyes, a short shiver and a sweat drop. */
const fret: Gesture = (u) => {
  const shiver = u > 0.35 && u < 0.95 ? Math.sin(u * 55) * (1 - (u - 0.35) / 0.6) : 0
  const m = squash(still(), track(u, [[0, 0], [0.14, 0.018], [0.34, -0.022], [3, -0.012], [3.6, 0]]))
  const drop = span(u, 0.4, 1.7)
  const hold = track(u, [[0.1, 0], [0.5, 1], [3, 1], [3.6, 0]])
  const eyes = track(u, [[0.9, 0], [1.1, -0.8], [1.6, -0.8], [1.8, 0.8], [2.4, 0.8], [2.7, 0]])
  return {
    motion: { ...m, dx: shiver * 0.004 },
    face: {
      ...rest(),
      headY: track(u, [[0, 0], [0.14, 0.35], [0.45, -0.3], [3, -0.22], [3.6, 0]]),
      headX: eyes * 0.2,
      headZ: shiver * 0.15 + hold * 0.35,
      eyeX: eyes,
      eyeY: -0.2,
      brow: -0.15,
      mouth: track(u, [[0, 0], [0.16, 0.45], [0.6, 0.15], [1.2, 0]]),
      // Hands up at the chest, trembling; the inner brow ends rise.
      armL: 0.35 * hold + shiver * 0.06,
      armR: 0.35 * hold - shiver * 0.06,
      elbowL: hold,
      elbowR: hold,
      hand: hold > 0.5 ? 1 : 0,
      tilt: -0.9 * hold,
      lean: 0.3 * hold,
      browForm: -hold,
      blush: 0
    },
    fx: drop === null ? [] : [{ shape: 'drop', x: 0.76, y: 0.12 + drop * drop * 0.09, r: 0.024, alpha: fade(drop) }]
  }
}

/** Puzzled: leans one way, then the other, while question marks pop up. */
const puzzle: Gesture = (u) => {
  const side = track(u, [[0, 0], [0.18, -0.2], [0.55, 1], [1.7, 0.9], [2.2, -0.75], [3.1, -0.65], [3.6, 0]])
  const chin = track(u, [[0.3, 0], [0.8, 1], [3.1, 1], [3.6, 0]])
  const fx: FxSpot[] = []
  for (const [i, from] of [0.5, 0.9, 2.2].entries()) {
    const k = span(u, from, 1.3)
    if (k !== null) fx.push({ shape: 'question', x: [0.77, 0.86, 0.17][i], y: [0.14, 0.07, 0.11][i] - k * 0.03, r: i === 1 ? 0.027 : 0.036, alpha: fade(k) })
  }
  return {
    motion: { ...still(), rot: side * 0.014 },
    face: { ...rest(), headZ: side * 0.85, headX: side * 0.35, eyeX: side * 0.55, eyeY: 0.25, bodyZ: side * 0.35, brow: 0.2, mouth: track(u, [[0.4, 0], [0.6, 0.25], [1, 0]]), armL: 0.4 * chin, elbowL: 0.95 * chin, hand: chin > 0.5 ? 2 : 0, tilt: -0.6 * chin },
    fx
  }
}

/** A deep breath in, a sigh that lets the head and shoulders sink, and a tear. */
const slump: Gesture = (u) => {
  const down = track(u, [[0, 0], [0.6, -0.25], [1.7, 1], [4.4, 0.9], [5.5, 0]])
  const tear = span(u, 2.4, 1.8)
  return {
    motion: { ...squash(still(), track(u, [[0, 0], [0.6, 0.012], [1.7, -0.024], [4.4, -0.02], [5.5, 0]])), rot: -down * 0.018 },
    face: { ...rest(), headY: -down * 0.55, headZ: -down * 0.55, bodyZ: -down * 0.4, eyeY: -down * 0.6, mouth: track(u, [[0.7, 0], [1.1, 0.25], [1.8, 0]]), shut: u > 1.4 && u < 2.1, armL: -0.35 * down, armR: -0.35 * down, tilt: -0.9 * Math.max(0, down), lean: 0.8 * down, browForm: -Math.max(0, down), tear: track(u, [[2, 0], [2.4, 1], [4.4, 1], [5.5, 0]]) },
    fx: tear === null ? [] : [{ shape: 'drop', x: 0.58, y: 0.2 + tear * tear * 0.12, r: 0.019, alpha: fade(tear) }]
  }
}

/** Looks away with a slow shake of the head and lets out a small sigh. */
const mope: Gesture = (u) => {
  const shake = track(u, [[0.8, 0], [1.4, -0.65], [2.2, 0.5], [3, -0.35], [3.8, 0]])
  const away = track(u, [[0, 0], [0.5, 1], [4.4, 1], [5.5, 0]])
  const puff = span(u, 3.5, 1.5)
  // Arms pulled in around herself, a little flushed.
  const hug = track(u, [[0, 0], [0.7, 1], [4.4, 1], [5.5, 0]])
  return {
    motion: { ...squash(still(), -0.018 * away), dy: 0 },
    face: { ...rest(), headX: shake - 0.15 * away, headY: -0.4 * away, headZ: -0.2 * away, eyeX: -0.5 * away, eyeY: -0.45 * away, shut: u > 1.3 && u < 3, armL: 0.15 * hug, armR: 0.15 * hug, elbowL: 0.9 * hug, elbowR: 0.9 * hug, hand: hug > 0.5 ? 2 : 0, tilt: -0.7 * hug, lean: 0.4 * hug, blush: 0.3 * hug, browForm: -hug },
    fx: puff === null ? [] : [{ shape: 'puff', x: 0.2 - puff * 0.1, y: 0.25 + puff * 0.04, r: 0.018 + puff * 0.022, alpha: fade(puff) * 0.7 }]
  }
}

/** Thought dots that appear one after another. */
const dots = (u: number, x: number, dir: 1 | -1): FxSpot[] =>
  [0, 1, 2].flatMap((i) => {
    const k = span(u, 0.7 + i * 0.35, 3 - i * 0.35)
    return k === null ? [] : [{ shape: 'dot' as const, x: x + dir * i * 0.07, y: 0.15 - i * 0.04, r: 0.008 + i * 0.004, alpha: Math.min(1, k * 8, (1 - k) * 5) }]
  })

/** Tilts the head and looks up to one side. */
const ponder: Gesture = (u) => {
  const k = track(u, [[0, 0], [0.18, -0.15], [0.7, 1], [4, 1], [4.8, 0]])
  return {
    motion: { ...still(), rot: k * 0.012 },
    face: { ...rest(), headZ: k * 0.75, headX: k * 0.35, headY: k * 0.3, eyeX: k * 0.7, eyeY: k * 0.7, bodyZ: k * 0.25 },
    fx: dots(u, 0.73, 1)
  }
}

/** Thinks looking up to the other side, then nods: got it. */
const idea: Gesture = (u) => {
  const k = track(u, [[0, 0], [0.2, 0.15], [0.7, -1], [2.8, -1], [3.2, 0]])
  const nod = track(u, [[2.9, 0], [3.15, 0.35], [3.45, -0.6], [3.8, 0.15], [4.2, 0]])
  const spark = span(u, 3.3, 1)
  // A raised finger with the idea.
  const up = track(u, [[3.1, 0], [3.4, 1], [4, 1], [4.4, 0]])
  const point = { armR: 0.6 * up, elbowR: -0.3 * up, hand: up > 0.5 ? 3 : 0 }
  return {
    motion: { ...squash(still(), track(u, [[3.1, 0], [3.4, -0.016], [3.7, 0.008], [4, 0]])), rot: k * 0.012 },
    face: { ...rest(), headZ: k * 0.65, headX: k * 0.3, headY: -k * 0.25 + nod, eyeX: k * 0.65, eyeY: -k * 0.6, brow: track(u, [[3.2, 0], [3.4, 0.4], [4.2, 0]]), ...point },
    fx: [...(u < 3.2 ? dots(u, 0.2, -1) : []), ...(spark === null ? [] : [{ shape: 'sparkle' as const, x: 0.76, y: 0.1, r: 0.034 + spark * 0.008, alpha: fade(spark) }])]
  }
}

/** Quick double bounce with a big smile and sparkles. */
const bounce: Gesture = (u) => {
  const hop = track(u, [[0.15, 0], [0.3, 1], [0.45, 0], [0.6, 0.7], [0.75, 0]])
  const burst = span(u, 0.3, 1)
  return {
    motion: { ...squash(still(), track(u, [[0, 0], [0.14, -0.025], [0.45, 0.01], [0.75, -0.015], [1, 0]])), dy: -hop * 0.035 },
    face: { ...rest(), headY: hop * 0.3, headZ: track(u, [[0.5, 0], [1.1, -0.5], [2.2, 0.3], [3, 0]]), brow: 0.25, mouth: track(u, [[0.15, 0], [0.3, 0.6], [1.4, 0.2], [1.8, 0]]), armL: hop * 0.8, armR: hop * 0.8, elbowL: hop * 0.5, elbowR: hop * 0.5, blush: track(u, [[0.1, 0], [0.5, 0.7], [2.4, 0.7], [3, 0]]), smile: track(u, [[0.1, 0], [0.4, 1], [2.4, 1], [3, 0]]), browForm: 1 },
    fx: burst === null ? [] : [0, 1, 2].map((i) => ({ shape: 'sparkle' as const, x: 0.3 + i * 0.16, y: 0.1 + (i % 2) * 0.05 - burst * 0.04, r: 0.02, alpha: fade(burst) }))
  }
}

/** Shoulders drop, a long look down and a slow shake of the head. */
const droop: Gesture = (u) => {
  const k = track(u, [[0, 0], [0.5, 1], [3.4, 1], [4.2, 0]])
  const shake = track(u, [[1, 0], [1.5, 0.5], [2.1, -0.5], [2.7, 0.3], [3.2, 0]])
  return {
    motion: { ...squash(still(), -0.02 * k), rot: 0 },
    face: { ...rest(), headY: -0.6 * k, headX: shake * 0.3, headZ: 0.4 * k, bodyZ: 0.3 * k, eyeY: -0.6 * k, brow: -0.2 * k, mouth: 0, armL: -0.45 * k, armR: -0.45 * k, tilt: -1 * k, lean: k, browForm: -k, tear: track(u, [[1, 0], [1.4, 1], [3.4, 1], [4.2, 0]]) },
    fx: rising(u, 'drop', 1, 1.2, 1, 1.8)
  }
}

/** Wide eyes, a gulp, then a quick look to each side. */
const jitter: Gesture = (u) => {
  const look = track(u, [[0.6, 0], [0.8, 1], [1.3, 1], [1.5, -1], [2, -1], [2.3, 0]])
  const flinch = track(u, [[0, 0], [0.1, 1], [0.5, 0.6], [1.4, 0.4], [2.3, 0]])
  return {
    motion: squash(still(), track(u, [[0, 0], [0.1, 0.02], [0.4, -0.012], [1, 0]])),
    face: { ...rest(), headY: 0.1, eyeX: look * 0.8, headX: look * 0.15, brow: 0.3, mouth: track(u, [[0, 0], [0.12, 0.35], [0.5, 0]]), armL: 0.5 * flinch, armR: 0.5 * flinch, elbowL: 0.7 * flinch, elbowR: 0.7 * flinch, tilt: -0.9 * flinch },
    fx: rising(u, 'drop', 1, 0.5, 1, 1.5)
  }
}

/** Chin on the spot: looks up, taps a finger on the temple (a small nod), thinks again. */
const hmm: Gesture = (u) => {
  const k = track(u, [[0, 0], [0.4, 1], [3.6, 1], [4.4, 0]])
  const nod = track(u, [[1.2, 0], [1.4, -0.3], [1.7, 0.1], [2, -0.25], [2.4, 0]])
  return {
    motion: { ...still(), rot: -k * 0.01 },
    face: { ...rest(), headZ: -k * 0.5, headX: -k * 0.2, headY: k * 0.15 + nod, eyeX: -k * 0.5, eyeY: k * 0.55, brow: k * 0.2 },
    fx: dots(u, 0.2, -1)
  }
}

const GESTURES: Record<Mood, readonly [Gesture, Gesture, Gesture]> = {
  happy: [cheer, sway, bounce],
  worried: [fret, puzzle, jitter],
  sad: [slump, mope, droop],
  think: [ponder, idea, hmm]
}

/** The mood's frame `elapsed` seconds after it started. */
export function moodFrame(mood: Mood, variant: number, elapsed: number, calm = false): MoodFrame {
  const f = GESTURES[mood][variant % MOOD_VARIANTS](Math.max(0, elapsed) % MOOD_PERIOD[mood])
  if (!calm) return f
  // No arm or body motion in calm mode; the brows and blush stay.
  const { shut, armL, armR, elbowL, elbowR, handL, handR, hand, lean, ...n } = f.face
  const face = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v * CALM_FACE])) as Omit<MoodFace, 'shut'>
  return { motion: still(), face: { ...face, shut: false }, fx: [] }
}

/** Floating "Z"s above a sleeping head, one after another. Time `t` in seconds. */
export function zzzFx(t: number, lying = false): FxSpot[] {
  // A lying head is low and to the left (see `lieMotion`).
  const [x, y] = lying ? [0.18, 0.58] : [0.62, 0.2]
  return [0, 1, 2].map((i) => {
    const k = (t / 3 + i / 3) % 1
    return { shape: 'zzz' as const, x: x + k * 0.14 + Math.sin(k * 6 + i) * 0.02, y: y - k * 0.15, r: 0.014 + k * 0.016, alpha: Math.sin(k * Math.PI) }
  })
}
