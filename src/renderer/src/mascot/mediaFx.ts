/** Phase 63: effects drawn around the mascot: floating notes for music, a small holographic screen for video. */
import { isMusicPose, isWatchPose } from '@shared/media'
import type { Pose } from '@shared/pose'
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
