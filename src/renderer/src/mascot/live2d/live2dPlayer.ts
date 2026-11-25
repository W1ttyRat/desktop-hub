/**
 * Phase 40: one Live2D figure per character and window, shared by all mascot canvases of that window. Draws it into a
 * 2D canvas where the sprite would go and keeps a small alpha grid for the pixel hit-test.
 */
import { figureBox, Live2dMotion, placeFigure, windowDrag, type FigureBox, type Live2dCharacter } from '@shared/live2d'
import type { MascotInputs } from '@shared/mascot'
import { GROUND, MASCOT_ASPECT } from '@shared/rig'
import { SHARD_AXIS_FRAC, type BodyMotion } from '@shared/sprites'
import type { ModelView } from './loadModel'

export type Live2dStatus = 'idle' | 'loading' | 'ready' | 'failed'

/** Height (px) the neutral model is measured at, and the hit grid's size. */
const MEASURE_H = 400
const HIT_H = 60
const HIT_W = Math.ceil(HIT_H / MASCOT_ASPECT)
const HIT_EVERY_S = 0.2
/** Canvases drawn in the same display frame share one model step. */
const STEP_MIN_S = 0.004

interface Figure {
  status: Live2dStatus
  view: ModelView | null
  box: FigureBox | null
  motion: Live2dMotion
  last: number
  win: { x: number; y: number }
  params: Record<string, number>
  hit: Uint8ClampedArray | null
  hitAt: number
}
const figures = new Map<Live2dCharacter, Figure>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

export const live2dStatus = (c: Live2dCharacter): Live2dStatus => figures.get(c)?.status ?? 'idle'
export function subscribeLive2d(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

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
  console.warn('[mascot] Live2D is off, Illustrated is shown instead:', why)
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

function figure(char: Live2dCharacter): Figure {
  const known = figures.get(char)
  if (known) return known
  const f: Figure = {
    status: 'loading',
    view: null,
    box: null,
    motion: new Live2dMotion(char),
    last: 0,
    win: { x: window.screenX, y: window.screenY },
    params: {},
    hit: null,
    hitAt: 0
  }
  figures.set(char, f)
  void (async () => {
    try {
      const { loadModel } = await import('./loadModel')
      f.view = await loadModel(char, () => fail(f, 'WebGL context lost'))
      f.box = measure(f.view)
      f.status = 'ready'
      emit()
    } catch (e) {
      fail(f, e)
    }
  })()
  return f
}

export interface Live2dDraw {
  char: Live2dCharacter
  inputs: MascotInputs
  motion: BodyMotion
  /** Canvas size in CSS px. */
  width: number
  size: number
  dpr: number
  now: number
  /** A zap is running: the window teleports, which must not swing the hair. */
  jumping: boolean
}

/** The last Live2D frame drawn; null when a strip was drawn instead. */
let lastDraw: { f: Figure; d: Live2dDraw } | null = null
let hitCtx: CanvasRenderingContext2D | null = null

/** Draws the figure. False = draw the fallback strip instead. While the model loads nothing is drawn. */
export function drawLive2d(ctx: CanvasRenderingContext2D, d: Live2dDraw): boolean {
  const f = figure(d.char)
  if (f.status === 'failed') return false
  lastDraw = null
  if (!f.view || !f.box) return true
  try {
    const v = f.view
    const w = Math.ceil(d.width * d.dpr)
    const h = Math.ceil(d.size * d.dpr)
    // The canvas only grows, so differently sized mascots in one window do not resize it every frame.
    if (v.canvas.width < w || v.canvas.height < h) v.resize(Math.max(w, v.canvas.width), Math.max(h, v.canvas.height))
    const dt = d.now - f.last
    if (dt >= STEP_MIN_S) {
      const x = window.screenX
      const y = window.screenY
      f.params = f.motion.step({ inputs: d.inputs, ...windowDrag(f.win, { x, y }, dt, d.jumping) }, dt)
      f.win = { x, y }
      f.last = d.now
    }
    v.render(f.params, placeFigure(f.box, w, h), Math.min(50, dt * 1000))
    const m = d.motion
    const fx = d.width * SHARD_AXIS_FRAC
    const fy = d.size * GROUND
    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.translate(fx + m.dx * d.size, fy + m.dy * d.size)
    ctx.rotate(m.rot)
    ctx.scale(m.sx, m.sy)
    ctx.translate(-fx, -fy)
    ctx.drawImage(v.canvas, 0, 0, w, h, 0, 0, d.width, d.size)
    ctx.restore()
    if (!f.hit || d.now - f.hitAt > HIT_EVERY_S) {
      f.hitAt = d.now
      hitCtx ??= context(HIT_W, HIT_H)
      hitCtx.clearRect(0, 0, HIT_W, HIT_H)
      hitCtx.drawImage(v.canvas, 0, 0, w, h, 0, 0, HIT_W, HIT_H)
      f.hit = hitCtx.getImageData(0, 0, HIT_W, HIT_H).data
    }
    lastDraw = { f, d }
    return true
  } catch (e) {
    fail(f, e)
    return false
  }
}

/** A strip frame is drawn instead: the sprite hit-test answers again. */
export function clearLive2dHit(): void {
  lastDraw = null
}

/** Is canvas point (x, y) over the last drawn Live2D figure? Null = Live2D is not what was drawn. */
export function live2dHit(x: number, y: number): boolean | null {
  const hit = lastDraw?.f.hit
  if (!lastDraw || !hit) return null
  const { d } = lastDraw
  const m = d.motion
  // Undo the body motion (it turns and scales about the feet).
  const fx = d.width * SHARD_AXIS_FRAC
  const fy = d.size * GROUND
  const ox = x - fx - m.dx * d.size
  const oy = y - fy - m.dy * d.size
  const c = Math.cos(m.rot)
  const s = Math.sin(m.rot)
  const px = (ox * c + oy * s) / m.sx + fx
  const py = (oy * c - ox * s) / m.sy + fy
  const gx = Math.floor((px / d.width) * HIT_W)
  const gy = Math.floor((py / d.size) * HIT_H)
  if (gx < 0 || gy < 0 || gx >= HIT_W || gy >= HIT_H) return false
  return hit[(gy * HIT_W + gx) * 4 + 3] > 40
}
