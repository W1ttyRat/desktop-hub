import { useEffect, useRef } from 'react'
import type { MascotInputs } from '@shared/mascot'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { HologramLayer, type HoloColors } from './HologramLayer'

interface Props {
  controller?: MascotController
  size?: number
}

function readColors(): HoloColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

/** Mouth openness for each viseme (0 = closed). */
const MOUTH_OPEN = [0, 0.25, 0.6, 0.9, 0.45, 0.7, 0.35, 0.8]

/**
 * "Wisp": an original droplet-shaped spirit with a rippling tail, a visor of two light-slit eyes
 * and two orbiting orbs. Drawn with canvas paths only.
 */
export function drawWisp(
  ctx: CanvasRenderingContext2D,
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
  const bob = Math.sin(t * (sleeping ? 0.8 : 1.6)) * h * 0.012
  const squash = pokeAge < 0.5 ? Math.sin((pokeAge / 0.5) * Math.PI * 3) * (1 - pokeAge / 0.5) * 0.08 : 0
  const cx = w / 2
  const bw = w * 0.2 * (1 + squash)
  const top = h * 0.22 + bob + (sleeping ? h * 0.03 : 0)
  const bodyH = h * 0.5 * (1 - squash)
  const bottom = top + bodyH

  ctx.save()
  ctx.shadowColor = c.glow
  ctx.shadowBlur = 18
  ctx.lineWidth = 2
  ctx.strokeStyle = c.primary
  const grad = ctx.createLinearGradient(0, top, 0, bottom)
  grad.addColorStop(0, c.primary)
  grad.addColorStop(1, 'transparent')
  ctx.fillStyle = grad
  ctx.globalAlpha = 0.5

  // body: dome on top, three-wave ripple tail below
  ctx.beginPath()
  ctx.moveTo(cx - bw, top + bodyH * 0.45)
  ctx.bezierCurveTo(cx - bw, top - bodyH * 0.1, cx + bw, top - bodyH * 0.1, cx + bw, top + bodyH * 0.45)
  const waves = 3
  for (let i = 0; i <= waves * 2; i++) {
    const x = cx + bw - (i / (waves * 2)) * bw * 2
    const y = bottom + (i % 2 === 0 ? 0 : h * 0.045) + Math.sin(t * 3 + i) * h * 0.012
    ctx.lineTo(x, i === 0 ? top + bodyH * 0.7 : y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = 0.95
  ctx.stroke()

  // visor
  ctx.shadowBlur = 8
  const visorY = top + bodyH * 0.38
  ctx.globalAlpha = 0.9
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.strokeStyle = c.secondary
  ctx.lineWidth = 1.5
  const vw = bw * 0.82
  const vh = bodyH * 0.2
  ctx.beginPath()
  ctx.roundRect(cx - vw, visorY - vh / 2, vw * 2, vh, vh / 2)
  ctx.fill()
  ctx.stroke()

  // eyes: slits that follow the gaze; shape depends on emotion / blink
  const blinkK = blink > 0 ? Math.abs(1 - blink * 2) : 1 // 1 → 0 → 1 as blink goes 0 → 0.5 → 1
  const eyeBase = sleeping ? 0.08 : s.emotion === 'happy' ? 0.55 : thinking ? 0.7 : 1
  const eyeH = vh * 0.7 * eyeBase * Math.max(0.08, blinkK)
  const ex = bw * 0.38
  ctx.fillStyle = c.secondary
  ctx.shadowColor = c.secondary
  ctx.shadowBlur = 10
  for (const side of [-1, 1]) {
    const px = cx + side * ex + look.x * bw * 0.22
    const py = visorY + look.y * vh * 0.18 + (thinking ? -vh * 0.12 : 0)
    ctx.save()
    ctx.translate(px, py)
    const tilt = s.emotion === 'worried' || s.emotion === 'sad' ? -side * 0.35 : 0
    ctx.rotate(tilt)
    ctx.beginPath()
    if (s.emotion === 'happy' && !sleeping) {
      // ^ ^ arcs
      ctx.lineWidth = 2.5
      ctx.strokeStyle = c.secondary
      ctx.arc(0, vh * 0.15, vh * 0.32, Math.PI * 1.1, Math.PI * 1.9)
      ctx.stroke()
    } else {
      ctx.ellipse(0, 0, vh * 0.22, Math.max(1, eyeH / 2), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // mouth
  const mouthY = top + bodyH * 0.66
  const open = s.isTalking ? MOUTH_OPEN[s.visemeIndex] ?? 0 : 0
  ctx.strokeStyle = c.secondary
  ctx.fillStyle = c.secondary
  ctx.lineWidth = 2
  if (open > 0.05) {
    ctx.beginPath()
    ctx.ellipse(cx, mouthY, bw * 0.16, bw * 0.05 + open * bw * 0.14, 0, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const curve = s.emotion === 'happy' ? 1 : s.emotion === 'sad' || s.emotion === 'worried' ? -1 : 0.2
    ctx.beginPath()
    ctx.moveTo(cx - bw * 0.18, mouthY)
    ctx.quadraticCurveTo(cx, mouthY + curve * bw * 0.18, cx + bw * 0.18, mouthY)
    ctx.stroke()
  }

  // two orbs orbiting the body; faster while thinking
  const speed = thinking ? 3.2 : 1
  for (let i = 0; i < 2; i++) {
    const a = t * speed + i * Math.PI
    const ox = cx + Math.cos(a) * bw * 1.7
    const oy = top + bodyH * 0.35 + Math.sin(a) * bodyH * 0.12
    const front = Math.sin(a) > 0
    ctx.globalAlpha = front ? 0.95 : 0.4
    ctx.fillStyle = i === 0 ? c.secondary : c.primary
    ctx.shadowColor = ctx.fillStyle
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(ox, oy, w * (front ? 0.017 : 0.012), 0, Math.PI * 2)
    ctx.fill()
  }

  // sleeping Zs
  if (sleeping) {
    ctx.shadowBlur = 0
    ctx.fillStyle = c.secondary
    ctx.font = `${Math.round(h * 0.06)}px monospace`
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.4 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k
      ctx.fillText('z', cx + bw * 0.9 + k * bw * 0.6, top - k * h * 0.12)
    }
  }
  ctx.restore()
}

export function CanvasMascot({ controller = mascotController, size = 260 }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useFakeVisemes(controller)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    const holo = new HologramLayer()
    let colors = readColors()
    const look = { x: 0, y: 0 }
    let blinkT = 0 // 0 = not blinking, else progress 0..1
    let lastBlink = controller.getInputs().blink
    let pokeAt = -10
    let lastPoke = controller.getInputs().poke
    let last = performance.now()
    let frame = 0
    let raf = 0

    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      const s = controller.getInputs()
      if (frame++ % 60 === 0) colors = readColors()
      if (s.blink !== lastBlink) {
        lastBlink = s.blink
        blinkT = 0.001
      }
      if (blinkT > 0) blinkT = blinkT + dt / 0.18 >= 1 ? 0 : blinkT + dt / 0.18
      if (s.poke !== lastPoke) {
        lastPoke = s.poke
        pokeAt = t
      }
      const k = 1 - Math.exp(-dt * 10)
      look.x += (s.lookX - look.x) * k
      look.y += (s.lookY - look.y) * k

      ctx.clearRect(0, 0, size, size)
      const busy = s.state === 'thinking' ? 1.5 : s.isTalking ? 1 : s.state === 'sleeping' ? -0.4 : 0
      holo.update(dt, busy)
      holo.drawBack(ctx, size, size, colors, t)
      drawWisp(ctx, size, size, s, colors, t, look, blinkT, t - pokeAt)
      holo.drawFront(ctx, size, size, colors, t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [controller, size])

  return (
    <canvas
      ref={ref}
      className="mascot-canvas"
      style={{ width: size, height: size }}
      onClick={() => controller.dispatch({ type: 'poke' })}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        controller.dispatch({
          type: 'look',
          x: ((e.clientX - r.left) / r.width) * 2 - 1,
          y: ((e.clientY - r.top) / r.height) * 2 - 1
        })
      }}
      onMouseLeave={() => controller.dispatch({ type: 'look', x: 0, y: 0 })}
    />
  )
}
