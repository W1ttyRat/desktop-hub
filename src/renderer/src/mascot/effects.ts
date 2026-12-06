/**
 * Effects drawn around the mascot: floating notes for music and a small holographic screen for video (phase 63), and
 * the small mood shapes (phase 64: sparkles, hearts, drops, question marks).
 */
import { isMusicPose, isWatchPose } from '@shared/pet/media'
import type { FxShape, FxSpot } from '@shared/mascot/mood'
import type { Pose } from '@shared/mascot/pose'
import type { MascotColors } from './zapPaint'

const NOTES = 4
/** Seconds one note takes to rise and fade. */
const NOTE_S = 2.6

export interface NoteSpot {
  /** Fraction of the figure box width / height. */
  x: number
  y: number
  alpha: number
  /** Two joined notes instead of one. */
  pair: boolean
}

/** Notes rise on alternating sides of the figure, evenly spread over the cycle. Time `t` in seconds. */
export function noteSpots(t: number): NoteSpot[] {
  return Array.from({ length: NOTES }, (_, i) => {
    const k = (t / NOTE_S + i / NOTES) % 1
    const side = i % 2 === 0 ? -1 : 1
    return {
      x: 0.5 + side * (0.4 + 0.08 * k) + Math.sin((k * 2 + i) * Math.PI) * 0.04,
      y: 0.5 - k * 0.4,
      alpha: Math.sin(k * Math.PI),
      pair: i >= NOTES / 2
    }
  })
}

function paintNote(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, pair: boolean): void {
  const heads = pair ? [0, r * 2.6] : [0]
  ctx.beginPath()
  for (const dx of heads) {
    ctx.moveTo(x + dx + r, y)
    ctx.ellipse(x + dx, y, r, r * 0.75, -0.4, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.beginPath()
  for (const dx of heads) {
    ctx.moveTo(x + dx + r * 0.9, y)
    ctx.lineTo(x + dx + r * 0.9, y - r * 3.2)
  }
  if (pair) ctx.lineTo(x + r * 0.9, y - r * 3.2)
  else ctx.quadraticCurveTo(x + r * 2.4, y - r * 2.6, x + r * 2.2, y - r * 1.4)
  ctx.stroke()
}

/** A floating see-through screen with a play mark and a progress line, on the side the eyes look to. */
function paintScreen(ctx: CanvasRenderingContext2D, t: number, width: number, size: number, colors: MascotColors): void {
  const w = width * 0.36
  const h = w * 0.62
  const x = width - w - 2 // inside the figure box: a narrow panel cuts the bleed
  const y = size * 0.2 + Math.sin(t * 1.6) * size * 0.008
  ctx.fillStyle = colors.primary
  ctx.globalAlpha = 0.18 + 0.05 * Math.sin(t * 7) * Math.sin(t * 2.3) // a soft flicker, like changing frames
  ctx.fillRect(x, y, w, h)
  ctx.globalAlpha = 0.9
  ctx.strokeStyle = colors.secondary
  ctx.lineWidth = Math.max(1, size * 0.004)
  ctx.strokeRect(x, y, w, h)
  ctx.fillStyle = colors.secondary
  ctx.beginPath()
  ctx.moveTo(x + w * 0.4, y + h * 0.24)
  ctx.lineTo(x + w * 0.66, y + h * 0.44)
  ctx.lineTo(x + w * 0.4, y + h * 0.64)
  ctx.fill()
  ctx.fillRect(x + w * 0.12, y + h * 0.8, w * 0.76 * ((t / 12) % 1), Math.max(1, h * 0.05))
}

/** Draws the effect of `pose`, if any, over the figure box (x from -bleed to width + bleed). */
export function drawMediaFx(ctx: CanvasRenderingContext2D, pose: Pose, t: number, width: number, size: number, bleed: number, colors: MascotColors): void {
  const music = isMusicPose(pose)
  if (!music && !isWatchPose(pose)) return
  ctx.save()
  ctx.shadowColor = colors.glow
  ctx.shadowBlur = size * 0.02
  if (music) {
    const r = Math.max(2, size * 0.012)
    ctx.lineWidth = Math.max(1, r * 0.4)
    noteSpots(t).forEach((n, i) => {
      ctx.globalAlpha = n.alpha * 0.9
      ctx.fillStyle = ctx.strokeStyle = i % 2 === 0 ? colors.secondary : colors.primary
      paintNote(ctx, Math.min(width + bleed - r * 5, Math.max(-bleed + r * 2, n.x * width)), n.y * size, r, n.pair)
    })
  } else paintScreen(ctx, t, width, size, colors)
  ctx.restore()
}

/** One mood shape of radius `r` about (0, 0), in the fill and stroke styles already set. */
function paintShape(ctx: CanvasRenderingContext2D, shape: FxShape, r: number): void {
  ctx.beginPath()
  switch (shape) {
    case 'sparkle':
      ctx.moveTo(0, -r)
      for (const [x, y] of [[r, 0], [0, r], [-r, 0], [0, -r]]) ctx.quadraticCurveTo(0, 0, x, y)
      break
    case 'heart':
      ctx.moveTo(0, r * 0.9)
      ctx.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.45)
      ctx.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.5, -r * 0.1, 0, r * 0.9)
      break
    case 'drop':
      ctx.moveTo(0, -r * 1.3)
      ctx.quadraticCurveTo(r * 0.3, -r * 0.5, r * 0.65, r * 0.2)
      ctx.arc(0, r * 0.2, r * 0.65, 0, Math.PI)
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.5, 0, -r * 1.3)
      break
    case 'question':
      ctx.font = `bold ${r * 2.4}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', 0, 0)
      return
    case 'zzz':
    case 'bang':
      ctx.font = `bold ${r * 2.4}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(shape === 'zzz' ? 'Z' : '!', 0, 0)
      return
    case 'dot':
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      break
    case 'puff':
      for (const [x, y, k] of [[-0.7, 0.2, 0.55], [0, -0.15, 0.75], [0.75, 0.2, 0.5]]) {
        ctx.moveTo((x + k) * r, y * r)
        ctx.arc(x * r, y * r, k * r, 0, Math.PI * 2)
      }
      ctx.stroke()
      return
  }
  ctx.fill()
}

/** Draws mood shapes over the figure box; their places are mirrored with the figure. */
export function drawMoodFx(ctx: CanvasRenderingContext2D, spots: FxSpot[], facing: 1 | -1, width: number, size: number, colors: MascotColors): void {
  if (!spots.length) return
  ctx.save()
  ctx.shadowColor = colors.glow
  ctx.shadowBlur = size * 0.02
  ctx.lineWidth = Math.max(1, size * 0.004)
  for (const p of spots) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha)) * 0.95
    ctx.fillStyle = ctx.strokeStyle = p.shape === 'drop' || p.shape === 'puff' || p.shape === 'dot' ? colors.primary : colors.secondary
    ctx.translate((facing === 1 ? p.x : 1 - p.x) * width, p.y * size)
    paintShape(ctx, p.shape, p.r * size)
    ctx.restore()
  }
  ctx.restore()
}
