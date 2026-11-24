/**
 * Phase 33: the sprite clip manifest of the mascot. Pure and tested; shared by the bake script (which writes
 * `resources/mascot/manifest.json`) and the renderer's sprite player.
 *
 * Technique only (per-clip strips of equal cells, overlay clips for blink and mouth, per-clip fps/loop/anchor)
 * is inspired by capri-desktop; no code or art is taken from it (docs/DECISIONS.md).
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

/** Body cell sizes in px. Pixel art is the Smooth drawing at a quarter size, so the cell is exactly CELL.smooth / 4. */
export const CELL = {
  smooth: { w: 248, h: 384 },
  pixel: { w: 62, h: 96 },
  illustrated: { w: 248, h: 384 }
} as const

/** px of the Smooth drawing per px of each style (anchors and faces are stored in Smooth px). */
export const STYLE_DIV: Record<ArtStyle, number> = { smooth: 1, pixel: 4, illustrated: 1 }

/** Face-local offsets (Smooth px, origin = face centre, y down) where the overlay cells are centred. */
export const OVERLAY_AT = { eyes: { x: 0, y: 2 }, mouth: { x: 0, y: 24 } } as const
/** Overlay cell sizes in Smooth px. */
export const OVERLAY_CELL = { eyes: { w: 100, h: 44 }, mouth: { w: 44, h: 32 } } as const

export type ClipName =
  | 'idle'
  | 'blink'
  | 'blink_glitch'
  | 'mouth'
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

/** Face drawn in a body clip. */
export type Expression = 'open' | 'happy' | 'worried' | 'sad' | 'sleep' | 'think' | 'surprised'

export type ClipEffect = 'glitch' | 'wake' | 'arrive' | 'leave'

/** Whole-body transform the bake applies to the posed figure (phase 34): tumble, lie down, landing squash. */
export type ClipXform = 'spin' | 'lay' | 'squash'

/** What the bake draws for a clip (static); the manifest adds anchors and faces. */
export interface ClipSpec {
  name: ClipName
  kind: 'body' | 'eyes' | 'mouth'
  frames: number
  fps: number
  loop: boolean
  /** Rarely used clips load on demand and are released after `LAZY_RELEASE_S` unused. */
  lazy?: boolean
  /** Body clips: pose to draw (the loop is built from `rigFor`) and the face. */
  pose?: Pose
  expression?: Expression
  effect?: ClipEffect
  xform?: ClipXform
  /** Body clips: which overlays may run on top. Happy / sleeping faces already hold their own eyes or mouth. */
  overlays?: { eyes: boolean; mouth: boolean }
}

const body = (name: ClipName, frames: number, fps: number, loop: boolean, rest: Partial<ClipSpec>): ClipSpec => ({
  name,
  kind: 'body',
  frames,
  fps,
  loop,
  overlays: { eyes: true, mouth: true },
  ...rest
})

export const CLIP_SPECS: readonly ClipSpec[] = [
  body('idle', 8, 6, true, { pose: 'stand', expression: 'open' }),
  { name: 'blink', kind: 'eyes', frames: 4, fps: 24, loop: false },
  { name: 'blink_glitch', kind: 'eyes', frames: 4, fps: 24, loop: false },
  { name: 'mouth', kind: 'mouth', frames: 8, fps: 0, loop: false },
  body('walk', 8, 9, true, { pose: 'walk', expression: 'open' }),
  body('happy', 6, 8, true, { pose: 'stand', expression: 'happy', overlays: { eyes: false, mouth: false } }),
  body('worried', 6, 6, true, { pose: 'stand', expression: 'worried' }),
  body('sad', 6, 5, true, { pose: 'stand', expression: 'sad', lazy: true }),
  body('think', 6, 6, true, { pose: 'think', expression: 'think', overlays: { eyes: false, mouth: true } }),
  body('wave', 8, 10, true, { pose: 'wave', expression: 'happy', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('surprised', 6, 10, true, { pose: 'surprised', expression: 'surprised', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('stretch', 8, 6, true, { pose: 'stretch', expression: 'open', lazy: true, overlays: { eyes: true, mouth: false } }),
  body('glitch', 4, 14, false, { pose: 'stand', expression: 'open', effect: 'glitch', lazy: true }),
  body('sleep', 6, 3, true, { pose: 'sleep', expression: 'sleep', overlays: { eyes: false, mouth: false }, lazy: true }),
  body('wake', 6, 8, false, { pose: 'stand', expression: 'open', effect: 'wake', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('arrive', 6, 12, false, { pose: 'stand', expression: 'open', effect: 'arrive', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('leave', 6, 12, false, { pose: 'stand', expression: 'open', effect: 'leave', lazy: true, overlays: { eyes: false, mouth: false } }),
  // Phase 34. Blink / mouth overlays follow the per-frame face anchors, so perch_blink / perch_talk are not separate art.
  body('perch', 8, 6, true, { pose: 'perch', expression: 'open', lazy: true }),
  body('perch_music', 8, 8, true, { pose: 'perch_music', expression: 'happy', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('dangle', 8, 12, true, { pose: 'dangle', expression: 'worried', lazy: true, overlays: { eyes: true, mouth: false } }),
  body('tossed', 8, 14, true, { pose: 'tossed', expression: 'surprised', effect: 'glitch', xform: 'spin', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('land', 5, 14, false, { pose: 'land', expression: 'surprised', xform: 'squash', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('laydown', 8, 8, false, { pose: 'laydown', expression: 'open', xform: 'lay', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('laydown_sleep', 6, 3, true, { pose: 'laydown_sleep', expression: 'sleep', xform: 'lay', lazy: true, overlays: { eyes: false, mouth: false } }),
  body('dance', 8, 10, true, { pose: 'dance', expression: 'happy', lazy: true, overlays: { eyes: false, mouth: false } })
]

export const specOf = (name: ClipName): ClipSpec => CLIP_SPECS.find((c) => c.name === name) as ClipSpec

export interface FaceAnchor {
  /** Face centre in Smooth cell px and head rotation (radians, + = clockwise). */
  x: number
  y: number
  rot: number
}

/** A clip as written to `manifest.json`: the spec plus what only the drawing knows. */
export interface ClipDef extends ClipSpec {
  /** Feet point in Smooth cell px (the figure's axis on the ground line). */
  anchor: { x: number; y: number }
  /** Body clips: one face anchor per frame, so overlays follow the head. */
  faces?: FaceAnchor[]
}

export interface PaletteEntry {
  rgb: [number, number, number]
  role: 'fixed' | 'primary' | 'primaryShade' | 'primaryLit' | 'secondary' | 'secondaryShade' | 'glow'
}

export interface SpriteManifest {
  version: 1
  clips: ClipDef[]
  /** Pixel style palette (index = the colour a pixel is snapped to). */
  palette: PaletteEntry[]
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
  if (pose === 'sleep' || state === 'sleeping') return { clip: 'sleep', rate: 1 }
  switch (pose) {
    case 'walk':
      return { clip: 'walk', rate: 1 }
    case 'run':
      return { clip: 'walk', rate: 1.7 }
    case 'wave':
      return { clip: 'wave', rate: 1 }
    case 'think':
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
 */
export interface BodyMotion {
  dy: number
  dx: number
  rot: number
  sx: number
  sy: number
}
export function clipMotion(clip: ClipName, t: number): BodyMotion {
  const w = (hz: number, ph = 0): number => Math.sin((t * hz + ph) * Math.PI * 2)
  const m: BodyMotion = { dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 }
  switch (clip) {
    case 'walk':
      return { ...m, dy: -Math.abs(w(1.6)) * 0.018, rot: w(0.8) * 0.045, dx: w(0.8) * 0.01, sy: 1 + w(3.2) * 0.012 }
    case 'happy':
      return { ...m, dy: -Math.abs(w(1.4)) * 0.045, rot: w(0.7) * 0.03, sy: 1 + w(2.8, 0.25) * 0.02, sx: 1 - w(2.8, 0.25) * 0.015 }
    case 'wave':
      return { ...m, dy: -Math.abs(w(1.2)) * 0.02, rot: w(2.4) * 0.07 }
    case 'dance':
      return { ...m, dy: -Math.abs(w(1.8)) * 0.04, rot: w(0.9) * 0.1, dx: w(0.9) * 0.03, sy: 1 + w(3.6) * 0.025 }
    case 'perch_music':
      return { ...m, dy: -Math.abs(w(1.6)) * 0.015, rot: w(0.8) * 0.06 }
    case 'worried':
      return { ...m, dx: w(7) * 0.006, rot: w(0.5) * 0.015, sy: 1 - 0.015 }
    case 'sad':
      return { ...m, rot: -0.04 + w(0.3) * 0.01, sy: 0.975, dy: 0.008 }
    case 'think':
      return { ...m, rot: 0.045 + w(0.4) * 0.012, dx: -0.01 }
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

/** Which overlays may be drawn over a body clip. */
export function overlaysFor(name: ClipName): { eyes: boolean; mouth: boolean } {
  const s = specOf(name)
  return s.kind === 'body' && s.overlays ? s.overlays : { eyes: false, mouth: false }
}

/**
 * Scale (CSS px per Smooth-style px for Smooth; whole device px per pixel-art px, as CSS px, for Pixel) at which a
 * body cell is drawn so the figure is `height` CSS px tall. Pixel art snaps to an integer number of device pixels per
 * sprite pixel (never below 1) so edges stay crisp.
 */
export function drawScale(style: ArtStyle, height: number, dpr: number): number {
  const cell = CELL[style].h
  if (style !== 'pixel') return height / cell
  const k = Math.max(1, Math.floor((height * dpr) / cell + 0.15))
  return k / dpr
}

/** Which Smooth-px value one sprite px stands for in `style`, for converting anchors and faces. */
export const toStyle = (style: ArtStyle, smoothPx: number): number => smoothPx / STYLE_DIV[style]

/**
 * Which body clip is playing and since when. `set` picks a new target; leaving `sleep` plays `wake` once first.
 * Pure (time is passed in), so the player and the tests share it.
 */
export class ClipPlayback {
  clip: ClipName = 'idle'
  rate = 1
  private start = 0
  private after: ClipName | null = null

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
      this.clip = 'wake'
      this.rate = 1
    } else {
      this.clip = target
      this.rate = rate
    }
    this.start = now
  }

  /** Current clip and frame at `now`; moves on from a finished `wake`. */
  at(now: number): { clip: ClipName; frame: number } {
    if (this.after && clipEnded(this.scaled(), now - this.start)) {
      this.clip = this.after
      this.after = null
      this.start = now
    }
    return { clip: this.clip, frame: frameAt(this.scaled(), now - this.start) }
  }

  private scaled(): Pick<ClipSpec, 'frames' | 'fps' | 'loop'> {
    const s = specOf(this.clip)
    return { frames: s.frames, fps: s.fps * this.rate, loop: s.loop }
  }
}

/** Head unit as a fraction of the cell width (a copy of `UNIT_FRAC` in art/drawShard.ts; a test keeps them equal). */
export const SHARD_UNIT_FRAC = 0.23
/** Phase 34: where the seat (hip) of the perch clips is, as a fraction of the cell height from its top. */
export const PERCH_SEAT_FRAC = GROUND - (PERCH_HIP * SHARD_UNIT_FRAC) / MASCOT_ASPECT

/** Torso axis as a fraction of the cell width (a copy of `AXIS_FRAC` in art/drawShard.ts; a test keeps them equal). */
export const SHARD_AXIS_FRAC = 0.46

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
