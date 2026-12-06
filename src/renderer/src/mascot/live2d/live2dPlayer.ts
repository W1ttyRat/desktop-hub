/**
 * Phase 40: one Live2D figure per model and window, shared by all mascot canvases of that window. Draws it into a
 * 2D canvas where the sprite would go and keeps a small alpha grid for the pixel hit-test. Phases 42-43: a character can
 * have more than one model (standing, walking, seated); they share one motion state.
 */
import {
  addMotion,
  extraModels,
  figureBox,
  hasHalo,
  isSeatedModel,
  lieMotion,
  Live2dMotion,
  modelFor,
  placeModel,
  strideMotion,
  windowDrag,
  type FigureBox,
  type Live2dCharacter,
  type Live2dModelId
} from '@shared/mascot/live2d'
import type { MascotInputs } from '@shared/mascot/mascot'
import type { FxSpot, MoodFace } from '@shared/mascot/mood'
import { CANVAS_BLEED, GROUND, MASCOT_ASPECT } from '@shared/mascot/rig'
import { SHARD_AXIS_FRAC, type BodyMotion, type ClipName } from '@shared/mascot/sprites'
import { onPackRemoved, parameterMap } from '../packs'
import type { FigureAnchor } from '../signaturePaint'
import type { ModelView } from './loadModel'

export type Live2dStatus = 'idle' | 'loading' | 'ready' | 'failed'

/** Height (px) the neutral model is measured at, and the hit grid's size. */
const MEASURE_H = 400
const HIT_H = 60
/** The grid covers the whole canvas, side bleed included. */
const HIT_W = Math.ceil((HIT_H / MASCOT_ASPECT) * (1 + 2 * CANVAS_BLEED))
const HIT_EVERY_S = 0.2
/** Canvases drawn in the same display frame share one model step. */
const STEP_MIN_S = 0.004

interface Figure {
  status: Live2dStatus
  view: ModelView | null
  box: FigureBox | null
  /** The halo's art mesh (it floats above everything else), for a character that has one. */
  halo: number | null
  hit: Uint8ClampedArray | null
  hitAt: number
}
/** Moving state of one character, shared by its models so gaze, springs and blink carry over a model swap. */
interface Actor {
  generation: number
  motion: Live2dMotion
  last: number
  win: { x: number; y: number }
  params: Record<string, number>
}
const figures = new Map<Live2dModelId, Figure>()
const actors = new WeakMap<object, Map<Live2dCharacter, Actor>>()
const listeners = new Set<() => void>()
const SHARED = {}
const emit = (): void => listeners.forEach((l) => l())

/** Status of the standing model: the one whose failure means the style is off. */
export const live2dStatus = (c: Live2dCharacter): Live2dStatus => figures.get(c)?.status ?? 'idle'
export function subscribeLive2d(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Is the clip's own model loaded? Asking starts the load, also while a strip is drawn in its place. */
export function live2dClipReady(c: Live2dCharacter, clip: ClipName): boolean {
  return figure(modelFor(c, clip), c).status === 'ready'
}

/** Body motion of a seated model: none, so the seat stays on the edge (the beat is in its parameters). */
const STILL: BodyMotion = { dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 }

function context(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no 2d context')
  return ctx
}

function fail(f: Figure, why: unknown): void {
  if (f.status === 'failed') return
  console.warn('[mascot] a Live2D model is off, its fallback is shown instead:', why)
  f.status = 'failed'
  const v = f.view
  f.view = null
  try {
    v?.destroy()
  } catch {
    /* a lost context may refuse */
  }
  emit()
}

function measure(v: ModelView): FigureBox {
  const s = MEASURE_H / v.modelH
  const w = Math.ceil(v.modelW * s)
  v.resize(w, MEASURE_H)
  v.render({}, { scale: s, x: 0, y: 0 }, 1)
  const ctx = context(w, MEASURE_H)
  ctx.drawImage(v.canvas, 0, 0, w, MEASURE_H)
  const b = figureBox(ctx.getImageData(0, 0, w, MEASURE_H).data, w, MEASURE_H)
  if (!b) throw new Error('the model drew nothing')
  return { left: b.left / s, right: b.right / s, top: b.top / s, bottom: b.bottom / s, feetX: b.feetX / s }
}

/** Returns the model's figure, starting the load on first use. */
function figure(id: Live2dModelId, char: Live2dCharacter): Figure {
  const known = figures.get(id)
  if (known) return known
  const f: Figure = { status: 'loading', view: null, box: null, halo: null, hit: null, hitAt: 0 }
  figures.set(id, f)
  void (async () => {
    try {
      const { loadModel } = await import('./loadModel')
      const view = await loadModel(id, () => fail(f, 'WebGL context lost'))
      // Its pack was removed while it loaded.
      if (figures.get(id) !== f) return view.destroy()
      f.view = view
      f.box = measure(f.view)
      // Asked right after the neutral measuring frame. Every model of a character with a halo has it.
      if (hasHalo(char)) f.halo = f.view.topPart()
      f.status = 'ready'
      emit()
    } catch (e) {
      fail(f, e)
    }
  })()
  return f
}

/** The moving state per character is made anew too, so a pack imported again moves by its new rig. */
let generation = 0

onPackRemoved((pack) => {
  for (const [id, f] of figures) {
    if (id !== pack && !id.startsWith(`${pack}#`)) continue
    figures.delete(id)
    if (lastDraw?.f === f) lastDraw = null
    try {
      f.view?.destroy()
    } catch {
      /* a lost context may refuse */
    }
  }
  generation++
})

function actor(owner: object, char: Live2dCharacter): Actor {
  let byChar = actors.get(owner)
  if (!byChar) actors.set(owner, (byChar = new Map()))
  let a = byChar.get(char)
  if (!a || a.generation !== generation) {
    a = { generation, motion: new Live2dMotion(char), last: 0, win: { x: window.screenX, y: window.screenY }, params: {} }
    byChar.set(char, a)
  }
  return a
}

export interface Live2dDraw {
  char: Live2dCharacter
  /** Canvases with the same owner (an inputs controller) share the moving state; others must not pull it their way. */
  owner?: object
  inputs: MascotInputs
  clip: ClipName
  /** The clip's playback rate (running is a faster walk). */
  rate: number
  /** Body motion of the clip, for a model that cannot make the movement itself. */
  motion: BodyMotion
  /** Phase 64: what the playing mood adds to the face and head. */
  face?: MoodFace
  /** Calm mode: no micro-gestures. */
  calm?: boolean
  /** Canvas size in CSS px. */
  width: number
  /** Extra canvas on each side of `width`, so hair that swings past the figure box is not cut. */
  bleed: number
  size: number
  dpr: number
  now: number
  /** A zap is running: the window teleports, which must not swing the hair. */
  jumping: boolean
}

/** Phase 65: where the last drawn figure is, for effects. */
let lastAnchor: FigureAnchor | null = null
export const live2dAnchor = (): FigureAnchor | null => lastAnchor

/** Effects of the pose last drawn (sparkles of arriving and leaving). */
let lastFx: FxSpot[] = []
export const live2dFx = (): FxSpot[] => lastFx

/** The last Live2D frame drawn, with the body motion it used; null when a strip was drawn instead. */
let lastDraw: { f: Figure; d: Live2dDraw; m: BodyMotion } | null = null
let hitCtx: CanvasRenderingContext2D | null = null

/** What `drawLive2d` did: the model it drew, 'loading' (nothing yet) or null (draw the fallback strip instead). */
export type Live2dDrawn = Live2dModelId | 'loading' | null

/** Draws the figure. While the standing model loads nothing is drawn; a clip's own model falls back to it. */
export function drawLive2d(ctx: CanvasRenderingContext2D, d: Live2dDraw): Live2dDrawn {
  const base = figure(d.char, d.char)
  if (base.status === 'failed') return null
  lastDraw = null
  lastFx = []
  if (!base.view) return 'loading'
  // Load the other models early, so the first step or sitting down does not wait for them.
  extraModels(d.char).forEach((id) => figure(id, d.char))
  const wanted = modelFor(d.char, d.clip)
  const ownFigure = wanted === d.char ? null : figure(wanted, d.char)
  const own = ownFigure?.status === 'ready'
  const f = ownFigure && own ? ownFigure : base
  if (!f.view || !f.box) return 'loading'
  try {
    const v = f.view
    const w = Math.ceil(d.width * d.dpr)
    const pad = Math.round(d.bleed * d.dpr)
    const full = w + 2 * pad
    const h = Math.ceil(d.size * d.dpr)
    // The canvas only grows, so differently sized mascots in one window do not resize it every frame.
    if (v.canvas.width < full || v.canvas.height < h) v.resize(Math.max(full, v.canvas.width), Math.max(h, v.canvas.height))
    const a = actor(d.owner ?? SHARED, d.char)
    const id = own ? wanted : d.char
    const dt = d.now - a.last
    if (dt >= STEP_MIN_S) {
      const x = window.screenX
      const y = window.screenY
      const walk = d.clip === 'walk' ? d.rate : 0
      // Only a seated model gets the seated motion; a standing one in a perch clip would go past its rig's angles.
      const sit = isSeatedModel(id) && (d.clip === 'perch' || d.clip === 'perch_music') ? d.clip : undefined
      a.params = a.motion.step({ inputs: d.inputs, face: d.face, calm: d.calm, walk, sit, ...windowDrag(a.win, { x, y }, dt, d.jumping) }, dt)
      a.win = { x, y }
      a.last = d.now
    }
    const at = placeModel(id, f.box, w, h)
    // Placed in the figure box, then shifted right by the bleed.
    const map = parameterMap(d.char)
    const params = map ? Object.fromEntries(Object.entries(a.params).map(([k, value]) => [map[k] ?? k, value])) : a.params
    v.render(params, { ...at, x: at.x + pad }, Math.min(50, dt * 1000))
    // A model with moving legs only bobs; the standing model keeps the clip's whole-body walk motion.
    const upright = isSeatedModel(id) ? STILL : own && d.clip === 'walk' ? strideMotion(a.motion.stride) : addMotion(a.motion.poseBody.motion ?? d.motion, a.motion.microBody)
    const fx = d.width * SHARD_AXIS_FRAC
    const fy = d.size * GROUND
    const css = (at.scale * d.size) / h
    const span = { left: (f.box.feetX - f.box.left) * css, right: (f.box.right - f.box.feetX) * css, height: (f.box.bottom - f.box.top) * css }
    const lie = isSeatedModel(id) ? 0 : a.motion.lie
    const m = addMotion(lieMotion(lie, span, d.width, d.size, fx), upright)
    if (!f.hit || d.now - f.hitAt > HIT_EVERY_S) {
      f.hitAt = d.now
      hitCtx ??= context(HIT_W, HIT_H)
      hitCtx.clearRect(0, 0, HIT_W, HIT_H)
      hitCtx.drawImage(v.canvas, 0, 0, full, h, 0, 0, HIT_W, HIT_H)
      f.hit = hitCtx.getImageData(0, 0, HIT_W, HIT_H).data
    }
    ctx.save()
    try {
      ctx.imageSmoothingEnabled = true
      ctx.translate(fx + m.dx * d.size, fy + m.dy * d.size)
      ctx.rotate(m.rot)
      ctx.scale(m.sx, m.sy)
      ctx.translate(-fx, -fy)
      ctx.globalAlpha *= a.motion.poseBody.alpha
      ctx.drawImage(v.canvas, 0, 0, full, h, -d.bleed, 0, d.width + 2 * d.bleed, d.size)
    } finally {
      ctx.restore()
    }
    lastDraw = { f, d, m }
    lastFx = a.motion.poseBody.fx
    // Model px to canvas CSS px, as the picture is drawn above.
    const cssX = (x: number): number => -d.bleed + ((at.x + pad + x * at.scale) * (d.width + 2 * d.bleed)) / full
    const cssY = (y: number): number => ((at.y + y * at.scale) * d.size) / h
    let halo: FigureAnchor['halo']
    if (f.halo !== null) {
      const b = v.partBounds(f.halo)
      halo = { x: cssX((b.left + b.right) / 2), y: cssY((b.top + b.bottom) / 2), rx: (cssX(b.right) - cssX(b.left)) / 2, ry: (cssY(b.bottom) - cssY(b.top)) / 2 }
    }
    lastAnchor = { x: fx, headX: fx, top: cssY(f.box.top), bottom: cssY(f.box.bottom), halo, motion: m, pivotY: fy, size: d.size, lie }
    return id
  } catch (e) {
    fail(f, e)
    if (f === base) return null
    // A broken walking or seated model leaves the standing one, drawn at once with its own motion step.
    actor(d.owner ?? SHARED, d.char).last = 0
    return drawLive2d(ctx, d)
  }
}

/** A strip frame is drawn instead: the sprite hit-test answers again. */
export function clearLive2dHit(): void {
  lastDraw = null
  lastFx = []
}

/** Is canvas point (x, y) over the last drawn Live2D figure? Null = Live2D is not what was drawn. */
export function live2dHit(x: number, y: number): boolean | null {
  const hit = lastDraw?.f.hit
  if (!lastDraw || !hit) return null
  const { d, m } = lastDraw
  // Undo the body motion (it turns and scales about the feet).
  const fx = d.width * SHARD_AXIS_FRAC
  const fy = d.size * GROUND
  const ox = x - fx - m.dx * d.size
  const oy = y - fy - m.dy * d.size
  const c = Math.cos(m.rot)
  const s = Math.sin(m.rot)
  const px = (ox * c + oy * s) / m.sx + fx
  const py = (oy * c - ox * s) / m.sy + fy
  const gx = Math.floor(((px + d.bleed) / (d.width + 2 * d.bleed)) * HIT_W)
  const gy = Math.floor((py / d.size) * HIT_H)
  if (gx < 0 || gy < 0 || gx >= HIT_W || gy >= HIT_H) return false
  return hit[(gy * HIT_W + gx) * 4 + 3] > 40
}
