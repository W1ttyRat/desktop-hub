/** Phase 40: Live2D style. Pure and tested: which clips it draws itself, where the figure stands, and the model parameters per frame. */
import type { MascotInputs } from './mascot'
import { NO_MICRO, MicroScheduler, POKE_REACTIONS, noise, skewedBreath, type MicroFrame } from './micro'
import { ARM_KEYS, type MoodFace } from './mood'
import { expressionFace } from './expression'
import { lieFace, poseShow, type PoseShow } from './live2dPose'
import { GROUND } from './rig'
import { PERCH_SEAT_FRAC, SHARD_AXIS_FRAC, type ArtStyle, type BodyMotion, type ClipName } from './sprites'

export const LIVE2D_CHARACTERS = ['shard', 'volt', 'nyx'] as const
export type BuiltinLive2d = (typeof LIVE2D_CHARACTERS)[number]
/** A built-in character or an installed pack (`pack:<slug>`). */
export type Live2dCharacter = BuiltinLive2d | `pack:${string}`

/** The poses a character may have a model of its own for, besides the standing one. */
export type ExtraPose = 'walk' | 'sit'
const POSE_CLIPS: Record<ExtraPose, readonly ClipName[]> = { walk: ['walk'], sit: ['perch', 'perch_music'] }

/** A model on disk: the standing one is named after the character; poses it cannot make have their own (phase 42). */
export type Live2dModelId = string
const poseModelId = (char: Live2dCharacter, pose: ExtraPose): Live2dModelId => (char.startsWith('pack:') ? `${char}#${pose}` : `${char}-${pose}`)

/** Strides (both legs) per second at walking speed; running multiplies it by the clip rate. */
const STRIDE_HZ = 1.4

export interface RigGains {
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
/** For a pack that sets none: calm, so an unknown rig is not pushed past its angles. */
export const DEFAULT_GAINS: RigGains = { angleX: 17, angleY: 13, angleZ: 4, sway: 1.5, bodyZ: 2, bodySway: 1, droop: 0.5, dip: 10 }

/**
 * Where a seated model sits: the art row that rests on the edge, in model px, and hair top to boot soles as a fraction
 * of the canvas height.
 */
export interface Seat {
  y: number
  height: number
}

/** What the motion code needs to know about one character's models. */
export interface Rig {
  /**
   * `ParamWalk` size while walking and running. Running covers 2.5x the ground with only 1.7x the strides, so one swing
   * size would slide the feet; these match the roamer's speeds at the medium size.
   */
  walk: number
  run: number
  /** Front hair bobs with nods, or swings with turns. */
  frontHair: 'nod' | 'swing'
  gains: RigGains
  /** Has a walking model. */
  walkModel: boolean
  /** The seated model's seat; null = no seated model. */
  seat: Seat | null
  /** The models have a halo: the highest art mesh. */
  halo: boolean
  /** Deforming eyelid and a mouth with a sad form (-1): eased half-open blink, negative form while down. */
  deform?: boolean
  /** The model's own physics moves the hair, so the code writes no `ParamHair*`. */
  physicsHair?: boolean
  /** Has arm, hand, blush and brow tilt parameters, and a body lean: poses and moods drive them (Volt). */
  arms?: boolean
}

/**
 * The built-in rigs. Volt's legs are about 18% longer than Shard's for the same figure height, so she swings less. Nyx's
 * are 2% longer. Seats: `LEDGE_TOP` in `split_shard_sit.py`, `SEAT` in `split_volt_sit.py` and, in canvas px,
 * `split_nyx_sit.py`. A seat height is about as large as the room below the seat allows, so a seated head is smaller than
 * the standing model's. Volt has more below the seat. Nyx's height gives her the standing model's head size; her twin
 * tails fill the width. Volt's rig shows gaps beyond its angles.
 */
const BUILTIN_RIGS: Record<BuiltinLive2d, Rig> = {
  shard: {
    walk: 0.65,
    run: 1,
    frontHair: 'nod',
    gains: { angleX: 24, angleY: 18, angleZ: 6, sway: 3, bodyZ: 3, bodySway: 2, droop: 0.8, dip: 18 },
    walkModel: true,
    seat: { y: 871, height: 0.79 },
    halo: false
  },
  volt: {
    walk: 0.55,
    run: 0.85,
    frontHair: 'swing',
    gains: { angleX: 17, angleY: 14, angleZ: 4, sway: 2, bodyZ: 2.5, bodySway: 1.5, droop: 0.8, dip: 14 },
    walkModel: true,
    seat: { y: 640, height: 0.74 },
    halo: false,
    deform: true,
    physicsHair: true,
    arms: true
  },
  nyx: {
    walk: 0.64,
    run: 0.98,
    frontHair: 'swing',
    // Long tails tilt with the head, and the crown shows a rim near the full turn, so she stays calm. A held head dip
    // shows that rim past about -5 degrees, so asleep she hardly hangs her head.
    gains: { angleX: 17, angleY: 13, angleZ: 4, sway: 1.5, bodyZ: 2, bodySway: 1, droop: 0.2, dip: 5 },
    walkModel: true,
    seat: { y: 1550, height: 0.847 },
    halo: true
  }
}

const rigs = new Map<Live2dCharacter, Rig>(LIVE2D_CHARACTERS.map((c) => [c, BUILTIN_RIGS[c]]))
/** Seats by seated model. */
const seats = new Map<Live2dModelId, Seat>()
function addSeat(char: Live2dCharacter, rig: Rig): void {
  if (rig.seat) seats.set(poseModelId(char, 'sit'), rig.seat)
}
for (const [c, rig] of rigs) addSeat(c, rig)

/** Adds or replaces a pack's rig. */
export function registerRig(char: `pack:${string}`, rig: Rig): void {
  unregisterRig(char)
  rigs.set(char, rig)
  addSeat(char, rig)
}
export function unregisterRig(char: `pack:${string}`): void {
  rigs.delete(char)
  seats.delete(poseModelId(char, 'sit'))
}

export const isLive2dCharacter = (c: string): c is Live2dCharacter => rigs.has(c as Live2dCharacter)
export const hasHalo = (c: Live2dCharacter): boolean => rigs.get(c)?.halo ?? false
export const builtinMotion = (c: BuiltinLive2d): Pick<Rig, 'walk' | 'run' | 'frontHair' | 'gains' | 'arms'> => {
  const { walk, run, frontHair, gains, arms } = BUILTIN_RIGS[c]
  return { walk, run, frontHair, gains: { ...gains }, ...(arms ? { arms } : {}) }
}
export const builtinSeat = (c: BuiltinLive2d): Seat => ({ ...(BUILTIN_RIGS[c].seat as Seat) })

const posesOf = (rig: Rig | undefined): ExtraPose[] => [...(rig?.walkModel ? (['walk'] as const) : []), ...(rig?.seat ? (['sit'] as const) : [])]

/** The model that draws this clip. A clip without a model of its own uses the standing one, also asleep and lying. */
export function modelFor(char: Live2dCharacter, clip: ClipName): Live2dModelId {
  const pose = posesOf(rigs.get(char)).find((p) => POSE_CLIPS[p].includes(clip))
  return pose ? poseModelId(char, pose) : char
}
/** The character's models besides the standing one. */
export const extraModels = (char: Live2dCharacter): Live2dModelId[] => posesOf(rigs.get(char)).map((p) => poseModelId(char, p))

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

export const isSeatedModel = (id: Live2dModelId): boolean => seats.has(id)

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
  const seat = seats.get(id)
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

/** Head dip and tilt on the beat, parameter degrees. */
const BEAT_NOD = 14
const BEAT_TILT = 8

/** The numeric parts of a mood face, eased so leaving a mood does not snap the head. */
const FACE_KEYS = ['headX', 'headY', 'headZ', 'bodyZ', 'eyeX', 'eyeY', 'brow', 'mouth', 'lid', 'form', ...ARM_KEYS] as const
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

/** Fixed substep for the hair springs, so 30 and 60 fps give the same motion. */
const SPRING_STEP = 1 / 120

/** Values up to `SOFT_FROM` pass; beyond it they bend smoothly towards 1 (no hard stop at the limit). */
const SOFT_FROM = 0.7
export function softLimit(x: number): number {
  const a = Math.abs(x)
  return a <= SOFT_FROM ? x : Math.sign(x) * (SOFT_FROM + (1 - SOFT_FROM) * Math.tanh((a - SOFT_FROM) / (1 - SOFT_FROM)))
}

/** Damped spring; the output is soft-limited to -1..1, the state is not clamped, so nothing is held at a limit. */
class Spring {
  private x = 0
  private v = 0
  constructor(
    private readonly k: number,
    private readonly c: number
  ) {}
  step(target: number, dt: number): number {
    for (let left = dt; left > 1e-9; left -= SPRING_STEP) {
      const h = Math.min(SPRING_STEP, left)
      this.v += (this.k * (target - this.x) - this.c * this.v) * h
      this.x += this.v * h
    }
    return softLimit(this.x)
  }
}

/** Spring that follows a target with the given speed (rad/s) and damping ratio (1 = critical, below 1 = slight overshoot). */
class Follow {
  x = 0
  private v = 0
  constructor(
    private readonly omega: number,
    private readonly zeta = 1
  ) {}
  step(target: number, dt: number): number {
    for (let left = dt; left > 1e-9; left -= SPRING_STEP) {
      const h = Math.min(SPRING_STEP, left)
      this.v += (this.omega * this.omega * (target - this.x) - 2 * this.zeta * this.omega * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}

/** Moves `v` towards `to` at a rate in 1/s (exponential, so frame rate does not matter). */
const ease = (v: number, to: number, rate: number, dt: number): number => v + (to - v) * (1 - Math.exp(-dt * rate))

/** Mouth: opens fast and closes a little slower, in 1/s (about 35 ms and 85 ms time constants). */
const MOUTH_ATTACK = 28
const MOUTH_RELEASE = 12
/** The thinking arm swaps in with a crossfade, in 1/s; fast, so both arms are seen only briefly. */
const THINK_RATE = 10
/** State weights (walk, sit, music) fade over about 0.2 s. */
const FADE_RATE = 14
/** Smile per viseme: wide vowels pull the lips (more of the mood form), rounded ones lose it. */
const VISEME_FORM = [0, 0.1, 0.2, 0, -0.3, 0, 0.35, -0.2] as const

export interface Live2dFrame {
  inputs: Pick<MascotInputs, 'state' | 'emotion' | 'isTalking' | 'lookX' | 'lookY' | 'blink' | 'poke' | 'visemeIndex' | 'facing' | 'pose' | 'expression'>
  /** Window movement since the last frame, px. */
  dragX: number
  dragY: number
  /** Playback rate of the walk clip (1 walk, 1.7 run); 0 when not walking. */
  walk: number
  /** Phase 64: what the playing mood adds to the face and head. */
  face?: MoodFace
  /** Which seated clip is playing, if any. */
  sit?: 'perch' | 'perch_music'
  /** Calm mode: no micro-gestures or reactions, only the slow noise. */
  calm?: boolean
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

const BLINK_S = 0.13
/** Deforming eyelid: whole blink, and the share of it spent closing (the rest opens slower). */
const SOFT_BLINK_S = 0.2
const SOFT_CLOSE = 0.4
/** Hard ranges of the output ids (docs/volt-rig-guides.md); nothing leaves them whatever the moods add up to. */
const RANGES: Record<string, readonly [number, number]> = {
  ParamAngleX: [-30, 30], ParamAngleY: [-30, 30], ParamAngleZ: [-30, 30], ParamBodyAngleZ: [-10, 10], ParamBodyAngleX: [-10, 10],
  ParamEyeBallX: [-1, 1], ParamEyeBallY: [-1, 1], ParamEyeLOpen: [0, 1], ParamEyeROpen: [0, 1],
  ParamMouthOpenY: [0, 1], ParamMouthForm: [-1, 1], ParamBrowLY: [-1, 1], ParamBrowRY: [-1, 1],
  ParamBreath: [0, 1], ParamArmThinkL: [0, 1], ParamArmWaveL: [0, 1], ParamArmWaveR: [0, 1], ParamArmPointL: [0, 1], ParamArmStretch: [0, 1], ParamBodyAngleY: [-10, 10],
  ParamArmLA: [-1, 1], ParamArmLB: [-1, 1], ParamArmRA: [-1, 1], ParamArmRB: [-1, 1], ParamHandL: [-1, 1], ParamHandR: [-1, 1],
  ParamHandPoseL: [0, 3], ParamHandPoseR: [0, 3], ParamCheek: [0, 1], ParamBrowLAngle: [-1, 1], ParamBrowRAngle: [-1, 1],
  ParamBrowLForm: [-1, 1], ParamBrowRForm: [-1, 1], ParamEyeLSmile: [0, 1], ParamEyeRSmile: [0, 1], ParamTear: [0, 1]
}
/** Body lean at full `lean`, parameter degrees. */
const LEAN_DEG = 8
/** What a model's physics reads; it must be written before the physics runs, the rest after. */
export const PHYSICS_INPUTS: ReadonlySet<string> = new Set(['ParamAngleX', 'ParamAngleY', 'ParamAngleZ', 'ParamBodyAngleX', 'ParamBodyAngleY', 'ParamBodyAngleZ', 'ParamBreath'])
const HAIR_PARAMS = ['ParamHairSide', 'ParamHairBack']
/** Output ids that are added on top of the model's physics result instead of set (see loadModel). */
export const ADDED_AFTER_PHYSICS: ReadonlySet<string> = new Set(['ParamHairFront'])
/** Walking: head and body motion per stride, in parameter degrees at Shard-sized gains (scaled by the rig's angles). */
const WALK_HEAD_Z = 1.2
const WALK_HEAD_X = 0.5
const WALK_NOD = 1.2
const WALK_BODY_Z = 1.2
const WALK_BODY_X = 2
const WALK_BOUNCE = 0.12
/** Physics hair front: the code's own swing is added on top, this much of it. */
const FRONT_BOB = 0.6
/** Eyelid opening 0..1 over a soft blink; `left` is the time still to go. */
export function softBlinkOpen(left: number): number {
  const p = clamp(1 - left / SOFT_BLINK_S, 0, 1)
  const u = p < SOFT_CLOSE ? 1 - p / SOFT_CLOSE : (p - SOFT_CLOSE) / (1 - SOFT_CLOSE)
  return u * u * (3 - 2 * u)
}
/** Chance that a random blink is followed by a second one. */
const DOUBLE_BLINK = 0.15
/** A jump of the look target this large (in -1..1 units) comes with a blink. */
const GAZE_BLINK = 0.9

/** Keeps the moving state of one character (shared by its models) and gives the parameter values per frame. */
export class Live2dMotion {
  private t = 0
  /** A phase, not a function of `t`, so a change of breathing speed does not jump. */
  private breath = 0
  /** 0 awake .. 1 asleep, eased. */
  private doze = 0
  private nextBlink = 2
  private blinkFor = 0
  private gazeX = 0
  private gazeY = 0
  private seenBlink: number | null = null
  private seenPoke: number | null = null
  private readonly eyeX = new Follow(18)
  private readonly eyeY = new Follow(18)
  private readonly headX = new Follow(11)
  private readonly headY = new Follow(11)
  private readonly bodyX = new Follow(7)
  private talkOpen = 0
  private talkForm = 0
  private walkW = 0
  private walkRate = 1
  private runW = 0
  private sitW = 0
  private musicW = 0
  private smile = 0
  private mouth = 0
  private microSmile = 0
  private micro: MicroFrame = NO_MICRO
  private readonly gestures: MicroScheduler
  private wasAsleep = false
  private dragged = false
  private dragLand = false
  private mood = 0
  private brow = 0
  private think = 0
  private waveL = 0
  private waveR = 0
  private pointL = 0
  private stretch = 0
  private readonly face = Object.fromEntries(FACE_KEYS.map((k) => [k, 0])) as Record<(typeof FACE_KEYS)[number], number>
  private poseKey = ''
  private poseT = 0
  private show: PoseShow = { face: {}, motion: null, alpha: 1, fx: [] }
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
  /** Kept, so a pack removed while it is drawn does not pull the rig away. */
  private readonly rig: Rig
  constructor(
    char: Live2dCharacter,
    private readonly rand: () => number = Math.random
  ) {
    this.rig = rigs.get(char) ?? BUILTIN_RIGS.shard
    this.gestures = new MicroScheduler(rand)
  }

  /** Body motion of the current micro-gesture, for a standing model. */
  get microBody(): BodyMotion {
    const m = this.micro.motion
    return { dy: m.dy ?? 0, dx: m.dx ?? 0, rot: m.rot ?? 0, sx: m.sx ?? 1, sy: m.sy ?? 1 }
  }

  /** The playing pose's own body motion (null: the clip's), how visible she is and the effects around her. */
  get poseBody(): { motion: BodyMotion | null; alpha: number; fx: PoseShow['fx'] } {
    return this.show
  }

  private startBlink(): void {
    if (this.rig.deform) this.blinkFor = this.blinkFor > 0 ? this.blinkFor : SOFT_BLINK_S
    else this.blinkFor = Math.max(this.blinkFor, BLINK_S)
  }

  step(f: Live2dFrame, dtRaw: number): Record<string, number> {
    const out = this.frame(f, dtRaw)
    if (this.rig.physicsHair) for (const k of HAIR_PARAMS) delete out[k]
    for (const k in out) {
      const r = RANGES[k]
      if (r) out[k] = clamp(out[k], r[0], r[1])
    }
    return out
  }

  /** The arm, blush and brow-tilt parameters of a rig that has them, from the eased face. */
  // shortcut: no shoulder, elbow or hand pose output (armL.. in mood.ts and live2dPose.ts): only the painted arms.
  private armParams(): Record<string, number> {
    const q = this.face
    // The pointing and raised arms hide the arms underneath, so a wave arm must not show on top of them.
    const waveL = this.waveL * (1 - Math.max(this.pointL, this.stretch))
    const waveR = this.waveR * (1 - this.stretch)
    return {
      ParamArmPointL: this.pointL * (1 - this.stretch), ParamArmStretch: this.stretch,
      // The wrist parameter swings the painted forearm; without that arm it stays still.
      ParamArmWaveL: waveL, ParamArmWaveR: waveR, ParamHandL: q.handL * waveL, ParamHandR: q.handR * waveR,
      ParamCheek: q.blush, ParamBrowLAngle: q.tilt, ParamBrowRAngle: q.tilt, ParamBodyAngleY: q.lean * LEAN_DEG,
      ParamEyeLSmile: q.smile, ParamEyeRSmile: q.smile, ParamBrowLForm: q.browForm, ParamBrowRForm: q.browForm, ParamTear: q.tear
    }
  }

  private frame(f: Live2dFrame, dtRaw: number): Record<string, number> {
    const dt = clamp(dtRaw, 0, 0.05)
    const g = this.rig.gains
    const s = f.inputs
    const t = (this.t += dt)
    const asleep = s.state === 'sleeping' || s.pose === 'sleep' || s.pose === 'laydown_sleep'

    const toFloor = s.pose === 'laydown' || s.pose === 'laydown_sleep'
    this.lying = clamp(this.lying + (toFloor ? dt : -dt) / LIE_S, 0, 1)
    if (s.pose !== this.poseKey) {
      this.poseKey = s.pose
      this.poseT = 0
    } else this.poseT += dt
    if (this.rig.arms) this.show = poseShow(s.pose, this.poseT, !!f.calm)
    const pf = { ...this.show.face, ...(this.rig.arms && !f.calm && this.lying > 0 && this.lying < 1 ? lieFace(this.lie, !toFloor) : {}) }

    // The walk fades in and out; the legs keep stepping while it fades, then the stride restarts from the stance.
    if (f.walk > 0) this.walkRate = f.walk
    this.walkW = ease(this.walkW, f.walk > 0 ? 1 : 0, FADE_RATE, dt)
    if (f.walk <= 0 && this.walkW < 0.01) this.walkW = 0
    this.stride = this.walkW > 0 ? (this.stride + dt * this.walkRate * STRIDE_HZ * 2 * Math.PI) % (2 * Math.PI) : 0
    this.runW = ease(this.runW, this.walkRate > 1 ? 1 : 0, FADE_RATE, dt)
    this.sitW = ease(this.sitW, f.sit ? 1 : 0, FADE_RATE, dt)
    this.musicW = ease(this.musicW, f.sit === 'perch_music' ? 1 : 0, FADE_RATE, dt)

    // Head and eyes follow the look vector (the canvas is mirrored when facing left; lookY is positive downward).
    // Eyes lead, then the head, then the body, each a damped spring.
    const lookTX = asleep ? 0 : clamp(s.lookX, -1, 1) * s.facing
    const lookTY = asleep ? -g.droop : -clamp(s.lookY, -1, 1)
    const dx = lookTX - this.headX.x
    const dy = lookTY - this.headY.x
    const ex = this.eyeX.step(lookTX, dt)
    const ey = this.eyeY.step(lookTY, dt)
    const hx = this.headX.step(lookTX, dt)
    const hy = this.headY.step(lookTY, dt)
    const bx = this.bodyX.step(lookTX, dt)
    this.doze += ((asleep ? 1 : 0) - this.doze) * (1 - Math.exp(-dt * 4))
    // Uneven breathing: the speed and the depth drift, and the inhale is quicker than the exhale.
    const breathRate = (asleep ? SLEEP_BREATH_RATE : BREATH_RATE) * (1 + 0.3 * noise(t * 0.4, 1))
    this.breath = (this.breath + dt * breathRate) % (2 * Math.PI)
    const breath = skewedBreath(this.breath) * (0.85 + 0.15 * noise(t * 0.3, 2))
    const lx = hx
    const ly = hy

    // Hair and coat lag behind head turns and window drags.
    // Capped where the push saturates, so a long drag does not stay stored after it ends.
    this.dragX = clamp(this.dragX + f.dragX * s.facing, -DRAG_MAX, DRAG_MAX)
    this.dragY = clamp(this.dragY + f.dragY, -DRAG_MAX, DRAG_MAX)
    const turn = (f.face?.headX ?? 0) - this.face.headX + ((f.face?.headZ ?? 0) - this.face.headZ) * 0.5
    const push = clamp(-dx * 1.2 - turn * 1.5 - this.dragX * 0.04, -1.5, 1.5)
    const lift = clamp(this.dragY * 0.04, -1.5, 1.5)
    this.dragX *= Math.exp(-dt * 8)
    this.dragY *= Math.exp(-dt * 8)

    // Blink (the only place that schedules one): on the trigger counter, at random (sometimes twice in a row)
    // and on a large gaze shift. It snaps (a half-closed blend looks ghosted).
    this.nextBlink -= dt
    const gaze = Math.hypot(clamp(s.lookX, -1, 1) * s.facing - this.gazeX, clamp(s.lookY, -1, 1) - this.gazeY)
    this.gazeX = clamp(s.lookX, -1, 1) * s.facing
    this.gazeY = clamp(s.lookY, -1, 1)
    const triggered = this.seenBlink !== null && s.blink !== this.seenBlink
    const bigShift = this.blinkFor <= 0 && !asleep && gaze > GAZE_BLINK
    if (triggered || bigShift || this.nextBlink <= 0) {
      this.blinkFor = 0
      this.startBlink()
      if (triggered || bigShift) this.nextBlink = Math.max(this.nextBlink, 1.5)
      else this.nextBlink = this.rand() < DOUBLE_BLINK ? 0.3 : 2 + this.rand() * 4
    }
    this.seenBlink = s.blink
    // Micro-gestures only while standing idle and not in calm mode; reactions cut in.
    const standing = f.walk <= 0 && !f.sit && this.lying === 0
    const idle = !asleep && standing && !s.isTalking && !f.face && s.state === 'idle'
    if (f.calm || asleep || !standing || f.face) this.gestures.cancel()
    if (f.calm || asleep || !standing) this.dragged = false
    if (!f.calm && !asleep) {
      if (this.wasAsleep && standing) this.gestures.react('wake')
      if (standing) {
        const mag = Math.hypot(this.dragX, this.dragY)
        if (mag > 15) {
          this.dragged = true
          this.dragLand = this.dragY > Math.abs(this.dragX)
        } else if (this.dragged && mag < 3) {
          this.dragged = false
          this.gestures.react(this.dragLand ? 'land' : 'release')
        }
      }
    }
    this.wasAsleep = asleep
    this.micro = f.calm || asleep ? NO_MICRO : this.gestures.step(dt, idle)
    if (this.micro.blink) {
      this.startBlink()
      this.nextBlink = Math.max(this.nextBlink, 1.5)
    }
    this.microSmile += (this.micro.smile - this.microSmile) * (1 - Math.exp(-dt * 6))
    const shut = asleep || f.face?.shut || pf.shut
    const open = shut ? 0 : this.blinkFor <= 0 ? 1 : this.rig.deform ? softBlinkOpen(this.blinkFor) : 0
    this.blinkFor = Math.max(0, this.blinkFor - dt)

    // A poke opens the mouth for a moment and brings a smile for a few seconds, and one of three reactions.
    if (this.seenPoke !== null && s.poke !== this.seenPoke) {
      this.smile = 1
      this.mouth = 1
      if (!f.calm && !asleep && standing) this.gestures.react(POKE_REACTIONS[Math.floor(this.rand() * POKE_REACTIONS.length) % POKE_REACTIONS.length])
    }
    this.seenPoke = s.poke
    this.smile = Math.max(0, this.smile - dt / 4)
    this.mouth = Math.max(0, this.mouth - dt * 2)
    const speakTo = s.isTalking ? (VISEME_OPEN[s.visemeIndex] ?? 0) : 0
    this.talkOpen = ease(this.talkOpen, speakTo, speakTo > this.talkOpen ? MOUTH_ATTACK : MOUTH_RELEASE, dt)
    this.talkForm = ease(this.talkForm, s.isTalking ? (VISEME_FORM[s.visemeIndex] ?? 0) : 0, MOUTH_ATTACK, dt)
    const speak = this.talkOpen

    // Mood eases in, so state changes do not snap the face.
    const happy = s.state === 'happy' || s.emotion === 'happy'
    const down = s.state === 'sad' || s.state === 'worried' || s.emotion === 'sad' || s.emotion === 'worried'
    const moodTo = happy ? 1 : down && this.rig.deform ? -0.7 : Math.min(1, Math.max(this.smile * 3, this.microSmile))
    const browTo = moodTo > 0 ? moodTo * 0.8 : down ? -0.8 : s.state === 'thinking' ? 0.4 : 0
    const km = 1 - Math.exp(-dt * 8)
    this.mood += (moodTo - this.mood) * km
    this.brow += (browTo - this.brow) * km
    this.think = ease(this.think, s.state === 'thinking' ? 1 : 0, THINK_RATE, dt)
    // An arm swap, so it is on or off and crossfades fast like the thinking arm; calm mode scales it below the threshold.
    this.waveL = ease(this.waveL, (f.face?.waveL ?? pf.waveL ?? 0) > 0.5 ? 1 : 0, THINK_RATE, dt)
    this.waveR = ease(this.waveR, (f.face?.waveR ?? pf.waveR ?? 0) > 0.5 ? 1 : 0, THINK_RATE, dt)
    this.pointL = ease(this.pointL, (pf.pointL ?? 0) > 0.5 ? 1 : 0, THINK_RATE, dt)
    this.stretch = ease(this.stretch, (pf.stretch ?? 0) > 0.5 ? 1 : 0, THINK_RATE, dt)
    const xf = expressionFace(asleep ? null : s.expression, !!f.calm)
    const kf = 1 - Math.exp(-dt * FACE_RATE)
    const face = this.face
    for (const key of FACE_KEYS) face[key] += ((f.face?.[key] ?? 0) + (this.micro.face[key] ?? 0) + (pf[key] ?? 0) + (xf[key] ?? 0) - face[key]) * kf
    // A half-closed lid looks ghosted unless the eyelid deforms.
    const lids = this.rig.deform ? 1 - clamp(face.lid, 0, 1) : 1
    const brow = clamp(this.brow + face.brow + noise(t * 0.6, 3) * 0.15 + ly * 0.3, -1, 1)

    // Front hair bobs with nods (Shard) or swings with turns (the others' front locks).
    // Sitting: the legs swing lazily; with music one leg kicks out on every beat and the head dips with it.
    const mw = this.musicW
    const beat = Math.cos(t * BEAT_HZ * Math.PI)
    const idleSwing = Math.sin(t * IDLE_SWING_HZ * 2 * Math.PI) * IDLE_SWING
    const legSwing = idleSwing * this.sitW * (1 - mw) + beat * mw
    const nod = beat ** 4 * mw

    // Walking and running: the head sways once and nods twice per stride, the body leans and twists, the breath bounces.
    // Faded with the walk and off in calm mode; a run moves a bit more.
    const wk = f.calm ? 0 : this.walkW * (1 + this.runW * 0.5) * (1 - this.lie)
    const sa = Math.sin(this.stride)
    const ca = Math.cos(this.stride)
    const wScale = g.angleX / DEFAULT_GAINS.angleX
    const frontTo = this.rig.frontHair === 'nod' ? dy * 0.8 + lift + noise(t, 4) * 0.3 : push * 0.7 + noise(t, 4) * 0.2
    return {
      // Swing is -1..1 (which leg is forward); step lifts the leg on its way forward. Models without legs ignore both.
      ParamWalk: Math.sin(this.stride) * (this.rig.walk + (this.rig.run - this.rig.walk) * this.runW) * this.walkW,
      ParamStep: Math.cos(this.stride) * this.walkW,
      ParamLegSwing: legSwing,
      // A mood stays within the angles the rig was made for.
      ParamAngleX: clamp((lx + face.headX) * g.angleX, -g.angleX, g.angleX) + sa * WALK_HEAD_X * wk * wScale,
      ParamAngleY: addWithin(ly * g.angleY - nod * BEAT_NOD + this.doze * breath * SLEEP_NOD, face.headY * g.angleY, -g.dip, g.angleY) - Math.abs(Math.sin(this.stride * 2)) * WALK_NOD * wk * wScale,
      ParamAngleZ: addWithin(-lx * g.angleZ + (beat * BEAT_TILT * mw + noise(t * 0.7, 5) * g.sway * (1 - mw)), face.headZ * g.angleZ, -g.angleZ - g.sway, g.angleZ + g.sway) + sa * WALK_HEAD_Z * wk * wScale,
      ParamEyeBallX: clamp(ex * 0.7 + face.eyeX * 0.8, -1, 1),
      ParamEyeBallY: clamp(ey * 0.7 + face.eyeY * 0.8, -1, 1),
      ParamBreath: (breath + 1) / 2 + Math.abs(ca) * WALK_BOUNCE * wk,
      ParamBodyAngleZ: addWithin(bx * g.bodyZ + noise(t * 0.6, 6) * g.bodySway, face.bodyZ * g.bodyZ, -g.bodyZ - g.bodySway, g.bodyZ + g.bodySway) + sa * WALK_BODY_Z * wk * wScale,
      ParamBodyAngleX: ca * WALK_BODY_X * wk * wScale,
      ParamHairSide: this.side.step(push + noise(t, 7) * 0.3, dt),
      ParamHairFront: this.front.step(frontTo, dt) * (this.rig.physicsHair ? FRONT_BOB : 1),
      ParamHairBack: this.coat.step(push * 0.7 + noise(t * 0.8, 8) * 0.3, dt),
      ParamEyeLOpen: open * lids,
      ParamEyeROpen: open * lids,
      ParamMouthOpenY: Math.max(this.mouth, speak, face.mouth),
      ParamMouthForm: clamp(this.mood + this.talkForm * 0.5 + (this.rig.deform ? face.form : 0), -1, 1),
      ParamBrowLY: brow,
      ParamBrowRY: brow,
      // Volt's painted thinking arm; models without the parameter ignore it.
      ParamArmThinkL: this.think * (1 - Math.max(this.pointL, this.stretch)),
      ...(this.rig.arms ? this.armParams() : {})
    }
  }
}
