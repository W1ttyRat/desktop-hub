/** Phase 40: Live2D style. Pure and tested: which clips it draws itself, where the figure stands, and the model parameters per frame. */
import type { MascotInputs } from './mascot'
import type { MoodFace } from './mood'
import { GROUND } from './rig'
import { PERCH_SEAT_FRAC, SHARD_AXIS_FRAC, type ArtStyle, type BodyMotion, type ClipName } from './sprites'

export const LIVE2D_CHARACTERS = ['shard', 'volt', 'nyx'] as const
export type Live2dCharacter = (typeof LIVE2D_CHARACTERS)[number]
export const isLive2dCharacter = (c: string): c is Live2dCharacter => (LIVE2D_CHARACTERS as readonly string[]).includes(c)

/** A model on disk: the standing one is named after the character; poses it cannot make have their own (phase 42). */
export type Live2dModelId = Live2dCharacter | 'shard-walk' | 'shard-sit' | 'volt-walk' | 'volt-sit' | 'nyx-walk' | 'nyx-sit'
const CLIP_MODELS: Partial<Record<Live2dCharacter, Partial<Record<ClipName, Live2dModelId>>>> = {
  shard: { walk: 'shard-walk', perch: 'shard-sit', perch_music: 'shard-sit' },
  volt: { walk: 'volt-walk', perch: 'volt-sit', perch_music: 'volt-sit' },
  nyx: { walk: 'nyx-walk', perch: 'nyx-sit', perch_music: 'nyx-sit' }
}
/** The model that draws this clip. A clip without a model of its own uses the standing one, also asleep and lying. */
export const modelFor = (char: Live2dCharacter, clip: ClipName): Live2dModelId => CLIP_MODELS[char]?.[clip] ?? char
/** The character's models besides the standing one. */
export const extraModels = (char: Live2dCharacter): Live2dModelId[] => [...new Set(Object.values(CLIP_MODELS[char] ?? {}))].filter((id) => id !== char)

/** Strides (both legs) per second at walking speed; running multiplies it by the clip rate. */
const STRIDE_HZ = 1.4
/**
 * `ParamWalk` size while walking and running. Running covers 2.5x the ground with only 1.7x the strides, so one swing
 * size would slide the feet; these match the roamer's speeds at the medium size. Volt's legs are about 18% longer for
 * the same figure height, so she swings less. Nyx's are 2% longer than Shard's.
 */
const SWING: Record<Live2dCharacter, { walk: number; run: number }> = {
  shard: { walk: 0.65, run: 1 },
  volt: { walk: 0.55, run: 0.85 },
  nyx: { walk: 0.64, run: 0.98 }
}
/** Body bob as a fraction of the figure height. */
const STRIDE_BOB = 0.012

/** Whole-body motion for a model with moving legs: only a bob, highest as the legs pass, since the legs do the walking. */
export function strideMotion(phase: number): BodyMotion {
  return { dy: -Math.abs(Math.cos(phase)) * STRIDE_BOB, dx: 0, rot: 0, sx: 1, sy: 1 }
}

/** Seconds to lie down or get up; must fit in the `laydown` (1 s) and `wake` (0.75 s) clips. */
const LIE_S = 0.7
/** Share of the canvas width a lying figure may fill. */
const LIE_FIT = 0.98

/** A standing figure measured from its feet point, CSS px. */
export interface FigureSpan {
  left: number
  right: number
  height: number
}

/**
 * Lays a standing figure down about its feet, head to the left (phase 44; mirrored with the canvas): `lie` 0 stands,
 * 1 is flat. It shrinks as far as the canvas width needs, rests its lowest point on the ground line and slides to the
 * middle. `feet` is the feet point's x. `dx` / `dy` are fractions of the canvas height `size`, like every body motion.
 */
export function lieMotion(lie: number, fig: FigureSpan, width: number, size: number, feet: number): BodyMotion {
  if (lie <= 0) return { dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 }
  const rot = (-Math.PI / 2) * lie
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const corners = [-fig.left, fig.right].flatMap((x) => [-fig.height, 0].map((y) => ({ x: x * cos - y * sin, y: x * sin + y * cos })))
  const minX = Math.min(...corners.map((c) => c.x))
  const maxX = Math.max(...corners.map((c) => c.x))
  const maxY = Math.max(...corners.map((c) => c.y))
  // Never below the standing width, so a figure that already fills the canvas does not shrink as it starts.
  const s = Math.min(1, Math.max(width * LIE_FIT, fig.left + fig.right) / (maxX - minX))
  const centred = (width / 2 - feet - ((minX + maxX) / 2) * s) * lie
  const dx = clamp(centred, -feet - minX * s, width - feet - maxX * s)
  return { dy: (-Math.max(0, maxY) * s) / size, dx: dx / size, rot, sx: s, sy: s }
}

/** One body motion on top of another (the first is the outer one). */
export const addMotion = (a: BodyMotion, b: BodyMotion): BodyMotion => ({
  dy: a.dy + b.dy,
  dx: a.dx + b.dx,
  rot: a.rot + b.rot,
  sx: a.sx * b.sx,
  sy: a.sy * b.sy
})

/** What the user can pick: a strip style, or the Live2D model where the character has one. */
export type MascotStyle = ArtStyle | 'live2d'
/** Shown while the Live2D model is missing or failed, and for clips a character has no model for. */
export const LIVE2D_FALLBACK: ArtStyle = 'illustrated'

/** A seated clip uses the fallback strip, when the character has that art, unless its seated model is ready. */
export function usesStrip(char: Live2dCharacter, clip: ClipName, packed: boolean, ownReady: boolean): boolean {
  const seated = clip === 'perch' || clip === 'perch_music'
  return packed && seated && !(ownReady && isSeatedModel(modelFor(char, clip)))
}

/**
 * Per seated model: the art row that rests on the edge, in model px (`LEDGE_TOP` in `split_shard_sit.py`, `SEAT` in
 * `split_volt_sit.py` and, in canvas px, `split_nyx_sit.py`), and hair top to boot soles as a fraction of the canvas height. The height is about as large as
 * the room below the seat allows, so a seated head is smaller than the standing model's. Volt has more below the seat.
 * Nyx's height gives her the standing model's head size; her twin tails fill the width.
 */
const SEATS: Partial<Record<Live2dModelId, { y: number; height: number }>> = {
  'shard-sit': { y: 871, height: 0.79 },
  'volt-sit': { y: 640, height: 0.74 },
  'nyx-sit': { y: 1550, height: 0.847 }
}
export const isSeatedModel = (id: Live2dModelId): boolean => SEATS[id] !== undefined

/** Top of the figure as a fraction of the canvas height; like the strips, with headroom for looking up. */
const TOP_FRAC = 0.045
/** Right edge of the widest figure as a fraction of the canvas width. */
const RIGHT_FRAC = 0.98

/** Opaque bounds of the neutral model in model px; `feetX` is the middle of the lowest rows. */
export interface FigureBox {
  left: number
  right: number
  top: number
  bottom: number
  feetX: number
}

/** Scale and position that put the figure's feet on the ground line and its axis on the strips' torso axis. */
export function placeFigure(box: FigureBox, width: number, height: number): { scale: number; x: number; y: number } {
  const axis = width * SHARD_AXIS_FRAC
  const byHeight = (height * (GROUND - TOP_FRAC)) / Math.max(1, box.bottom - box.top)
  const byLeft = axis / Math.max(1, box.feetX - box.left)
  const byRight = (width * RIGHT_FRAC - axis) / Math.max(1, box.right - box.feetX)
  const scale = Math.min(byHeight, byLeft, byRight)
  return { scale, x: axis - box.feetX * scale, y: height * GROUND - box.bottom * scale }
}

/** Where a model goes in the canvas: a standing one has its feet on the ground, a seated one its seat on the edge. */
export function placeModel(id: Live2dModelId, box: FigureBox, width: number, height: number): { scale: number; x: number; y: number } {
  const seat = SEATS[id]
  if (seat === undefined) return placeFigure(box, width, height)
  // Not fitted to the canvas height like a standing figure: the shorter seated one would grow.
  const scale = (height * seat.height) / Math.max(1, box.bottom - box.top)
  return { scale, x: width * SHARD_AXIS_FRAC - box.feetX * scale, y: height * PERCH_SEAT_FRAC - seat.y * scale }
}

/** Bounds of the opaque pixels of an RGBA image, or null when it is empty. */
export function figureBox(data: Uint8ClampedArray, w: number, h: number): FigureBox | null {
  let left = w
  let right = -1
  let top = h
  let bottom = -1
  const solid = (x: number, y: number): boolean => data[(y * w + x) * 4 + 3] > 40
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (solid(x, y)) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = y
      }
  if (right < 0) return null
  // Middle of the span covered by the feet (lowest 5%).
  let feetL = w
  let feetR = -1
  for (let y = Math.floor(bottom - (bottom - top) * 0.05); y <= bottom; y++)
    for (let x = left; x <= right; x++)
      if (solid(x, y)) {
        feetL = Math.min(feetL, x)
        feetR = Math.max(feetR, x)
      }
  return { left, right: right + 1, top, bottom: bottom + 1, feetX: (feetL + feetR + 1) / 2 }
}

interface Gains {
  angleX: number
  angleY: number
  angleZ: number
  sway: number
  bodyZ: number
  bodySway: number
  /** How far the head hangs asleep, look units. */
  droop: number
  /** Deepest head dip a mood may hold, parameter degrees. */
  dip: number
}
/** Head dip and tilt on the beat, parameter degrees. */
const BEAT_NOD = 14
const BEAT_TILT = 8

/** Shard and Volt: same values as their standalone pets; Volt's rig shows gaps beyond these angles. */
const GAINS: Record<Live2dCharacter, Gains> = {
  shard: { angleX: 24, angleY: 18, angleZ: 6, sway: 3, bodyZ: 3, bodySway: 2, droop: 0.8, dip: 18 },
  volt: { angleX: 17, angleY: 14, angleZ: 4, sway: 2, bodyZ: 2.5, bodySway: 1.5, droop: 0.8, dip: 14 },
  // Long tails tilt with the head, and the crown shows a rim near the full turn, so she stays calm. A held head dip
  // shows that rim past about -5 degrees, so asleep she hardly hangs her head.
  nyx: { angleX: 17, angleY: 13, angleZ: 4, sway: 1.5, bodyZ: 2, bodySway: 1, droop: 0.2, dip: 5 }
}

/** The numeric parts of a mood face, eased so leaving a mood does not snap the head. */
const FACE_KEYS = ['headX', 'headY', 'headZ', 'bodyZ', 'eyeX', 'eyeY', 'brow', 'mouth'] as const
const FACE_RATE = 14

/** Mouth opening per viseme index (0 = closed). */
const VISEME_OPEN = [0, 0.35, 0.5, 0.65, 0.8, 1, 0.6, 0.4] as const

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

/** Stored window movement (px) beyond which the springs get no harder push. */
const DRAG_MAX = 40

/** A longer pause means the figure was not drawn in between (a strip was shown). */
const STALE_S = 0.1

/** Window movement that counts as a drag: not a zap teleport, and not what happened while the figure was away. */
export function windowDrag(from: { x: number; y: number }, to: { x: number; y: number }, dt: number, jumping: boolean): { dragX: number; dragY: number } {
  return jumping || dt > STALE_S ? { dragX: 0, dragY: 0 } : { dragX: to.x - from.x, dragY: to.y - from.y }
}

/** `base + add`, where `add` alone never takes the value past `lo`..`hi` (what is there already is kept). */
const addWithin = (base: number, add: number, lo: number, hi: number): number => clamp(base + add, Math.min(lo, base), Math.max(hi, base))

/** Damped spring kept in -1..1. */
class Spring {
  private x = 0
  private v = 0
  constructor(
    private readonly k: number,
    private readonly c: number
  ) {}
  step(target: number, dt: number): number {
    this.v += (this.k * (target - this.x) - this.c * this.v) * dt
    const next = this.x + this.v * dt
    this.x = clamp(next, -1, 1)
    // Stop at the limit; velocity built up against it would hold the spring there after the push ends.
    if (this.x !== next) this.v = 0
    return this.x
  }
}

export interface Live2dFrame {
  inputs: Pick<MascotInputs, 'state' | 'emotion' | 'isTalking' | 'lookX' | 'lookY' | 'blink' | 'poke' | 'visemeIndex' | 'facing' | 'pose'>
  /** Window movement since the last frame, px. */
  dragX: number
  dragY: number
  /** Playback rate of the walk clip (1 walk, 1.7 run); 0 when not walking. */
  walk: number
  /** Phase 64: what the playing mood adds to the face and head. */
  face?: MoodFace
  /** Which seated clip is playing, if any. */
  sit?: 'perch' | 'perch_music'
}

/** Breathing speed, radians per second. */
const BREATH_RATE = 1.6
const SLEEP_BREATH_RATE = 0.9
/** Asleep: how much the head nods with each breath, parameter degrees. */
const SLEEP_NOD = 2.5

/** Beats per second while music plays. The media host only says that something plays, so the tempo is fixed. */
export const BEAT_HZ = 1.7
/** Idle leg swing while sitting: cycles per second and size. */
const IDLE_SWING_HZ = 0.3
const IDLE_SWING = 0.45

/** Keeps the moving state of one character (shared by its models) and gives the parameter values per frame. */
export class Live2dMotion {
  private t = 0
  /** A phase, not a function of `t`, so a change of breathing speed does not jump. */
  private breath = 0
  /** 0 awake .. 1 asleep, eased. */
  private doze = 0
  private nextBlink = 2
  private blinkFor = 0
  private seenBlink: number | null = null
  private seenPoke: number | null = null
  private easeX = 0
  private easeY = 0
  private smile = 0
  private mouth = 0
  private mood = 0
  private brow = 0
  private readonly face: Record<(typeof FACE_KEYS)[number], number> = { headX: 0, headY: 0, headZ: 0, bodyZ: 0, eyeX: 0, eyeY: 0, brow: 0, mouth: 0 }
  private dragX = 0
  private dragY = 0
  private readonly side = new Spring(60, 5)
  private readonly front = new Spring(90, 7)
  private readonly coat = new Spring(40, 4)
  /** Linear progress of lying down, 0..1. */
  private lying = 0
  /** How far down the figure is, 0 standing .. 1 flat, eased. */
  get lie(): number {
    return this.lying * this.lying * (3 - 2 * this.lying)
  }
  /** Where the legs are in the stride, radians; 0 while not walking so a walk starts from the stance. */
  stride = 0
  constructor(
    private readonly char: Live2dCharacter,
    private readonly rand: () => number = Math.random
  ) {}

  step(f: Live2dFrame, dtRaw: number): Record<string, number> {
    const dt = clamp(dtRaw, 0, 0.05)
    const g = GAINS[this.char]
    const s = f.inputs
    const t = (this.t += dt)
    const asleep = s.state === 'sleeping' || s.pose === 'sleep' || s.pose === 'laydown_sleep'

    const toFloor = s.pose === 'laydown' || s.pose === 'laydown_sleep'
    this.lying = clamp(this.lying + (toFloor ? dt : -dt) / LIE_S, 0, 1)

    this.stride = f.walk > 0 ? (this.stride + dt * f.walk * STRIDE_HZ * 2 * Math.PI) % (2 * Math.PI) : 0

    // Head and eyes follow the look vector (the canvas is mirrored when facing left; lookY is positive downward).
    const k = 1 - Math.exp(-dt * 9)
    const dx = (asleep ? 0 : clamp(s.lookX, -1, 1) * s.facing) - this.easeX
    const dy = (asleep ? -g.droop : -clamp(s.lookY, -1, 1)) - this.easeY
    this.easeX += dx * k
    this.easeY += dy * k
    this.doze += ((asleep ? 1 : 0) - this.doze) * (1 - Math.exp(-dt * 4))
    this.breath = (this.breath + dt * (asleep ? SLEEP_BREATH_RATE : BREATH_RATE)) % (2 * Math.PI)
    const breath = Math.sin(this.breath)
    const lx = this.easeX
    const ly = this.easeY

    // Hair and coat lag behind head turns and window drags.
    // Capped where the push saturates, so a long drag does not stay stored after it ends.
    this.dragX = clamp(this.dragX + f.dragX * s.facing, -DRAG_MAX, DRAG_MAX)
    this.dragY = clamp(this.dragY + f.dragY, -DRAG_MAX, DRAG_MAX)
    const turn = (f.face?.headX ?? 0) - this.face.headX + ((f.face?.headZ ?? 0) - this.face.headZ) * 0.5
    const push = clamp(-dx * 1.2 - turn * 1.5 - this.dragX * 0.04, -1.5, 1.5)
    const lift = clamp(this.dragY * 0.04, -1.5, 1.5)
    this.dragX *= Math.exp(-dt * 8)
    this.dragY *= Math.exp(-dt * 8)

    // Blink: on the trigger counter and at random. It snaps (a half-closed blend looks ghosted).
    this.nextBlink -= dt
    if ((this.seenBlink !== null && s.blink !== this.seenBlink) || this.nextBlink <= 0) {
      this.blinkFor = 0.13
      this.nextBlink = 2 + this.rand() * 4
    }
    this.seenBlink = s.blink
    const open = asleep || this.blinkFor > 0 || f.face?.shut ? 0 : 1
    this.blinkFor = Math.max(0, this.blinkFor - dt)

    // A poke opens the mouth for a moment and brings a smile for a few seconds.
    if (this.seenPoke !== null && s.poke !== this.seenPoke) {
      this.smile = 1
      this.mouth = 1
    }
    this.seenPoke = s.poke
    this.smile = Math.max(0, this.smile - dt / 4)
    this.mouth = Math.max(0, this.mouth - dt * 2)
    const speak = s.isTalking ? (VISEME_OPEN[s.visemeIndex] ?? 0) : 0

    // Mood eases in, so state changes do not snap the face.
    const happy = s.state === 'happy' || s.emotion === 'happy'
    const down = s.state === 'sad' || s.state === 'worried' || s.emotion === 'sad' || s.emotion === 'worried'
    const moodTo = happy ? 1 : Math.min(1, this.smile * 3)
    const browTo = moodTo > 0 ? moodTo * 0.8 : down ? -0.8 : s.state === 'thinking' ? 0.4 : 0
    const km = 1 - Math.exp(-dt * 8)
    this.mood += (moodTo - this.mood) * km
    this.brow += (browTo - this.brow) * km
    const kf = 1 - Math.exp(-dt * FACE_RATE)
    const face = this.face
    for (const key of FACE_KEYS) face[key] += ((f.face?.[key] ?? 0) - face[key]) * kf
    const brow = clamp(this.brow + face.brow + Math.sin(t * 0.5) * 0.15 + ly * 0.3, -1, 1)

    // Shard's front hair bobs with nods; Volt's front locks swing with turns.
    // Sitting: the legs swing lazily; with music one leg kicks out on every beat and the head dips with it.
    const music = f.sit === 'perch_music'
    const beat = Math.cos(t * BEAT_HZ * Math.PI)
    const legSwing = music ? beat : f.sit ? Math.sin(t * IDLE_SWING_HZ * 2 * Math.PI) * IDLE_SWING : 0
    const nod = music ? beat ** 4 : 0

    const frontTo = this.char === 'shard' ? dy * 0.8 + lift + Math.sin(t * 1.3) * 0.3 : push * 0.7 + Math.sin(t * 1.3) * 0.2
    return {
      // Swing is -1..1 (which leg is forward); step lifts the leg on its way forward. Models without legs ignore both.
      ParamWalk: Math.sin(this.stride) * SWING[this.char][f.walk > 1 ? 'run' : 'walk'],
      ParamStep: f.walk > 0 ? Math.cos(this.stride) : 0,
      ParamLegSwing: legSwing,
      // A mood stays within the angles the rig was made for.
      ParamAngleX: clamp((lx + face.headX) * g.angleX, -g.angleX, g.angleX),
      ParamAngleY: addWithin(ly * g.angleY - nod * BEAT_NOD + this.doze * breath * SLEEP_NOD, face.headY * g.angleY, -g.dip, g.angleY),
      ParamAngleZ: addWithin(-lx * g.angleZ + (music ? beat * BEAT_TILT : Math.sin(t * 0.9) * g.sway), face.headZ * g.angleZ, -g.angleZ - g.sway, g.angleZ + g.sway),
      ParamEyeBallX: clamp(lx * 0.7 + face.eyeX * 0.8, -1, 1),
      ParamEyeBallY: clamp(ly * 0.7 + face.eyeY * 0.8, -1, 1),
      ParamBreath: (breath + 1) / 2,
      ParamBodyAngleZ: addWithin(lx * g.bodyZ + Math.sin(t * 0.7) * g.bodySway, face.bodyZ * g.bodyZ, -g.bodyZ - g.bodySway, g.bodyZ + g.bodySway),
      ParamHairSide: this.side.step(push + Math.sin(t * 1.1 + 0.8) * 0.3, dt),
      ParamHairFront: this.front.step(frontTo, dt),
      ParamHairBack: this.coat.step(push * 0.7 + Math.sin(t * 0.9 + 1.6) * 0.3, dt),
      ParamEyeLOpen: open,
      ParamEyeROpen: open,
      ParamMouthOpenY: Math.max(this.mouth, speak, face.mouth),
      ParamMouthForm: this.mood,
      ParamBrowLY: brow,
      ParamBrowRY: brow
    }
  }
}
