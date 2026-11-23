import { useEffect, useRef } from 'react'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { HologramLayer, type HoloColors } from './HologramLayer'
import { usePointerInteractions } from './usePointerInteractions'
import { drawShardGirl } from './drawShardGirl'
import { Glitch } from './glitch'
import { GlitchPainter } from './glitchPaint'

interface Props {
  controller?: MascotController
  size?: number
  /** Desktop pet window: the window owns pointer handling, so the HUD's poke/drag handlers are off. */
  pet?: boolean
}

function readColors(): HoloColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

export function CanvasMascot({ controller = mascotController, size = 260, pet = false }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useFakeVisemes(controller)
  const pointer = usePointerInteractions(ref)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    const holo = new HologramLayer()
    const glitch = new Glitch()
    let painter: GlitchPainter | null = null
    let lastMood = ''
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
        glitch.trigger(1)
      }
      const mood = `${s.state}/${s.emotion}`
      if (mood !== lastMood) {
        if (lastMood) glitch.trigger(0.8)
        lastMood = mood
      }
      glitch.update(dt, s.state !== 'sleeping')
      const k = 1 - Math.exp(-dt * 10)
      look.x += (s.lookX - look.x) * k
      look.y += (s.lookY - look.y) * k

      ctx.clearRect(0, 0, size, size)
      const busy = s.state === 'thinking' ? 1.5 : s.isTalking ? 1 : s.state === 'sleeping' ? -0.4 : 0
      holo.update(dt, busy)
      holo.drawBack(ctx, size, size, colors, t)
      if (glitch.active) {
        painter ??= new GlitchPainter(size, dpr)
        drawShardGirl(painter.begin(), size, size, s, colors, t, look, blinkT, t - pokeAt)
        painter.paint(ctx, glitch, colors)
      } else {
        drawShardGirl(ctx, size, size, s, colors, t, look, blinkT, t - pokeAt)
      }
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
      {...(pet ? {} : pointer)}
    />
  )
}
