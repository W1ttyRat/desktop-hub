/**
 * Phase 65: draws a character's signature effect right after its figure, inside the same body motion, so it follows
 * hops, lying down and mirroring. Only paints; the hit-tests read the figure alone, so effects never take clicks.
 * The colours are the art's own: the Live2D models are not recoloured by the theme.
 */
import { arcs, crystals, haloGlow, type ArcSpot, type SignatureFrame } from '@shared/mascot/signature'
import type { BodyMotion } from '@shared/mascot/sprites'
import type { SignatureEffect } from '@shared/packs/manifest'

/** The figure just drawn, in canvas CSS px before its body motion. */
export interface FigureAnchor {
  /** The figure's upright axis. */
  x: number
  /** Middle of the head's top, for a figure without a halo. */
  headX: number
  top: number
  bottom: number
  /** The halo ring of a model that has one. */
  halo?: { x: number; y: number; rx: number; ry: number }
  /** Body motion the figure was drawn with, about (x, pivotY); its offsets are fractions of `size`. */
  motion: BodyMotion
  pivotY: number
  size: number
  /** How far the figure is laid down, 0..1. */
  lie: number
}

const CRYSTAL_COLORS = ['#5fe3ff', '#e86ad0'] as const
const ARC_COLOR = '#3ff0c0'
const GLOW_RGB = '200, 140, 255'

/** Shoulder height (fraction of the figure height from its top) and orbit half width, standing and seated. */
const SHARD = { stand: { y: 0.5, spread: 0.27 }, sit: { y: 0.55, spread: 0.3 } }

/** Volt's ribbons and the coat seams, one side; the other is mirrored. */
const VOLT: Record<'stand' | 'sit', ArcSpot[][]> = {
  stand: [
    [[0.09, 0.15], [0.15, 0.2], [0.11, 0.26]],
    [[0.07, 0.31], [0.13, 0.4], [0.12, 0.5], [0.15, 0.6]]
  ],
  sit: [
    [[0.11, 0.19], [0.18, 0.25], [0.13, 0.32]],
    [[0.08, 0.38], [0.15, 0.48], [0.14, 0.58], [0.18, 0.68]]
  ]
}
const mirrored = (chains: ArcSpot[][]): ArcSpot[][] => [...chains, ...chains.map((c) => c.map(([x, y]): ArcSpot => [-x, y]))]
const VOLT_CHAINS = { stand: mirrored(VOLT.stand), sit: mirrored(VOLT.sit) }

function paintCrystals(ctx: CanvasRenderingContext2D, a: FigureAnchor, f: SignatureFrame, seated: boolean): void {
  const at = seated ? SHARD.sit : SHARD.stand
  const h = a.bottom - a.top
  // Lying, sideways turns into up and down (+x is up): the orbit narrows and floats above her, clear of the floor.
  const spread = at.spread * (1 - a.lie * 0.6)
  const rise = a.lie * 0.32
  for (const c of crystals(f, spread)) {
    ctx.save()
    // Painting under what is there puts the far half of the orbit behind the figure.
    ctx.globalCompositeOperation = c.behind ? 'destination-over' : 'source-over'
    ctx.translate(a.x + (rise + c.dx) * h, a.top + (at.y + c.dy) * h)
    ctx.rotate(c.tilt)
    const r = c.r * h
    const w = r * 0.5
    ctx.globalAlpha = c.alpha
    ctx.fillStyle = CRYSTAL_COLORS[c.alt ? 1 : 0]
    ctx.beginPath()
    ctx.moveTo(0, -r)
    ctx.lineTo(w, -r * 0.2)
    ctx.lineTo(0, r)
    ctx.lineTo(-w, -r * 0.2)
    ctx.closePath()
    ctx.fill()
    // A lit facet and a thin edge give the flat shape some depth.
    ctx.globalAlpha = c.alpha * 0.55
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(0.5, r * 0.09)
    ctx.beginPath()
    ctx.moveTo(0, -r)
    ctx.lineTo(0, r)
    ctx.moveTo(-w, -r * 0.2)
    ctx.lineTo(0, -r)
    ctx.stroke()
    ctx.restore()
  }
}

function paintArcs(ctx: CanvasRenderingContext2D, a: FigureAnchor, f: SignatureFrame, seated: boolean): void {
  const h = a.bottom - a.top
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const arc of arcs(f, VOLT_CHAINS[seated ? 'sit' : 'stand'])) {
    ctx.beginPath()
    arc.points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](a.x + x * h, a.top + y * h))
    // A wide faint pass under a thin bright one glows without the cost of a shadow blur.
    for (const [color, width, alpha] of [
      [ARC_COLOR, 0.016, 0.3],
      [ARC_COLOR, 0.006, 0.9],
      ['#eafffa', 0.0022, 1]
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(0.5, width * h)
      ctx.globalAlpha = arc.alpha * alpha
      ctx.stroke()
    }
  }
}

function paintHalo(ctx: CanvasRenderingContext2D, a: FigureAnchor, f: SignatureFrame): void {
  const h = a.bottom - a.top
  // A figure without a halo gets the same ring of light just above its head.
  const ring = a.halo ?? { x: a.headX, y: a.top, rx: h * 0.1, ry: h * 0.024 }
  const strength = haloGlow(f)
  // The soft edge reaches `OUT` ring radii. The glow is rounder than the flat ring, but ends below the canvas top,
  // also at the height of a hop. Lying turns the figure, so its top is no longer the canvas's.
  const OUT = 1.45
  const room = a.lie ? Infinity : ring.y + Math.min(0, a.motion.dy) * a.size
  const tall = Math.min(Math.max(ring.ry * 2, ring.rx * 0.65), Math.max(1, room) / OUT)
  ctx.translate(ring.x, ring.y)
  ctx.scale(1, tall / ring.rx)
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, ring.rx * OUT)
  const stop = (at: number, alpha: number): void => glow.addColorStop(at / OUT, `rgba(${GLOW_RGB}, ${alpha * strength})`)
  stop(0, 0)
  stop(0.55, 0.05)
  stop(0.92, 0.85)
  stop(1.12, 0.35)
  stop(OUT, 0)
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(0, 0, ring.rx * OUT, 0, Math.PI * 2)
  ctx.fill()
}

export function paintSignature(ctx: CanvasRenderingContext2D, effect: SignatureEffect, a: FigureAnchor, f: SignatureFrame, seated: boolean): void {
  if (effect === 'none') return
  const m = a.motion
  ctx.save()
  ctx.translate(a.x + m.dx * a.size, a.pivotY + m.dy * a.size)
  ctx.rotate(m.rot)
  ctx.scale(m.sx, m.sy)
  ctx.translate(-a.x, -a.pivotY)
  if (effect === 'crystals') paintCrystals(ctx, a, f, seated)
  else if (effect === 'arcs') paintArcs(ctx, a, f, seated)
  else paintHalo(ctx, a, f)
  ctx.restore()
}
