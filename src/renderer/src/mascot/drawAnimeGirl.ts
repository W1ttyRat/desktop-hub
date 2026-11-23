import type { MascotInputs } from '@shared/mascot'
import type { HoloColors } from './HologramLayer'

/** Mouth openness for each viseme (0 = closed). */
const MOUTH_OPEN = [0, 0.25, 0.6, 0.9, 0.45, 0.7, 0.35, 0.8]

const SKIN = '#ffe4d6'
const SKIN_SHADE = 'rgba(214,140,130,0.35)'
const INK = '#1a1226'

type Ctx = CanvasRenderingContext2D

/** Mirror helper: runs `fn(side)` for the left (-1) and right (1) half of the face. */
function both(fn: (side: -1 | 1) => void): void {
  fn(-1)
  fn(1)
}

function hairBack(ctx: Ctx, cx: number, u: number, sway: number, c: HoloColors, top: number, bottom: number): void {
  both((side) => {
    ctx.beginPath()
    ctx.moveTo(cx + side * u * 0.5, top + u * 0.3)
    ctx.bezierCurveTo(cx + side * u * 1.45, top + u * 0.5, cx + side * u * 1.6, bottom - u * 1.2, cx + side * (u * 1.3 + sway), bottom)
    ctx.quadraticCurveTo(cx + side * (u * 0.95 + sway * 0.6), bottom - u * 0.35, cx + side * (u * 0.78 + sway * 0.4), bottom - u * 0.8)
    ctx.lineTo(cx + side * u * 0.4, top + u * 1.6)
    ctx.closePath()
    ctx.fillStyle = c.primary
    ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.28)'
    ctx.fill()
  })
}

function eye(ctx: Ctx, x: number, y: number, u: number, side: -1 | 1, s: MascotInputs, c: HoloColors, look: { x: number; y: number }, blinkK: number): void {
  const sleeping = s.state === 'sleeping'
  const thinking = s.state === 'thinking'
  const happy = s.emotion === 'happy' && !sleeping
  ctx.save()
  ctx.translate(x, y)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (sleeping || happy) {
    // closed eye: a lash arc (smile-arc when happy, sleepy droop when asleep)
    ctx.strokeStyle = INK
    ctx.lineWidth = u * 0.1
    ctx.beginPath()
    if (happy) ctx.arc(0, u * 0.12, u * 0.3, Math.PI * 1.08, Math.PI * 1.92)
    else ctx.arc(0, -u * 0.1, u * 0.3, Math.PI * 0.12, Math.PI * 0.88)
    ctx.stroke()
    ctx.restore()
    return
  }

  const w = u * 0.34
  const hFull = u * 0.46
  const h = hFull * Math.max(0.06, blinkK) * (thinking ? 0.9 : 1)
  // white of the eye
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2)
  ctx.fill()

  // iris + pupil, clipped to the eye; follows the gaze (looks up while thinking)
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2)
  ctx.clip()
  const ix = look.x * u * 0.1 + side * u * 0.02
  const iy = look.y * u * 0.1 + (thinking ? -u * 0.12 : 0)
  const ir = u * 0.27
  const g = ctx.createLinearGradient(0, iy - ir, 0, iy + ir)
  g.addColorStop(0, c.secondary)
  g.addColorStop(1, c.primary)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(ix, iy, ir, ir * 1.28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.ellipse(ix, iy, ir * 0.48, ir * 0.62, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // sparkle highlights
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(-w * 0.28 + ix * 0.5, -h * 0.32 + iy * 0.4, u * 0.075, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(w * 0.3 + ix * 0.5, h * 0.3 + iy * 0.4, u * 0.038, 0, Math.PI * 2)
  ctx.fill()

  // thick upper lid + outer lash flick
  ctx.strokeStyle = INK
  ctx.lineWidth = u * 0.1
  ctx.beginPath()
  ctx.ellipse(0, 0, w, h, 0, Math.PI * 1.02, Math.PI * 1.98)
  ctx.stroke()
  ctx.lineWidth = u * 0.07
  ctx.beginPath()
  ctx.moveTo(side * w * 0.95, -h * 0.25)
  ctx.lineTo(side * (w + u * 0.16), -h * 0.55)
  ctx.stroke()
  ctx.restore()
}

/**
 * Original anime/manga-styled girl: big sparkly eyes, side-swept bangs, twin hair clips, an ahoge,
 * and a ribbon. Hair and eye colours come from the active theme tokens; drawn with canvas paths only.
 */
export function drawAnimeGirl(
  ctx: Ctx,
  w: number,
  h: number,
  s: MascotInputs,
  c: HoloColors,
  t: number,
  look: { x: number; y: number },
  blink: number,
  pokeAge: number
): void {
  const sleeping = s.state === 'sleeping'
  const thinking = s.state === 'thinking'
  const u = w * 0.17 // face half-width unit
  const cx = w / 2
  const bob = Math.sin(t * (sleeping ? 0.8 : 1.6)) * h * 0.008
  const wobble = pokeAge < 0.6 ? Math.sin((pokeAge / 0.6) * Math.PI * 4) * (1 - pokeAge / 0.6) * 0.07 : 0
  const tilt = look.x * 0.05 + wobble + (sleeping ? 0.12 : 0) + (s.emotion === 'worried' ? -0.04 : 0)
  const sway = Math.sin(t * 1.3) * u * 0.08
  const faceY = h * 0.43 + bob + (sleeping ? h * 0.025 : 0)
  const blinkK = blink > 0 ? Math.abs(1 - blink * 2) : 1

  ctx.save()
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 14
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // ---- shoulders / uniform (static-ish, behind the head) ----
  const shoulderY = faceY + u * 1.55
  ctx.fillStyle = '#241a3a'
  ctx.strokeStyle = c.secondary
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - u * 2.0, h)
  ctx.quadraticCurveTo(cx - u * 1.9, shoulderY + u * 0.2, cx - u * 0.55, shoulderY)
  ctx.lineTo(cx + u * 0.55, shoulderY)
  ctx.quadraticCurveTo(cx + u * 1.9, shoulderY + u * 0.2, cx + u * 2.0, h)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.shadowBlur = 0
  // neck
  ctx.fillStyle = SKIN
  ctx.fillRect(cx - u * 0.28, faceY + u * 1.05, u * 0.56, u * 0.6)
  ctx.fillStyle = SKIN_SHADE
  ctx.fillRect(cx - u * 0.28, faceY + u * 1.05, u * 0.56, u * 0.2)
  // sailor collar + ribbon bow
  ctx.fillStyle = '#f4f0ff'
  ctx.beginPath()
  ctx.moveTo(cx - u * 0.6, shoulderY - u * 0.02)
  ctx.lineTo(cx, shoulderY + u * 0.75)
  ctx.lineTo(cx + u * 0.6, shoulderY - u * 0.02)
  ctx.lineTo(cx + u * 0.3, shoulderY - u * 0.02)
  ctx.lineTo(cx, shoulderY + u * 0.3)
  ctx.lineTo(cx - u * 0.3, shoulderY - u * 0.02)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = c.secondary
  both((side) => {
    ctx.beginPath()
    ctx.moveTo(cx, shoulderY + u * 0.34)
    ctx.quadraticCurveTo(cx + side * u * 0.5, shoulderY + u * 0.1, cx + side * u * 0.5, shoulderY + u * 0.55)
    ctx.quadraticCurveTo(cx + side * u * 0.25, shoulderY + u * 0.5, cx, shoulderY + u * 0.4)
    ctx.fill()
  })
  ctx.beginPath()
  ctx.arc(cx, shoulderY + u * 0.38, u * 0.1, 0, Math.PI * 2)
  ctx.fill()

  // ---- head (tilts around the neck) ----
  ctx.save()
  ctx.translate(cx, faceY + u * 1.2)
  ctx.rotate(tilt)
  ctx.translate(-cx, -(faceY + u * 1.2))

  const headTop = faceY - u * 1.15
  hairBack(ctx, cx, u, sway, c, headTop, shoulderY + u * 0.9)

  // face
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 10
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.moveTo(cx - u * 1.0, faceY - u * 0.3)
  ctx.bezierCurveTo(cx - u * 1.0, faceY + u * 0.5, cx - u * 0.6, faceY + u * 1.15, cx, faceY + u * 1.2)
  ctx.bezierCurveTo(cx + u * 0.6, faceY + u * 1.15, cx + u * 1.0, faceY + u * 0.5, cx + u * 1.0, faceY - u * 0.3)
  ctx.bezierCurveTo(cx + u * 1.0, faceY - u * 1.0, cx - u * 1.0, faceY - u * 1.0, cx - u * 1.0, faceY - u * 0.3)
  ctx.fill()
  ctx.shadowBlur = 0

  // blush
  const blush = s.emotion === 'happy' ? 0.55 : s.emotion === 'worried' ? 0.15 : 0.28
  ctx.fillStyle = `rgba(255,120,140,${blush})`
  both((side) => {
    ctx.beginPath()
    ctx.ellipse(cx + side * u * 0.62, faceY + u * 0.55, u * 0.22, u * 0.11, 0, 0, Math.PI * 2)
    ctx.fill()
  })

  // eyes
  const eyeY = faceY + u * 0.2
  both((side) => eye(ctx, cx + side * u * 0.5, eyeY, u, side, s, c, look, blinkK))

  // brows (angle follows emotion)
  const browTilt = s.emotion === 'worried' || s.emotion === 'sad' ? 0.35 : s.emotion === 'happy' ? -0.12 : thinking ? -0.2 : 0
  ctx.strokeStyle = 'rgba(30,18,44,0.8)'
  ctx.lineWidth = u * 0.07
  const browLift = thinking ? -u * 0.08 : 0
  both((side) => {
    const bx = cx + side * u * 0.52
    const by = eyeY - u * 0.62 + browLift
    ctx.beginPath()
    ctx.moveTo(bx - side * u * 0.3, by + side * browTilt * u * 0.3)
    ctx.lineTo(bx + side * u * 0.3, by - side * browTilt * u * 0.3 - u * 0.04)
    ctx.stroke()
  })

  // nose
  ctx.strokeStyle = 'rgba(190,110,100,0.7)'
  ctx.lineWidth = u * 0.045
  ctx.beginPath()
  ctx.moveTo(cx - u * 0.04, faceY + u * 0.62)
  ctx.lineTo(cx + u * 0.03, faceY + u * 0.68)
  ctx.stroke()

  // mouth
  const mouthY = faceY + u * 0.88
  const open = s.isTalking ? MOUTH_OPEN[s.visemeIndex] ?? 0 : 0
  if (open > 0.05) {
    ctx.fillStyle = '#b3394f'
    ctx.beginPath()
    ctx.ellipse(cx, mouthY, u * (0.12 + open * 0.08), u * (0.05 + open * 0.17), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff9aa8'
    ctx.beginPath()
    ctx.ellipse(cx, mouthY + u * (0.04 + open * 0.07), u * 0.08, u * 0.05 * open, 0, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const curve = s.emotion === 'happy' ? 1 : s.emotion === 'sad' || s.emotion === 'worried' ? -0.7 : 0.35
    ctx.strokeStyle = '#a8445a'
    ctx.lineWidth = u * 0.06
    ctx.beginPath()
    ctx.moveTo(cx - u * 0.17, mouthY)
    ctx.quadraticCurveTo(cx, mouthY + curve * u * 0.2, cx + u * 0.17, mouthY)
    ctx.stroke()
  }

  // ---- front hair: side-swept bangs, side locks, ahoge, clips ----
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 8
  const strand = (pts: number[], shade = false): void => {
    ctx.beginPath()
    ctx.moveTo(pts[0], pts[1])
    for (let i = 2; i + 5 < pts.length; i += 6) {
      ctx.bezierCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5])
    }
    ctx.closePath()
    ctx.fillStyle = c.primary
    ctx.fill()
    ctx.fillStyle = shade ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.16)'
    ctx.fill()
  }
  const top = headTop - u * 0.12
  // crown
  strand([
    cx - u * 1.12, faceY - u * 0.1,
    cx - u * 1.3, top - u * 0.1, cx + u * 1.3, top - u * 0.1, cx + u * 1.12, faceY - u * 0.1,
    cx + u * 0.9, faceY - u * 0.62, cx + u * 0.4, faceY - u * 0.75, cx + u * 0.15, faceY - u * 0.68,
    cx - u * 0.35, faceY - u * 0.85, cx - u * 0.85, faceY - u * 0.7, cx - u * 1.12, faceY - u * 0.1
  ])
  // bang tufts (three points over the forehead, swept to the right)
  const tuft = (x0: number, x1: number, len: number, sh: boolean): void =>
    strand(
      [
        x0, faceY - u * 0.78,
        x0 + u * 0.05, faceY - u * 0.4, x1 - u * 0.1, faceY - u * 0.2, x1, faceY - u * 0.78 + len,
        x1 + u * 0.12, faceY - u * 0.45, x1 + u * 0.2, faceY - u * 0.7, x1 + u * 0.3, faceY - u * 0.82,
        x0 + u * 0.3, faceY - u * 0.95, x0 + u * 0.1, faceY - u * 0.9, x0, faceY - u * 0.78
      ],
      sh
    )
  tuft(cx - u * 0.95, cx - u * 0.55, u * 0.9, true)
  tuft(cx - u * 0.35, cx + u * 0.05, u * 1.0, false)
  tuft(cx + u * 0.25, cx + u * 0.72, u * 0.72, true)
  // side locks framing the face
  both((side) => {
    const lx = cx + side * u * 1.02
    strand([
      lx, faceY - u * 0.35,
      lx + side * u * 0.1, faceY + u * 0.2, lx + side * u * 0.05, faceY + u * 0.9, lx - side * u * 0.1 + sway * side * 0.5, faceY + u * 1.5,
      lx - side * u * 0.28, faceY + u * 0.9, lx - side * u * 0.3, faceY + u * 0.15, lx - side * u * 0.12, faceY - u * 0.35,
      lx - side * u * 0.1, faceY - u * 0.4, lx, faceY - u * 0.38, lx, faceY - u * 0.35
    ])
  })
  // ahoge: a bouncy antenna curl
  const ah = Math.sin(t * 2.4) * u * 0.08 + (thinking ? Math.sin(t * 7) * u * 0.06 : 0)
  ctx.strokeStyle = c.primary
  ctx.lineWidth = u * 0.1
  ctx.beginPath()
  ctx.moveTo(cx - u * 0.05, top + u * 0.15)
  ctx.bezierCurveTo(cx - u * 0.3, top - u * 0.3, cx + u * 0.35 + ah, top - u * 0.5, cx + u * 0.2 + ah, top - u * 0.1)
  ctx.stroke()
  // hair clips
  ctx.shadowColor = c.secondary
  ctx.shadowBlur = 8
  ctx.fillStyle = c.secondary
  both((side) => {
    ctx.save()
    ctx.translate(cx + side * u * 0.82, faceY - u * 0.62)
    ctx.rotate(side * 0.6)
    ctx.fillRect(-u * 0.2, -u * 0.04, u * 0.4, u * 0.08)
    ctx.fillRect(-u * 0.2, u * 0.1, u * 0.4, u * 0.08)
    ctx.restore()
  })
  ctx.restore() // head transform

  // ---- extras ----
  ctx.shadowBlur = 0
  if (sleeping) {
    ctx.fillStyle = c.secondary
    ctx.font = `700 ${Math.round(h * 0.07)}px monospace`
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.4 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k
      ctx.fillText('z', cx + u * 1.2 + k * u * 0.8, faceY - u * 0.4 - k * h * 0.12)
    }
    ctx.globalAlpha = 1
  } else if (thinking) {
    ctx.fillStyle = c.secondary
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4 - i * 0.9))
      ctx.beginPath()
      ctx.arc(cx + u * 1.35 + i * u * 0.22, faceY - u * 1.0 - i * u * 0.12, u * 0.07 + i * u * 0.02, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}
