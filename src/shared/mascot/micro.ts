/**
 * Idle life for a Live2D model: slow smooth noise instead of fixed sine waves, and a scheduler of weighted
 * micro-gestures (glance, head tilt, weight shift, brow raise, smile, sigh, stretch) plus short reactions (poke
 * variants, wake, landing, drag release). Each gesture is anticipation, action, settle built with `track()`. Pure and tested.
 */
import { expressionFace } from './expression'
import { track, type MoodFace } from './mood'
import type { BodyMotion } from './sprites'

/** Smooth, never exactly repeating value in -1..1: three sines of unrelated speeds. `seed` gives another curve. */
export function noise(t: number, seed = 0): number {
  const s = seed * 12.9898
  return (Math.sin(t * 0.83 + s) * 0.5 + Math.sin(t * 1.37 + s * 1.7 + 1.3) * 0.3 + Math.sin(t * 2.11 + s * 2.3 + 4.1) * 0.2)
}

/** A breath's waveform: the inhale is quicker than the exhale, -1..1. */
export const skewedBreath = (phase: number): number => Math.sin(phase + 0.6 * Math.sin(phase))

export interface MicroFrame {
  /** Added to the model's face; look units like `MoodFace`. */
  face: Partial<Omit<MoodFace, 'shut'>>
  /** Whole-body motion about the feet, fractions of the figure height; small. */
  motion: Partial<BodyMotion>
  /** Smile 0..1. */
  smile: number
  /** A blink starts on this frame. */
  blink: boolean
}

export const NO_MICRO: MicroFrame = { face: {}, motion: {}, smile: 0, blink: false }

interface Gesture {
  id: string
  /** Chance weight among the gestures that are off cooldown. */
  weight: number
  /** Seconds before the same gesture may play again. */
  cooldown: number
  /** Seconds it lasts. */
  dur: number
  /** Blink at this time (s), as a head turn begins. */
  blinkAt?: number
  frame: (u: number, side: number) => Omit<MicroFrame, 'blink'>
}

const squash = (v: number): Partial<BodyMotion> => ({ sy: 1 + v, sx: 1 - v * 0.6 })

const IDLE: readonly Gesture[] = [
  {
    id: 'glance',
    weight: 4,
    cooldown: 10,
    dur: 2.4,
    blinkAt: 0.25,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.15, -0.12], [0.5, 1], [1.5, 1], [2.1, -0.08], [2.4, 0]])
      return { face: { eyeX: side * k * 0.9, eyeY: k * 0.1, headX: side * k * 0.35, bodyZ: side * k * 0.3 }, motion: { rot: side * k * 0.004 }, smile: 0 }
    }
  },
  {
    id: 'tilt',
    weight: 3,
    cooldown: 14,
    dur: 3.2,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.25, -0.1], [0.8, 1], [2.2, 0.9], [3.2, 0]])
      return { face: { headZ: side * k * 0.7, headX: side * k * 0.15, headY: k * 0.1, bodyZ: side * k * 0.2 }, motion: { rot: side * k * 0.006 }, smile: 0 }
    }
  },
  {
    id: 'shift',
    weight: 3,
    cooldown: 16,
    dur: 3.6,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.3, -0.12], [1, 1], [2.6, 1], [3.6, 0]])
      return { face: { bodyZ: side * k * 0.8, headZ: -side * k * 0.25 }, motion: { dx: side * k * 0.006, rot: side * k * 0.008, ...squash(-k * 0.006) }, smile: 0 }
    }
  },
  {
    id: 'brow',
    weight: 2.5,
    cooldown: 18,
    dur: 1.8,
    frame: (u) => {
      const k = track(u, [[0, 0], [0.1, -0.2], [0.3, 1], [1, 0.9], [1.8, 0]])
      return { face: { brow: k * 0.7, headY: k * 0.12, eyeY: k * 0.15 }, motion: {}, smile: 0 }
    }
  },
  {
    id: 'smile',
    weight: 2.5,
    cooldown: 20,
    dur: 3.4,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.5, 1], [2.2, 1], [3.4, 0]])
      return { face: { headZ: side * k * 0.2, brow: k * 0.15 }, motion: {}, smile: k }
    }
  },
  {
    id: 'sigh',
    weight: 2,
    cooldown: 30,
    dur: 3.4,
    frame: (u) => {
      const up = track(u, [[0, 0], [0.9, 1], [1.2, 1], [2.6, -0.6], [3.4, 0]])
      return { face: { headY: up * 0.18, mouth: track(u, [[1.1, 0], [1.5, 0.22], [2.5, 0]]) }, motion: squash(up * 0.01), smile: 0 }
    }
  },
  {
    id: 'drowsy',
    weight: 0.7,
    cooldown: 90,
    dur: 4,
    frame: (u) => {
      const k = track(u, [[0, 0], [1.2, 1], [2.8, 1], [3.3, -0.1], [4, 0]])
      const face = Object.fromEntries(Object.entries(expressionFace('sleepy')).map(([key, v]) => [key, (v as number) * k]))
      return { face, motion: {}, smile: 0 }
    }
  },
  {
    id: 'stretch',
    weight: 1,
    cooldown: 60,
    dur: 3.4,
    blinkAt: 2.2,
    frame: (u) => {
      const up = track(u, [[0, 0], [0.6, -0.4], [1.4, 1], [2.2, 1], [3.2, -0.15], [3.4, 0]])
      return { face: { headY: up * 0.35, brow: up * 0.2, mouth: track(u, [[1.2, 0], [1.6, 0.3], [2.1, 0]]) }, motion: { dy: -up * 0.006, ...squash(up * 0.014) }, smile: 0 }
    }
  }
]

/** Reactions that the caller asks for by name; they cut in and ignore cooldowns. */
const REACTIONS: Record<string, Gesture> = {
  pokeStartle: {
    id: 'pokeStartle',
    weight: 0,
    cooldown: 0,
    dur: 1.2,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.08, 1], [0.4, -0.15], [1.2, 0]])
      return { face: { headY: k * 0.3, headZ: -side * k * 0.3, brow: k * 0.6, mouth: k * 0.3 }, motion: { dy: -k * 0.01, ...squash(k * 0.02) }, smile: 0 }
    }
  },
  pokeGiggle: {
    id: 'pokeGiggle',
    weight: 0,
    cooldown: 0,
    dur: 1.6,
    frame: (u, side) => {
      const bob = Math.sin(u * 28) * track(u, [[0, 0], [0.1, 1], [1.2, 0.3], [1.6, 0]])
      return { face: { headZ: side * 0.4 * track(u, [[0, 0], [0.2, 1], [1.6, 0]]), headY: bob * 0.12, mouth: 0.2 + bob * 0.1 }, motion: { dy: bob * 0.002 }, smile: 1 }
    }
  },
  pokeCurious: {
    id: 'pokeCurious',
    weight: 0,
    cooldown: 0,
    dur: 1.8,
    frame: (u, side) => {
      const k = track(u, [[0, 0], [0.2, 1], [1.2, 0.9], [1.8, 0]])
      return { face: { headZ: side * k * 0.6, eyeX: side * k * 0.5, eyeY: k * 0.3, brow: k * 0.5 }, motion: { rot: side * k * 0.005 }, smile: k * 0.4 }
    }
  },
  wake: {
    id: 'wake',
    weight: 0,
    cooldown: 0,
    dur: 3,
    blinkAt: 0.2,
    frame: (u) => {
      const up = track(u, [[0, 0], [0.5, 0.6], [1.3, 1], [2, 0.3], [3, 0]])
      return { face: { headY: up * 0.3, brow: up * 0.3, mouth: track(u, [[0.5, 0], [0.9, 0.3], [1.6, 0]]) }, motion: { dy: -up * 0.004, ...squash(up * 0.012) }, smile: 0 }
    }
  },
  land: {
    id: 'land',
    weight: 0,
    cooldown: 0,
    dur: 0.9,
    frame: (u) => {
      const k = track(u, [[0, 0], [0.1, 1], [0.35, -0.25], [0.9, 0]])
      return { face: { headY: -k * 0.35, brow: -k * 0.1 }, motion: squash(-k * 0.03), smile: 0 }
    }
  },
  release: {
    id: 'release',
    weight: 0,
    cooldown: 0,
    dur: 1.1,
    blinkAt: 0.1,
    frame: (u, side) => {
      const shake = Math.sin(u * 22) * track(u, [[0, 0], [0.1, 1], [1.1, 0]])
      return { face: { headX: shake * 0.3, headZ: side * shake * 0.25, brow: 0.2 * track(u, [[0, 0], [0.2, 1], [1.1, 0]]) }, motion: { rot: shake * 0.005 }, smile: 0 }
    }
  }
}
export type MicroReaction = 'pokeStartle' | 'pokeGiggle' | 'pokeCurious' | 'wake' | 'land' | 'release'
export const POKE_REACTIONS: readonly MicroReaction[] = ['pokeStartle', 'pokeGiggle', 'pokeCurious']

/** Seconds of quiet between one gesture and the next. */
const GAP_MIN = 4
const GAP_SPAN = 7

/** Plays one micro-gesture at a time while the figure is idle; never the same one twice in a row. */
export class MicroScheduler {
  private cur: Gesture | null = null
  private u = 0
  private side = 1
  private blinked = false
  private wait: number
  private last = ''
  private readonly ready = new Map<string, number>()
  private t = 0

  constructor(private readonly rand: () => number) {
    this.wait = GAP_MIN + this.rand() * GAP_SPAN
  }

  /** Id of the gesture playing, or null. */
  get playing(): string | null {
    return this.cur?.id ?? null
  }

  /** Cuts in with a reaction, replacing whatever plays. */
  react(name: MicroReaction): void {
    this.start(REACTIONS[name])
  }

  private start(g: Gesture): void {
    this.cur = g
    this.u = 0
    this.blinked = false
    this.side = this.rand() < 0.5 ? -1 : 1
    this.last = g.id
    this.ready.set(g.id, this.t + g.dur + g.cooldown)
  }

  private pick(): Gesture | null {
    const open = IDLE.filter((g) => g.id !== this.last && (this.ready.get(g.id) ?? 0) <= this.t)
    const total = open.reduce((a, g) => a + g.weight, 0)
    if (total <= 0) return null
    let r = this.rand() * total
    for (const g of open) if ((r -= g.weight) < 0) return g
    return open[open.length - 1]
  }

  /** One step. `idle` false (talking, moving, asleep, a mood playing) lets a running gesture finish but starts none. */
  step(dt: number, idle: boolean): MicroFrame {
    this.t += dt
    if (!this.cur) {
      if (!idle) return NO_MICRO
      this.wait -= dt
      if (this.wait > 0) return NO_MICRO
      const g = this.pick()
      if (!g) return NO_MICRO
      this.start(g)
    }
    const g = this.cur as Gesture
    this.u += dt
    if (this.u >= g.dur) {
      this.cur = null
      this.wait = GAP_MIN + this.rand() * GAP_SPAN
      return NO_MICRO
    }
    const blink = !this.blinked && g.blinkAt !== undefined && this.u >= g.blinkAt
    if (blink) this.blinked = true
    return { ...g.frame(this.u, this.side), blink }
  }

  /** Drops the running gesture (the figure fell asleep or started to walk). */
  cancel(): void {
    this.cur = null
  }
}
