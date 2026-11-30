/**
 * Phase 65: each character's signature effect. Shard has small crystals orbiting her shoulders, Volt short electric
 * arcs along her ribbons and coat seams, Nyx a glow pulsing around her halo. How strong it is follows mood, activity
 * and events. Pure and tested; `signaturePaint.ts` draws it.
 */
import type { MascotInputs } from './mascot'

export type SignatureMood = 'idle' | 'thinking' | 'happy' | 'worried' | 'sad' | 'sleep'

type MoodInputs = Pick<MascotInputs, 'state' | 'emotion' | 'pose' | 'poke'>

export function signatureMood(s: Pick<MascotInputs, 'state' | 'emotion' | 'pose'>): SignatureMood {
  if (s.state === 'sleeping' || s.pose === 'sleep' || s.pose === 'laydown_sleep') return 'sleep'
  if (s.state === 'happy' || s.emotion === 'happy') return 'happy'
  if (s.state === 'worried' || s.emotion === 'worried') return 'worried'
  if (s.state === 'sad' || s.emotion === 'sad') return 'sad'
  if (s.state === 'thinking' || s.pose === 'think') return 'thinking'
  return 'idle'
}

/** Strength per mood, 0..1. Idle stays subtle. */
export const MOOD_LEVEL: Record<SignatureMood, number> = { idle: 0.3, thinking: 0.75, happy: 0.7, worried: 0.6, sad: 0.22, sleep: 0.12 }
/** Seconds an event boost takes to wear off. */
export const BOOST_S = 2.5

export interface SignatureFrame {
  mood: SignatureMood
  /** Strength 0..1. */
  level: number
  /** Brightness factor 0..1; below 1 only while worried (a flicker). */
  flicker: number
  /** Running phases, so a change of speed does not jump: orbit turns, glow pulses and arc slots. */
  orbit: number
  pulse: number
  arc: number
}

/** Calm mode: one fixed picture per mood. */
export const stillFrame = (mood: SignatureMood): SignatureFrame => ({ mood, level: MOOD_LEVEL[mood], flicker: 1, orbit: 0.08, pulse: 0.25, arc: 0.04 })

/** Keeps one canvas's effect state: the eased strength, the event boost and the phases. */
export class Signature {
  private level = MOOD_LEVEL.idle
  private boost = 0
  private t = 0
  private orbit = 0
  private pulse = 0
  private arc = 0
  private poke: number | null = null
  private mood: SignatureMood | null = null

  step(s: MoodInputs, dt: number): SignatureFrame {
    const mood = signatureMood(s)
    // Events: a poke or praise (both count as a poke), and turning happy, which a finished task does.
    if ((this.poke !== null && s.poke !== this.poke) || (this.mood !== null && mood === 'happy' && this.mood !== 'happy')) this.boost = 1
    this.poke = s.poke
    this.mood = mood
    this.boost = Math.max(0, this.boost - dt / BOOST_S)
    this.level += (MOOD_LEVEL[mood] - this.level) * (1 - Math.exp(-dt * 4))
    const level = this.level + (1 - this.level) * this.boost
    this.t += dt
    this.orbit = (this.orbit + dt * (0.04 + level * 0.22)) % 1
    this.pulse = (this.pulse + dt * (0.15 + level * 0.65)) % 1
    // Arc slots per second: one about every 3 s when idle, several a second at full strength.
    this.arc = (this.arc + dt * (0.15 + level * level * 4)) % 10000
    const flicker = mood === 'worried' && Math.sin(this.t * 23) * Math.sin(this.t * 7.3) > 0.25 ? 0.35 : 1
    return { mood, level, flicker, orbit: this.orbit, pulse: this.pulse, arc: this.arc }
  }
}

export interface Bounds {
  left: number
  right: number
  top: number
  bottom: number
  /** Middle of the highest eighth: the head, also when the figure is wider or leans lower down. */
  headX: number
}

/** Bounds of one frame in a strip's hit bits (`w` x `h` cells per frame), in cells; null when it is empty. */
export function frameBounds(bits: Uint8Array, w: number, h: number, frame: number): Bounds | null {
  const at = frame * w * h
  let left = w
  let right = 0
  let top = h
  let bottom = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (bits[at + y * w + x]) {
        left = Math.min(left, x)
        right = Math.max(right, x + 1)
        top = Math.min(top, y)
        bottom = y + 1
      }
  if (!right) return null
  let headL = w
  let headR = 0
  for (let y = top; y <= top + (bottom - top) / 8 && y < bottom; y++)
    for (let x = left; x < right; x++)
      if (bits[at + y * w + x]) {
        headL = Math.min(headL, x)
        headR = Math.max(headR, x + 1)
      }
  return { left, right, top, bottom, headX: (headL + headR) / 2 }
}

export interface Crystal {
  /** Offset from the middle of the shoulders, fractions of the figure height. */
  dx: number
  dy: number
  /** Half height, fraction of the figure height. */
  r: number
  tilt: number
  alpha: number
  /** On the far side of the orbit: drawn behind the figure. */
  behind: boolean
  /** Which of the two crystal colours. */
  alt: boolean
}

export const CRYSTALS = 4

/** `spread` is the orbit's half width as a fraction of the figure height. */
export function crystals(f: SignatureFrame, spread: number): Crystal[] {
  return Array.from({ length: CRYSTALS }, (_, i) => {
    const a = (f.orbit + i / CRYSTALS) * 2 * Math.PI
    const bob = Math.sin((f.pulse + i * 0.37) * 2 * Math.PI)
    return {
      dx: Math.cos(a) * spread,
      // Sleeping, they settle lower.
      dy: Math.sin(a) * 0.05 + bob * 0.012 + (i % 2) * 0.05 - 0.025 + (f.mood === 'sleep' ? 0.06 : 0),
      r: (0.026 + (i % 3) * 0.004) * (0.85 + f.level * 0.35),
      tilt: bob * 0.25 + (i % 2 ? 0.2 : -0.2),
      alpha: (0.35 + f.level * 0.6) * f.flicker,
      behind: Math.sin(a) < 0,
      alt: i % 2 === 1
    }
  })
}

/** A point beside the figure: x from the axis and y from the top of the figure, both fractions of the figure height. */
export type ArcSpot = readonly [number, number]

export interface Arc {
  /** Jagged line, same units as `ArcSpot`. */
  points: ArcSpot[]
  alpha: number
}

/** Share of a slot in which its arc shows. */
const ARC_SHOWN = 0.45
const ARC_STEPS = 5

/** 0..1, the same for the same inputs. */
const noise = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** The arcs shown now: each slot jumps between two neighbouring spots of one chain. A second one joins when strong. */
export function arcs(f: SignatureFrame, chains: readonly (readonly ArcSpot[])[]): Arc[] {
  const out: Arc[] = []
  const links = chains.flatMap((c) => c.slice(1).map((to, i) => [c[i], to] as const))
  if (!links.length) return out
  for (let n = 0; n < (f.level > 0.65 ? 2 : 1); n++) {
    const phase = f.arc + n * 0.5
    const slot = Math.floor(phase)
    const k = (phase - slot) / ARC_SHOWN
    if (k >= 1) continue
    const [a, b] = links[Math.floor(noise(slot, n) * links.length)]
    // The jag is redrawn a few times while the arc lives, which makes it crackle.
    const jag = slot * 8 + Math.floor(k * 3)
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const points: ArcSpot[] = Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
      const u = i / ARC_STEPS
      const off = i === 0 || i === ARC_STEPS ? 0 : (noise(jag + n * 0.3, i) - 0.5) * 0.05
      return [a[0] + (b[0] - a[0]) * u - ((b[1] - a[1]) / len) * off, a[1] + (b[1] - a[1]) * u + ((b[0] - a[0]) / len) * off]
    })
    out.push({ points, alpha: (0.45 + f.level * 0.5) * (1 - k * 0.5) * f.flicker })
  }
  return out
}

/** Halo glow brightness 0..1: brighter when thinking, flickering when worried, dim in sleep, slowly pulsing. */
export function haloGlow(f: SignatureFrame): number {
  return Math.max(0, Math.min(1, (0.12 + f.level * 0.8) * (1 + Math.sin(f.pulse * 2 * Math.PI) * 0.22) * f.flicker))
}
