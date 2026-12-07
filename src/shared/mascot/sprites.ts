/**
 * Phase 33 / 37e: the sprite clip table of the mascot (frames, fps, loop per clip). Pure and tested; shared by the pack
 * and bake scripts and the renderer's sprite player. The strips themselves come from the Illustrated art
 * (`scripts/pack-ai-art.ts`, `scripts/bake-styles.ts`); nothing is drawn in code.
 *
 * Technique only (per-clip strips of equal cells, per-clip fps/loop/anchor) is inspired by capri-desktop; no code
 * or art is taken from it (docs/DECISIONS.md).
 */
import type { MascotEmotion, MascotState } from './mascot'
import type { Pose } from './pose'
import { GROUND, MASCOT_ASPECT, PERCH_HIP } from './rig'

export type ArtStyle = 'smooth' | 'pixel' | 'illustrated'
export const ART_STYLES: readonly ArtStyle[] = ['smooth', 'pixel', 'illustrated']
export const DEFAULT_ART_STYLE: ArtStyle = 'smooth'
export const isArtStyle = (v: unknown): v is ArtStyle => v === 'smooth' || v === 'pixel' || v === 'illustrated'

/** Phase 35: Illustrated (AI art, `scripts/pack-ai-art.ts`) is offered once these clips are packed; others fall back to Smooth. */
export const ILLUSTRATED_REQUIRED: readonly ClipName[] = ['idle', 'perch', 'sleep']
export const illustratedReady = (packed: Iterable<string>): boolean => {
  const have = new Set(packed)
  return ILLUSTRATED_REQUIRED.every((c) => have.has(c))
}

/** Smooth / Illustrated body cell in px (Pixel's cell is per character, in `resources/mascot/baked.json`). */
export const CELL = {
  smooth: { w: 248, h: 384 }
} as const

export type ClipName =
  | 'idle'
  | 'walk'
  | 'happy'
  | 'worried'
  | 'sad'
  | 'think'
  | 'wave'
  | 'surprised'
  | 'stretch'
  | 'glitch'
  | 'sleep'
  | 'wake'
  | 'arrive'
  | 'leave'
  | 'perch'
  | 'perch_music'
  | 'dangle'
  | 'tossed'
  | 'land'
  | 'laydown'
  | 'laydown_sleep'
  | 'dance'

/** One body clip: strip length, speed, looping. Every clip is a body clip (no eye / mouth overlays any more). */
export interface ClipSpec {
  name: ClipName
  frames: number
  fps: number
  loop: boolean
  /** Rarely used clips load on demand and are released after `LAZY_RELEASE_S` unused. */
  lazy?: boolean
}

const body = (name: ClipName, frames: number, fps: number, loop: boolean, lazy = false): ClipSpec => ({ name, frames, fps, loop, ...(lazy ? { lazy } : {}) })

export const CLIP_SPECS: readonly ClipSpec[] = [
  body('idle', 8, 6, true),
  body('walk', 8, 9, true),
  body('happy', 6, 8, true),
  body('worried', 6, 6, true),
  body('sad', 6, 5, true, true),
  body('think', 6, 6, true),
  body('wave', 8, 10, true, true),
  body('surprised', 6, 10, true, true),
  body('stretch', 8, 6, true, true),
  body('glitch', 4, 14, false, true),
  body('sleep', 6, 3, true, true),
  body('wake', 6, 8, false, true),
  body('arrive', 6, 12, false, true),
  body('leave', 6, 12, false, true),
  body('perch', 8, 6, true, true),
  body('perch_music', 8, 8, true, true),
  body('dangle', 8, 12, true, true),
  body('tossed', 8, 14, true, true),
  body('land', 5, 14, false, true),
  body('laydown', 8, 8, false, true),
  body('laydown_sleep', 6, 3, true, true),
  body('dance', 8, 10, true, true)
]

export const specOf = (name: ClipName): ClipSpec => CLIP_SPECS.find((c) => c.name === name) as ClipSpec

/** A clip plus where the figure stands in its cell. */
export interface ClipDef extends ClipSpec {
  /** Feet point in Smooth cell px (the figure's axis on the ground line). */
  anchor: { x: number; y: number }
}

export interface PaletteEntry {
  rgb: [number, number, number]
  role: 'fixed' | 'primary' | 'primaryShade' | 'primaryLit' | 'secondary' | 'secondaryShade' | 'glow'
}

export const LAZY_RELEASE_S = 90

/** Frame shown `elapsed` seconds after the clip started (loops, or holds the last frame once finished). */
export function frameAt(clip: Pick<ClipSpec, 'frames' | 'fps' | 'loop'>, elapsed: number): number {
  if (clip.frames <= 1 || clip.fps <= 0 || elapsed <= 0) return 0
  const i = Math.floor(elapsed * clip.fps)
  return clip.loop ? i % clip.frames : Math.min(i, clip.frames - 1)
}

/** A once-clip is over after `frames / fps` seconds; a loop never ends. */
export function clipEnded(clip: Pick<ClipSpec, 'frames' | 'fps' | 'loop'>, elapsed: number): boolean {
  return !clip.loop && elapsed >= clip.frames / Math.max(1, clip.fps)
}

const PET_CLIPS = ['perch', 'perch_music', 'dangle', 'tossed', 'land', 'laydown', 'laydown_sleep', 'dance', 'arrive', 'leave'] as const
type PetClip = (typeof PET_CLIPS)[number]
const isPetClip = (p: Pose): p is PetClip => (PET_CLIPS as readonly string[]).includes(p)

/** The body clip for the current inputs, and a playback-rate factor (running is a faster walk). */
export function clipFor(state: MascotState, emotion: MascotEmotion, pose: Pose): { clip: ClipName; rate: number } {
  if (isPetClip(pose)) return { clip: pose, rate: 1 } // phase 34 pet poses beat the mood: she can dance while "sleeping" HUD state
  // Phase 63: watching has no clip of its own.
  if (pose === 'watch') return { clip: 'idle', rate: 1 }
  if (pose === 'perch_watch') return { clip: 'perch', rate: 1 }
  if (pose === 'sleep' || state === 'sleeping') return { clip: 'sleep', rate: 1 }
  switch (pose) {
    case 'walk':
      return { clip: 'walk', rate: 1 }
    case 'run':
      return { clip: 'walk', rate: 1.7 }
    case 'wave':
      return { clip: 'wave', rate: 1 }
    case 'think':
    case 'point': // no pointing clip: thinking still reads as a reaction
      return { clip: 'think', rate: 1 }
    case 'surprised':
      return { clip: 'surprised', rate: 1 }
    case 'stretch':
      return { clip: 'stretch', rate: 1 }
    default:
  }
  // stand, and sit
  if (state === 'thinking') return { clip: 'think', rate: 1 }
  if (state === 'worried' || emotion === 'worried') return { clip: 'worried', rate: 1 }
  if (state === 'sad' || emotion === 'sad') return { clip: 'sad', rate: 1 }
  if (state === 'happy' || emotion === 'happy') return { clip: 'happy', rate: 1 }
  return { clip: 'idle', rate: 1 }
}

/**
 * Illustrated style, clips that are not packed yet: the illustrated idle frames are reused (so she never turns back
 * into the Smooth drawing) and this whole-body motion is applied about the feet. Fractions of the figure height / radians.
 * The mood clips have their own motion in `mood.ts` (phase 64).
 */
export interface BodyMotion {
  dy: number
  dx: number
  rot: number
  sx: number
  sy: number
}
export function clipMotion(clip: ClipName, t: number): BodyMotion {
  const w = (hz: number): number => Math.sin(t * hz * Math.PI * 2)
  const m: BodyMotion = { dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 }
  switch (clip) {
    case 'walk':
      return { ...m, dy: -Math.abs(w(1.6)) * 0.018, rot: w(0.8) * 0.045, dx: w(0.8) * 0.01, sy: 1 + w(3.2) * 0.012 }
    case 'wave':
      return { ...m, dy: -Math.abs(w(1.2)) * 0.02, rot: w(2.4) * 0.07 }
    case 'dance':
      return { ...m, dy: -Math.abs(w(1.8)) * 0.04, rot: w(0.9) * 0.1, dx: w(0.9) * 0.03, sy: 1 + w(3.6) * 0.025 }
    case 'perch_music':
      return { ...m, dy: -Math.abs(w(1.6)) * 0.015, rot: w(0.8) * 0.06 }
    case 'surprised':
      return { ...m, dy: -0.03 - Math.abs(w(3)) * 0.01, sy: 1.04, sx: 0.97 }
    case 'stretch':
      return { ...m, sy: 1 + (0.5 + 0.5 * w(0.35)) * 0.05, sx: 1 - (0.5 + 0.5 * w(0.35)) * 0.02 }
    case 'dangle':
      return { ...m, rot: w(0.9) * 0.09, dy: 0.01 }
    case 'tossed':
      return { ...m, rot: t * 9 }
    case 'land':
      return { ...m, sy: 0.9, sx: 1.08 }
    case 'glitch':
    case 'arrive':
    case 'leave':
    case 'wake':
      return { ...m, dx: w(11) * 0.008 }
    default:
      return m
  }
}

/**
 * Scale (CSS px per Smooth-style px for Smooth; whole device px per pixel-art px, as CSS px, for Pixel) at which a
 * body cell is drawn so the figure is `height` CSS px tall. Pixel art snaps to an integer number of device pixels per
 * sprite pixel (never below 1) so edges stay crisp.
 */
export function drawScale(style: ArtStyle, height: number, dpr: number, cell: number = CELL.smooth.h): number {
  if (style !== 'pixel') return height / cell
  const k = Math.max(1, Math.floor((height * dpr) / cell + 0.15))
  return k / dpr
}

/**
 * Which body clip is playing and since when. `set` picks a new target; leaving `sleep` plays `wake` once first.
 * Pure (time is passed in), so the player and the tests share it.
 */
export class ClipPlayback {
  clip: ClipName = 'idle'
  rate = 1
  private start = 0
  private after: ClipName | null = null
  /** How often each clip has started here, so a mood can alternate its variants. */
  private readonly starts = new Map<ClipName, number>()

  /** 0 the first time the current clip plays, then counting up with every repeat. */
  get variant(): number {
    return Math.max(0, (this.starts.get(this.clip) ?? 1) - 1)
  }

  /** Seconds since the current clip started. */
  elapsed(now: number): number {
    return Math.max(0, now - this.start)
  }

  private begin(clip: ClipName, now: number): void {
    this.clip = clip
    this.start = now
    this.starts.set(clip, (this.starts.get(clip) ?? 0) + 1)
  }

  /** Update the target clip for the current inputs at time `now` (seconds). */
  set(target: ClipName, rate: number, now: number): void {
    if (this.after) {
      this.after = target // still waking: only the follow-up changes
      return
    }
    if (target === this.clip) {
      this.rate = rate
      return
    }
    if ((this.clip === 'sleep' || this.clip === 'laydown_sleep') && target !== this.clip) {
      this.after = target
      this.rate = 1
      this.begin('wake', now)
    } else {
      this.rate = rate
      this.begin(target, now)
    }
  }

  /** Current clip and frame at `now`; moves on from a finished `wake`. */
  at(now: number): { clip: ClipName; frame: number } {
    if (this.after && clipEnded(this.scaled(), now - this.start)) {
      this.begin(this.after, now)
      this.after = null
    }
    return { clip: this.clip, frame: frameAt(this.scaled(), now - this.start) }
  }

  private scaled(): Pick<ClipSpec, 'frames' | 'fps' | 'loop'> {
    const s = specOf(this.clip)
    return { frames: s.frames, fps: s.fps * this.rate, loop: s.loop }
  }
}

/** Head unit as a fraction of the cell width (from Shard's old rig drawing; kept as the perch seat reference). */
export const SHARD_UNIT_FRAC = 0.23
/** Phase 34: where the seat (hip) of the perch clips is, as a fraction of the cell height from its top. */
export const PERCH_SEAT_FRAC = GROUND - (PERCH_HIP * SHARD_UNIT_FRAC) / MASCOT_ASPECT

/** Torso axis as a fraction of the cell width, the same for all characters' strips. */
export const SHARD_AXIS_FRAC = 0.46

/** The clip with its anchor: the feet at the torso axis on the ground line of the Smooth cell. */
export const clipDef = (name: ClipName): ClipDef => ({
  ...specOf(name),
  anchor: { x: Math.round(CELL.smooth.w * SHARD_AXIS_FRAC * 1000) / 1000, y: Math.round(CELL.smooth.h * GROUND * 1000) / 1000 }
})

/**
 * Where the figure's key points are inside the square pet window (offsets from its top-left, DIPs): the feet on the
 * ground line and the perch seat (hip). The canvas stands at the window's bottom centre and mirrors with `facing`.
 */
export function petGeo(windowSize: number, figureH: number, facing: 1 | -1): { feet: { x: number; y: number }; seat: { x: number; y: number } } {
  const cw = figureH / MASCOT_ASPECT
  const x = (windowSize - cw) / 2 + (facing === 1 ? SHARD_AXIS_FRAC : 1 - SHARD_AXIS_FRAC) * cw
  const top = windowSize - figureH
  return { feet: { x, y: top + GROUND * figureH }, seat: { x, y: top + PERCH_SEAT_FRAC * figureH } }
}
