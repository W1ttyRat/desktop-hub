/**
 * Phase 33: the redrawn Shard (soft anime proportions: big head, cat-eyes with diamond irises, cyan blade-shard hair,
 * pale face, dark high-collar suit with one diagonal primary panel, magenta collar). Used only by the bake script
 * (`scripts/bake-mascot.ts`), which renders it into the sprite strips. No DOM imports, no randomness, no clock: the same
 * input always gives the same pixels. Relative imports only (the script runs outside the Vite aliases).
 *
 * Colours are fixed KEY colours (primary / secondary / glow) so the player can recolour per theme. A second pass
 * (`mode: 'mask'`) draws the same shapes as flat R/G/B coverage for the tint masks.
 */
import { BONES, GROUND, HIP_X, hipHeight, solveLegs, solveLimb, type Rig } from '../../../../shared/rig'
import { KEY } from '../../../../shared/recolor'
import type { Expression, FaceAnchor } from '../../../../shared/sprites'

/** The slice of the 2D context the drawing uses (satisfied by the DOM and @napi-rs/canvas contexts). */
export interface Ctx2D {
  save(): void
  restore(): void
  translate(x: number, y: number): void
  rotate(a: number): void
  scale(x: number, y: number): void
  beginPath(): void
  closePath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean): void
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number): void
  rect(x: number, y: number, w: number, h: number): void
  fill(): void
  stroke(): void
  clip(): void
  fillRect(x: number, y: number, w: number, h: number): void
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  lineCap: 'butt' | 'round' | 'square'
  lineJoin: 'bevel' | 'round' | 'miter'
  globalAlpha: number
}

export type DrawMode = 'art' | 'mask'

type Pt = [number, number]

const hex = (c: { r: number; g: number; b: number }): string => `rgb(${c.r},${c.g},${c.b})`

interface Colors {
  primary: string
  secondary: string
  glow: string
  ink: string
  suit: string
  skin: string
  skinShade: string
  white: string
}
const ART: Colors = {
  primary: hex(KEY.primary),
  secondary: hex(KEY.secondary),
  glow: hex(KEY.glow),
  ink: '#0c0a14',
  suit: '#221d33',
  skin: '#ece8f7',
  skinShade: '#c6c0da',
  white: '#ffffff'
}
const MASK: Colors = { primary: '#f00', secondary: '#0f0', glow: '#00f', ink: '#000', suit: '#000', skin: '#000', skinShade: '#000', white: '#000' }

/** Figure scale: `UNIT` px per rig unit u in a cell `w` wide (cell 248 -> 65.7 px). */
export const UNIT_FRAC = 0.23
/** Head scale: face-local units are `HEAD * u`. */
const HEAD = 1.35
/** Cell fraction of the figure's axis. */
export const AXIS_FRAC = 0.46

/** What to draw. All angles in radians, `look`-free (blink and mouth are overlays). */
export interface ShardPose {
  rig: Rig
  expression: Expression
  /** Extra head tilt on top of the rig's. */
  tilt: number
  /** Hair sway -1..1. */
  sway: number
  /** Sleep: z glyph phase 0..1 (undefined = none). */
  z?: number
}

export interface ShardRender {
  face: FaceAnchor
  /** Face-local px per face unit (for overlays). */
  fu: number
}

interface FaceLook {
  eyeKind: 'open' | 'happy' | 'sleep'
  open: number
  iris: [number, number, number]
  brow: number
  browRaise: number
  mouth: 'line' | 'grin' | 'o' | 'frown'
  tear?: boolean
  fin?: boolean
}
const FACES: Record<Expression, FaceLook> = {
  open: { eyeKind: 'open', open: 1, iris: [0, 0, 1], brow: 0, browRaise: 0, mouth: 'line' },
  happy: { eyeKind: 'happy', open: 1, iris: [0, 0, 1], brow: 0, browRaise: 0.02, mouth: 'grin' },
  worried: { eyeKind: 'open', open: 0.92, iris: [0, 0.02, 1], brow: 1, browRaise: 0.02, mouth: 'frown' },
  sad: { eyeKind: 'open', open: 0.68, iris: [0, 0.05, 0.95], brow: 1, browRaise: 0, mouth: 'frown', tear: true },
  sleep: { eyeKind: 'sleep', open: 0, iris: [0, 0, 1], brow: 0, browRaise: 0, mouth: 'line' },
  think: { eyeKind: 'open', open: 1, iris: [0.04, -0.07, 1], brow: -1, browRaise: 0, mouth: 'line', fin: true },
  surprised: { eyeKind: 'open', open: 1.12, iris: [0, 0, 0.8], brow: 0, browRaise: 0.1, mouth: 'o' }
}
export const expressionLook = (e: Expression): FaceLook => FACES[e]

function pathPts(ctx: Ctx2D, pts: Pt[], round: boolean): void {
  ctx.beginPath()
  if (!round) {
    ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.closePath()
    return
  }
  const n = pts.length
  const mid = (i: number): Pt => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2]
  const m0 = mid(n - 1)
  ctx.moveTo(m0[0], m0[1])
  for (let i = 0; i < n; i++) {
    const m = mid(i)
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1])
  }
  ctx.closePath()
}

/** Path of a tapered capsule from `a` (radius ra) to `b` (radius rb). */
function capsulePath(ctx: Ctx2D, a: Pt, ra: number, b: Pt, rb: number): void {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const th = Math.atan2(dy, dx)
  const beta = Math.asin(Math.max(-0.99, Math.min(0.99, (ra - rb) / len)))
  ctx.beginPath()
  ctx.arc(a[0], a[1], ra, th + Math.PI / 2 - beta, th + (3 * Math.PI) / 2 + beta)
  ctx.arc(b[0], b[1], rb, th - Math.PI / 2 + beta, th + Math.PI / 2 - beta)
  ctx.closePath()
}

export class Painter {
  c: Colors
  constructor(
    readonly ctx: Ctx2D,
    readonly mode: DrawMode,
    /** Line weight multiplier (the Pixel style needs heavier lines at a quarter size). */
    readonly bold: number,
    readonly u: number
  ) {
    this.c = mode === 'art' ? ART : MASK
  }
  get edge(): number {
    return this.u * 0.05 * this.bold
  }
  get inner(): number {
    return this.u * 0.028 * this.bold
  }
  /** Fill the current path, shade its lower-right (art only), then ink its edge. */
  finish(fill: string, shade?: { cx: number; cy: number; r: number; a?: number }, edge = this.edge): void {
    const ctx = this.ctx
    ctx.fillStyle = fill
    ctx.fill()
    if (shade && this.mode === 'art') {
      ctx.save()
      ctx.clip()
      ctx.translate(shade.cx, shade.cy)
      ctx.rotate(Math.atan2(0.8, 0.6))
      ctx.globalAlpha = shade.a ?? 0.26
      ctx.fillStyle = '#000'
      ctx.fillRect(shade.r * 0.12, -shade.r * 4, shade.r * 4, shade.r * 8)
      ctx.restore()
    }
    if (edge > 0) {
      ctx.strokeStyle = this.c.ink
      ctx.lineWidth = edge
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
  }
  poly(pts: Pt[], fill: string, round = false, shade?: { cx: number; cy: number; r: number; a?: number }, edge = this.edge): void {
    pathPts(this.ctx, pts, round)
    this.finish(fill, shade, edge)
  }
  capsule(a: Pt, ra: number, b: Pt, rb: number, fill: string, edge = this.edge): void {
    capsulePath(this.ctx, a, ra, b, rb)
    this.finish(fill, { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: Math.max(ra, rb) }, edge)
  }
  /** A thin rim-light stroke in the glow key along the lit-away (right) edge. */
  rim(a: Pt, b: Pt, w = this.inner): void {
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = this.c.glow
    ctx.globalAlpha = 0.6
    ctx.lineWidth = w
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.restore()
  }
}

/** The face contour in face units (origin = face centre, y down, +x right of the face). */
const FACE_PTS: Pt[] = [[-0.5, -0.12], [-0.47, 0.2], [-0.22, 0.46], [0, 0.56], [0.22, 0.46], [0.47, 0.2], [0.5, -0.12], [0.4, -0.4], [0, -0.52], [-0.4, -0.4]]

/** Draws one eye (side -1 = the face's left, +1 = right) in face units; the caller has scaled to `fu`. */
function drawEye(p: Painter, side: -1 | 1, look: FaceLook, open: number, fu: number): void {
  const ctx = p.ctx
  const s = side
  const lw = (p.edge * 0.95) / fu
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (look.eyeKind === 'sleep' || open < 0.12) {
    // closed lid: a downward arc with a short flick
    ctx.beginPath()
    ctx.moveTo(s * 0.06, 0.06)
    ctx.quadraticCurveTo(s * 0.21, 0.15, s * 0.38, 0.05)
    ctx.lineTo(s * 0.46, 0.0)
    ctx.strokeStyle = p.c.ink
    ctx.lineWidth = lw * 1.2
    ctx.stroke()
    ctx.restore()
    return
  }
  if (look.eyeKind === 'happy') {
    ctx.beginPath()
    ctx.moveTo(s * 0.06, 0.13)
    ctx.quadraticCurveTo(s * 0.21, -0.12, s * 0.38, 0.1)
    ctx.lineTo(s * 0.46, 0.04)
    ctx.strokeStyle = p.c.ink
    ctx.lineWidth = lw * 1.25
    ctx.stroke()
    ctx.restore()
    return
  }
  const k = Math.min(1.2, open)
  const top = 0.055 - 0.4 * k
  const bot = 0.055 + 0.32 * k
  const eyePath = (): void => {
    ctx.beginPath()
    ctx.moveTo(s * 0.05, 0.07)
    ctx.quadraticCurveTo(s * 0.21, top, s * 0.37, 0.04)
    ctx.quadraticCurveTo(s * 0.21, bot, s * 0.05, 0.07)
    ctx.closePath()
  }
  eyePath()
  ctx.fillStyle = p.c.white
  ctx.fill()
  ctx.save()
  eyePath()
  ctx.clip()
  const [ix, iy, isz] = look.iris
  const cx = s * 0.21 + s * ix
  const cy = 0.05 + iy
  const ry = 0.17 * isz * Math.min(1, 0.55 + k * 0.55)
  ctx.beginPath()
  ctx.ellipse(cx, cy, 0.115 * isz, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = p.c.primary
  ctx.fill()
  if (p.mode === 'art') {
    // darker upper iris, then the diamond pupil and a square glint
    ctx.globalAlpha = 0.32
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.ellipse(cx, cy - ry * 0.35, 0.115 * isz, ry * 0.7, 0, Math.PI, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.beginPath()
  ctx.moveTo(cx, cy - ry * 0.62)
  ctx.lineTo(cx + 0.06 * isz, cy)
  ctx.lineTo(cx, cy + ry * 0.62)
  ctx.lineTo(cx - 0.06 * isz, cy)
  ctx.closePath()
  ctx.fillStyle = p.c.ink
  ctx.fill()
  ctx.fillStyle = p.c.white
  ctx.fillRect(cx - 0.085 * isz, cy - ry * 0.55, 0.045, 0.045)
  ctx.restore()
  // upper lash line with the outer flick, thin lower lid
  ctx.beginPath()
  ctx.moveTo(s * 0.03, 0.08)
  ctx.quadraticCurveTo(s * 0.21, top, s * 0.37, 0.04)
  ctx.lineTo(s * 0.47, -0.05)
  ctx.strokeStyle = p.c.ink
  ctx.lineWidth = lw * 1.5
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(s * 0.07, 0.085)
  ctx.quadraticCurveTo(s * 0.21, bot, s * 0.35, 0.05)
  ctx.lineWidth = lw * 0.7
  ctx.stroke()
  ctx.restore()
}

function drawBrows(p: Painter, look: FaceLook, fu: number): void {
  const ctx = p.ctx
  ctx.save()
  ctx.strokeStyle = p.c.ink
  ctx.lineCap = 'round'
  ctx.lineWidth = (p.inner * 1.1) / fu
  for (const s of [-1, 1] as const) {
    // worried (+1) lifts the inner end, thinking (-1) lifts the right brow only
    const lift = look.brow === 1 ? 0.08 : look.brow === -1 && s === 1 ? -0.05 : 0
    const y = -0.24 - look.browRaise
    ctx.beginPath()
    ctx.moveTo(s * 0.08, y - lift)
    ctx.lineTo(s * 0.36, y + (look.brow === 1 ? 0.04 : 0.0) + (look.brow === -1 && s === 1 ? -0.06 : 0))
    ctx.stroke()
  }
  ctx.restore()
}

/** The mouth in face units at (0, 0.36): resting shapes for body clips, and `open` (0..1) for the viseme overlay. */
export function drawMouth(p: Painter, kind: FaceLook['mouth'], open: number, fu: number): void {
  const ctx = p.ctx
  ctx.save()
  ctx.translate(0, 0.36)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = p.c.ink
  ctx.lineWidth = (p.inner * 1.15) / fu
  if (open > 0) {
    const w = 0.07 + 0.07 * open
    const h = 0.02 + 0.13 * open
    ctx.beginPath()
    ctx.ellipse(0, h * 0.4, w, h, 0, 0, Math.PI * 2)
    ctx.fillStyle = p.c.ink
    ctx.fill()
    if (open > 0.5 && p.mode === 'art') {
      ctx.beginPath()
      ctx.ellipse(0, h * 0.9, w * 0.55, h * 0.35, 0, 0, Math.PI * 2)
      ctx.fillStyle = '#d0407f'
      ctx.fill()
    } else if (open > 0.5) {
      ctx.beginPath()
      ctx.ellipse(0, h * 0.9, w * 0.55, h * 0.35, 0, 0, Math.PI * 2)
      ctx.fillStyle = p.c.secondary
      ctx.fill()
    }
  } else if (kind === 'grin') {
    ctx.beginPath()
    ctx.moveTo(-0.13, -0.02)
    ctx.quadraticCurveTo(0, 0.03, 0.13, -0.02)
    ctx.quadraticCurveTo(0.1, 0.17, 0, 0.17)
    ctx.quadraticCurveTo(-0.1, 0.17, -0.13, -0.02)
    ctx.closePath()
    ctx.fillStyle = p.c.ink
    ctx.fill()
    ctx.stroke()
  } else if (kind === 'o') {
    ctx.beginPath()
    ctx.ellipse(0, 0.05, 0.06, 0.08, 0, 0, Math.PI * 2)
    ctx.fillStyle = p.c.ink
    ctx.fill()
  } else if (kind === 'frown') {
    ctx.beginPath()
    ctx.moveTo(-0.08, 0.05)
    ctx.quadraticCurveTo(0, -0.01, 0.08, 0.05)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(-0.07, 0.01)
    ctx.lineTo(-0.01, 0.04)
    ctx.lineTo(0.07, 0.0)
    ctx.stroke()
  }
  ctx.restore()
}

/** Flat skin patch over a face region (face units), used by the overlays to cover the body clip's feature. */
function skinPatch(p: Painter, x0: number, y0: number, x1: number, y1: number): void {
  p.ctx.fillStyle = p.c.skin
  p.ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
}

/** Overlay patch regions in face units (shared by the body face, the overlays and their tests). */
export const PATCH = { eyes: { x0: -0.48, y0: -0.15, x1: 0.48, y1: 0.25 }, mouth: { x0: -0.26, y0: 0.2, x1: 0.26, y1: 0.55 } } as const

/** Eye overlay frame: skin patch + both eyes at openness `open` (+ a glitch ghost when `glitch`). Origin = face centre. */
export function drawEyeOverlay(ctx: Ctx2D, mode: DrawMode, u: number, bold: number, open: number, glitch: number): void {
  const p = new Painter(ctx, mode, bold, u)
  const fu = u * HEAD
  ctx.save()
  ctx.scale(fu, fu)
  skinPatch(p, PATCH.eyes.x0, PATCH.eyes.y0, PATCH.eyes.x1, PATCH.eyes.y1)
  const look: FaceLook = { ...FACES.open, open }
  if (glitch > 0) {
    ctx.save()
    ctx.translate(0.06 * glitch, 0)
    ctx.globalAlpha = 0.7
    for (const s of [-1, 1] as const) drawEyeGlow(p, s, open, fu)
    ctx.restore()
  }
  for (const s of [-1, 1] as const) drawEye(p, s, look, open, fu)
  ctx.restore()
}

/** A glow-key lash ghost for the glitched blink. */
function drawEyeGlow(p: Painter, s: -1 | 1, open: number, fu: number): void {
  const ctx = p.ctx
  ctx.save()
  ctx.strokeStyle = p.c.glow
  ctx.lineWidth = (p.edge * 1.2) / fu
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(s * 0.03, 0.08)
  ctx.quadraticCurveTo(s * 0.21, 0.055 - 0.4 * Math.max(0.05, open), s * 0.37, 0.04)
  ctx.lineTo(s * 0.47, -0.05)
  ctx.stroke()
  ctx.restore()
}

/** Mouth overlay frame for viseme `index` (0 = closed). Origin = face centre. */
export function drawMouthOverlay(ctx: Ctx2D, mode: DrawMode, u: number, bold: number, openness: number): void {
  const p = new Painter(ctx, mode, bold, u)
  const fu = u * HEAD
  ctx.save()
  ctx.scale(fu, fu)
  skinPatch(p, PATCH.mouth.x0, PATCH.mouth.y0, PATCH.mouth.x1, PATCH.mouth.y1)
  drawMouth(p, 'line', openness, fu)
  ctx.restore()
}

function drawFaceFeatures(p: Painter, look: FaceLook, fu: number): void {
  const ctx = p.ctx
  drawBrows(p, look, fu)
  for (const s of [-1, 1] as const) drawEye(p, s, look, look.open, fu)
  // nose tick
  ctx.save()
  ctx.strokeStyle = p.c.ink
  ctx.lineWidth = (p.inner * 0.8) / fu
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0.01, 0.24)
  ctx.lineTo(-0.01, 0.28)
  ctx.stroke()
  // cheek glyphs (secondary): two short ticks and a dot per cheek
  ctx.strokeStyle = p.c.secondary
  ctx.lineWidth = (p.inner * 0.9) / fu
  for (const s of [-1, 1] as const) {
    ctx.beginPath()
    ctx.moveTo(s * 0.37, 0.29)
    ctx.lineTo(s * 0.37, 0.4)
    ctx.moveTo(s * 0.37, 0.4)
    ctx.lineTo(s * 0.31, 0.43)
    ctx.stroke()
  }
  if (look.tear) {
    ctx.fillStyle = p.c.glow
    ctx.beginPath()
    ctx.ellipse(0.36, 0.3, 0.03, 0.05, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  drawMouth(p, look.mouth, 0, fu)
}

/** Hair shards in face units: back mass, crest blades, long left lock, fringe. `sway` -1..1 moves the tips. */
function drawHairBack(p: Painter, fu: number, sway: number): void {
  const k = 0.07 * sway
  const prim = p.c.primary
  // back mass
  p.poly([[-0.56, -0.1], [-0.62, -0.5], [-0.3, -0.78], [0.3, -0.8], [0.62, -0.5], [0.6, -0.05], [0.44, 0.1], [0, 0], [-0.44, 0.1]], prim, true, { cx: 0, cy: -0.3, r: 0.8, a: 0.42 }, p.edge / fu)
  // crest blades, swept up and to the right
  const blade = (a: Pt, b: Pt, tip: Pt, shade = 0.3): void => {
    p.poly([a, b, tip], prim, false, { cx: (a[0] + b[0] + tip[0]) / 3, cy: (a[1] + b[1] + tip[1]) / 3, r: 0.3, a: shade }, p.edge / fu)
  }
  blade([-0.05, -0.48], [0.5, -0.42], [0.2 + k * 1.4, -1.48 - 0.02 * sway])
  blade([0.18, -0.5], [0.62, -0.28], [0.98 + k * 1.8, -1.12])
  blade([-0.3, -0.52], [0.12, -0.5], [-0.28 + k * 0.9, -1.24])
  blade([0.4, -0.44], [0.6, -0.12], [1.06 + k * 2, -0.64])
}

function drawHairFront(p: Painter, fu: number, sway: number): void {
  const prim = p.c.primary
  const k = 0.07 * sway
  const e = p.edge / fu
  // long left lock down the side (long, tapering to a blade)
  p.poly([[-0.5, -0.36], [-0.34, -0.3], [-0.46 + k * 2.2, 1.18], [-0.66 + k * 1.2, 0.22]], prim, false, { cx: -0.5, cy: 0.4, r: 0.5, a: 0.32 }, e)
  // fringe shards across the forehead
  p.poly([[-0.48, -0.42], [-0.1, -0.52], [-0.3 + k * 0.3, -0.18]], prim, false, { cx: -0.3, cy: -0.4, r: 0.25, a: 0.3 }, e)
  p.poly([[-0.2, -0.52], [0.22, -0.52], [0.0 + k * 0.3, -0.2]], prim, false, { cx: 0, cy: -0.4, r: 0.25, a: 0.3 }, e)
  p.poly([[0.12, -0.52], [0.5, -0.4], [0.36 + k * 0.3, -0.16]], prim, false, { cx: 0.3, cy: -0.4, r: 0.25, a: 0.3 }, e)
  // thin rim light on the right edges of the crest
  p.rim([0.5, -0.42], [0.2 + k * 1.4, -1.48], p.inner / fu)
  p.rim([0.62, -0.28], [0.98 + k * 1.8, -1.12], p.inner / fu)
}

function drawZ(p: Painter, x: number, y: number, s: number, a: number): void {
  const ctx = p.ctx
  ctx.save()
  ctx.globalAlpha = a
  ctx.strokeStyle = p.c.glow
  ctx.lineWidth = p.inner * 1.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x - s, y - s)
  ctx.lineTo(x + s, y - s)
  ctx.lineTo(x - s, y + s)
  ctx.lineTo(x + s, y + s)
  ctx.stroke()
  ctx.restore()
}

/**
 * Draws the figure into a cell `w` x `h` px (full transparent cell; the caller clears). The soles stand on the
 * `GROUND` line, the torso axis at `AXIS_FRAC`. Returns where the face is, for the overlays.
 */
export function drawShard(ctx: Ctx2D, w: number, h: number, pose: ShardPose, mode: DrawMode = 'art', bold = 1): ShardRender {
  const u = w * UNIT_FRAC
  const p = new Painter(ctx, mode, bold, u)
  const C = p.c
  const rig = pose.rig
  const ax = w * AXIS_FRAC
  const ground = h * GROUND
  const hip: Pt = [ax, ground - (hipHeight(rig) + rig.lift) * u]
  const lean = rig.lean
  const up: Pt = [Math.sin(lean), -Math.cos(lean)]
  const right: Pt = [Math.cos(lean), Math.sin(lean)]
  const T = (x: number, y: number): Pt => [hip[0] + right[0] * x * u + up[0] * y * u, hip[1] + right[1] * x * u + up[1] * y * u]
  const shoulderC = T(0, BONES.torso)
  const legs = solveLegs(rig)
  const e = p.edge

  // 1. coat tails (behind the legs)
  const sw = rig.coat * 0.16
  for (const s of [-1, 1] as const) {
    p.poly([T(s * 0.12, 0.45), T(s * 0.4, 0.3), T(s * (0.62 + Math.abs(sw) * 0.4) + sw, -0.82), T(s * 0.26 + sw * 0.6, -0.95), T(s * 0.08, -0.2)], C.suit, false, { cx: hip[0] + s * 20, cy: hip[1] + 20, r: 40, a: 0.3 })
    // magenta lining edge
    const a = T(s * 0.4, 0.3)
    const b = T(s * (0.62 + Math.abs(sw) * 0.4) + sw, -0.82)
    ctx.save()
    ctx.strokeStyle = C.secondary
    ctx.lineWidth = p.inner * 1.3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.restore()
  }

  // 2. legs: pale thighs and shins, dark boots with a magenta cuff
  for (const s of [-1, 1] as const) {
    const leg = s === -1 ? legs.L : legs.R
    const j: Pt = [hip[0] + s * HIP_X * u, hip[1]]
    const knee: Pt = [hip[0] + leg.knee.x * u, hip[1] + leg.knee.y * u]
    const ank: Pt = [hip[0] + leg.ankle.x * u, hip[1] + leg.ankle.y * u]
    p.capsule(j, 0.17 * u, knee, 0.12 * u, C.skin, e)
    p.capsule(knee, 0.12 * u, ank, 0.085 * u, C.skin, e)
    const bx = ank[0]
    const by = ank[1]
    const bw = 0.13 * u
    p.poly([[bx - bw, by - 0.16 * u], [bx + bw, by - 0.16 * u], [bx + bw * 1.1, by + 0.08 * u], [bx + 0.3 * u, by + 0.2 * u], [bx + 0.3 * u, by + BONES.boot * u], [bx - bw, by + BONES.boot * u]], C.suit, true, { cx: bx, cy: by, r: 0.3 * u, a: 0.3 })
    ctx.save()
    ctx.fillStyle = C.secondary
    ctx.fillRect(bx - bw * 0.95, by - 0.15 * u, bw * 2, 0.07 * u)
    ctx.fillStyle = C.white
    ctx.fillRect(bx - bw, by + (BONES.boot - 0.045) * u, bw + 0.3 * u, 0.045 * u)
    ctx.restore()
  }

  // 3. torso: tapered curved suit, a diagonal primary panel, high magenta collar
  const torso: Pt[] = [T(-0.34, -0.02), T(-0.3, 0.5), T(-0.5, 1.0), T(-0.42, 1.28), T(0.42, 1.28), T(0.5, 1.0), T(0.3, 0.5), T(0.34, -0.02)]
  pathPts(ctx, torso, true)
  ctx.fillStyle = C.suit
  ctx.fill()
  ctx.save()
  pathPts(ctx, torso, true)
  ctx.clip()
  p.poly([T(-0.62, 1.12), T(-0.14, 1.34), T(0.62, 0.52), T(0.3, 0.36)], C.primary, false, undefined, 0)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = p.inner
  ctx.beginPath()
  ctx.moveTo(...T(-0.62, 1.12))
  ctx.lineTo(...T(0.3, 0.36))
  ctx.stroke()
  if (mode === 'art') {
    ctx.fillStyle = '#000'
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.moveTo(...T(0.62, 0.52))
    ctx.lineTo(...T(0.3, 0.36))
    ctx.lineTo(...T(0.5, 0.2))
    ctx.lineTo(...T(0.62, 0.3))
    ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.restore()
  pathPts(ctx, torso, true)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = e
  ctx.lineJoin = 'round'
  ctx.stroke()
  // belt line + small circuit dot
  ctx.save()
  ctx.strokeStyle = C.secondary
  ctx.lineWidth = p.inner * 1.2
  ctx.beginPath()
  ctx.moveTo(...T(-0.3, 0.3))
  ctx.lineTo(...T(0.3, 0.3))
  ctx.stroke()
  ctx.restore()
  p.poly([T(-0.3, 1.2), T(-0.25, 1.5), T(0.25, 1.5), T(0.3, 1.2)], C.suit, true, { cx: shoulderC[0], cy: shoulderC[1], r: 0.3 * u, a: 0.3 })
  p.poly([T(-0.25, 1.42), T(-0.24, 1.55), T(0.24, 1.55), T(0.25, 1.42)], C.secondary, true, undefined, p.inner)

  // 4. arms: dark sleeves with magenta cuffs and small pale hands
  for (const s of [-1, 1] as const) {
    const limb = s === -1 ? rig.armL : rig.armR
    const sh: Pt = T(s * 0.46, BONES.torso - 0.14)
    const { mid, end } = solveLimb({ x: sh[0], y: sh[1] }, { a: limb.a + lean * 0.6, b: limb.b }, BONES.armUp * u, BONES.armLo * u)
    p.capsule(sh, 0.15 * u, [mid.x, mid.y], 0.12 * u, C.suit, e)
    p.capsule([mid.x, mid.y], 0.12 * u, [end.x, end.y], 0.095 * u, C.suit, e)
    const cx = end.x + (mid.x - end.x) * 0.22
    const cy = end.y + (mid.y - end.y) * 0.22
    ctx.save()
    ctx.strokeStyle = C.secondary
    ctx.lineWidth = 0.05 * u
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(end.x, end.y)
    ctx.stroke()
    ctx.restore()
    const dir = Math.atan2(end.y - mid.y, end.x - mid.x)
    const hand: Pt = [end.x + Math.cos(dir) * 0.07 * u, end.y + Math.sin(dir) * 0.07 * u]
    ctx.beginPath()
    ctx.arc(hand[0], hand[1], 0.085 * u, 0, Math.PI * 2)
    p.finish(C.skin, { cx: hand[0], cy: hand[1], r: 0.085 * u })
  }

  // 5. head: back hair, ear fin, face, features, front hair (all in face units, rotated about the neck)
  const ang = lean * 0.6 + rig.head + pose.tilt
  const fu = u * HEAD
  const neck: Pt = [shoulderC[0] + up[0] * 0.2 * u, shoulderC[1] + up[1] * 0.2 * u]
  const dist = 0.74 * u * HEAD
  const face: Pt = [neck[0] + Math.sin(ang) * dist, neck[1] - Math.cos(ang) * dist]
  const look = FACES[pose.expression]
  ctx.save()
  ctx.translate(face[0], face[1])
  ctx.rotate(ang)
  ctx.scale(fu, fu)
  drawHairBack(p, fu, pose.sway)
  // ear fin (right), glows while thinking
  ctx.save()
  p.poly([[0.46, -0.02], [0.66, -0.12], [0.62, 0.14], [0.48, 0.12]], C.secondary, false, undefined, p.edge / fu)
  if (look.fin) {
    ctx.strokeStyle = C.glow
    ctx.lineWidth = p.inner / fu
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0.66, -0.12)
    ctx.lineTo(0.62, 0.14)
    ctx.stroke()
  }
  ctx.restore()
  pathPts(ctx, FACE_PTS, true)
  ctx.fillStyle = C.skin
  ctx.fill()
  if (mode === 'art') {
    // jaw shade and a thin strip on the far cheek, kept clear of the overlay patches
    ctx.save()
    pathPts(ctx, FACE_PTS, true)
    ctx.clip()
    ctx.globalAlpha = 0.5
    ctx.fillStyle = C.skinShade
    ctx.beginPath()
    ctx.moveTo(0.1, 0.56)
    ctx.lineTo(0.5, 0.2)
    ctx.lineTo(0.55, 0.6)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  pathPts(ctx, FACE_PTS, true)
  ctx.strokeStyle = C.ink
  ctx.lineWidth = p.edge / fu
  ctx.lineJoin = 'round'
  ctx.stroke()
  drawFaceFeatures(p, look, fu)
  drawHairFront(p, fu, pose.sway)
  ctx.restore()

  if (pose.z !== undefined) {
    const f = pose.z
    for (let i = 0; i < 2; i++) {
      const q = (f + i * 0.5) % 1
      drawZ(p, face[0] + (0.7 + q * 0.5) * fu, face[1] - (0.9 + q * 0.7) * fu, (0.1 + 0.08 * q) * fu, 1 - q)
    }
  }
  return { face: { x: face[0], y: face[1], rot: ang }, fu }
}
