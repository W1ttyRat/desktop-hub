import { useEffect, useRef, useSyncExternalStore } from 'react'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { HologramLayer, type HoloColors } from './HologramLayer'
import { usePointerInteractions } from './usePointerInteractions'
import { drawShardGirl } from './drawShardGirl'
import { Glitch } from './glitch'
import { GlitchPainter } from './glitchPaint'
import { MASCOT_ASPECT, MASCOT_HEIGHTS, RigSmoother, rigFor, type MascotPlace } from '@shared/rig'

interface Props {
  controller?: MascotController
  /** Character height in px; defaults to the size setting for `place`. The width is height / MASCOT_ASPECT. */
  size?: number
  place?: MascotPlace
  /** Desktop pet window: the window owns pointer handling, so the HUD's poke/drag handlers are off. */
  pet?: boolean
  /** Frame cap (0 = every display frame). Drawing also pauses while the window is hidden. */
  fps?: number
}

function readColors(): HoloColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

export function CanvasMascot({ controller = mascotController, size: sizeProp, place = 'panel', pet = false, fps = 0 }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useFakeVisemes(controller)
  const pointer = usePointerInteractions(ref)
  const scale = useSyncExternalStore(controller.subscribe, () => controller.getInputs().scale)
  const size = sizeProp ?? MASCOT_HEIGHTS[place][scale]
  const width = Math.round(size / MASCOT_ASPECT)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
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
    const smoother = new RigSmoother()
    let last = performance.now()
    let frame = 0
    let raf = 0

    const minGap = fps > 0 ? 1000 / fps - 2 : 0
    const loop = (now: number): void => {
      if (document.hidden || now - last < minGap) {
        raf = requestAnimationFrame(loop)
        return
      }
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

      ctx.clearRect(0, 0, width, size)
      const busy = s.state === 'thinking' ? 1.5 : s.isTalking ? 1 : s.state === 'sleeping' ? -0.4 : 0
      holo.update(dt, busy)
      holo.drawBack(ctx, width, size, colors, t)
      // Phase 29: limbs follow the rig (eased toward the pose's keyframes); facing mirrors the whole figure.
      const rig = smoother.update(rigFor(s.pose, t), dt)
      const drawPosed = (target: CanvasRenderingContext2D): void => {
        target.save()
        target.translate(width / 2, 0)
        target.scale(s.facing, 1)
        target.translate(-width / 2, 0)
        drawShardGirl(target, width, size, s, colors, t, look, blinkT, t - pokeAt, rig)
        target.restore()
      }
      if (glitch.active) {
        painter ??= new GlitchPainter(width, size, dpr)
        drawPosed(painter.begin())
        painter.paint(ctx, glitch, colors)
      } else {
        drawPosed(ctx)
      }
      holo.drawFront(ctx, width, size, colors, t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [controller, size, width, fps])

  return (
    <canvas
      ref={ref}
      className="mascot-canvas"
      style={{ width, height: size }}
      {...(pet ? {} : pointer)}
    />
  )
}
