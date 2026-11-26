import { useEffect, useRef, useSyncExternalStore } from 'react'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { HologramLayer, type HoloColors } from './HologramLayer'
import { usePointerInteractions } from './usePointerInteractions'
import { clearLive2dHit, drawLive2d, live2dClipReady } from './live2d/live2dPlayer'
import { drawSprite, isPacked, stripSet } from './spritePlayer'
import { getArtStyle } from './artStyle'
import { getHologram } from './holoSetting'
import { getCharacter } from './characters'
import { Glitch } from './glitch'
import { GlitchPainter } from './glitchPaint'
import { themeKeys } from '@shared/recolor'
import { isLive2dCharacter, LIVE2D_FALLBACK, usesStrip } from '@shared/live2d'
import { ClipPlayback, clipFor, clipMotion } from '@shared/sprites'
import { SHARD_AXIS_FRAC } from '@shared/sprites'
import { GROUND, MASCOT_ASPECT, MASCOT_HEIGHTS, type MascotPlace } from '@shared/rig'
import { paintGap, paintReveal, zapLook, type ZapSource } from './zapPaint'

interface Props {
  controller?: MascotController
  /** Character height in px; defaults to the size setting for `place`. The width is height / MASCOT_ASPECT. */
  size?: number
  place?: MascotPlace
  /** Desktop pet window: the window owns pointer handling, so the HUD's poke/drag handlers are off. */
  pet?: boolean
  /** Frame cap (0 = every display frame). Drawing also pauses while the window is hidden. */
  fps?: number
  /** Phase 30: zap effect source (roaming layer, pet window). Null/absent = nothing extra is drawn. */
  zap?: ZapSource
}

function readColors(): HoloColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

export function SpriteMascot({ controller = mascotController, size: sizeProp, place = 'panel', pet = false, fps = 0, zap }: Props): React.JSX.Element {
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
    const playback = new ClipPlayback()
    let lastModel = ''
    let lastPoke = controller.getInputs().poke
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
      if (s.poke !== lastPoke) {
        lastPoke = s.poke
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
      const zv = zap?.view() ?? null
      const showHolo = getHologram()
      if (showHolo && zv?.phase !== 'gap') holo.drawBack(ctx, width, size, colors, t)
      const calm = zap?.calm ?? false
      const look2 = zv ? zapLook(zv, calm) : null
      const feetY = size * GROUND
      const drawPosed = (target: CanvasRenderingContext2D): void => {
        target.save()
        if (look2 && look2.sx !== 1) {
          target.translate(width / 2, feetY)
          target.scale(look2.sx, look2.sy)
          target.translate(-width / 2, -feetY)
        }
        target.translate(width / 2, 0)
        target.scale(s.facing, 1)
        target.translate(-width / 2, 0)
        // Baked sprite strips, or the Live2D model (phase 40). Nothing is drawn while a clip or the model loads.
        {
          const character = getCharacter()
          const pick = clipFor(s.state, s.emotion, s.pose)
          playback.set(pick.clip, pick.rate, t)
          const cur = playback.at(t)
          const style = getArtStyle(character)
          // The model stays up until the strip has loaded, so a switch to perch or sleep never shows an empty frame.
          const strip =
            style === 'live2d' &&
            isLive2dCharacter(character) &&
            usesStrip(character, cur.clip, isPacked(character, cur.clip), live2dClipReady(character, cur.clip)) &&
            stripSet(character, LIVE2D_FALLBACK).get(cur.clip, t) !== null
          const live =
            style === 'live2d' && isLive2dCharacter(character) && !strip
              ? drawLive2d(target, {
                  char: character,
                  inputs: s,
                  clip: cur.clip,
                  rate: pick.rate,
                  motion: clipMotion(cur.clip, t),
                  width,
                  size,
                  dpr,
                  now: t,
                  jumping: zv !== null
                })
              : null
          if (live) {
            if (live !== 'loading' && live !== lastModel) {
              // A glitch covers the swap between a character's models (standing, walking, seated).
              if (lastModel) glitch.trigger(0.8)
              lastModel = live
            }
            target.restore()
            return
          }
          clearLive2dHit()
          drawSprite(
            target,
            {
              char: character,
              style: style === 'live2d' ? LIVE2D_FALLBACK : style,
              theme: themeKeys(colors.primary, colors.secondary, colors.glow),
              clip: cur.clip,
              frame: cur.frame,
              width,
              size,
              dpr,
              now: t,
              look: { x: look.x, y: look.y }
            },
            SHARD_AXIS_FRAC,
            GROUND
          )
        }
        target.restore()
      }
      if (zv && look2) {
        // Phase 30: the zap beats draw the whole figure through the glitch painter; the gap draws only static.
        if (zv.phase === 'gap') paintGap(ctx, width, size, feetY, colors, calm)
        else {
          glitch.trigger(look2.glitch)
          painter ??= new GlitchPainter(width, size, dpr)
          drawPosed(painter.begin())
          ctx.save()
          ctx.globalAlpha = look2.alpha
          if (look2.reveal < 1) {
            ctx.beginPath()
            ctx.rect(0, 0, width, size * look2.reveal)
            ctx.clip()
          }
          painter.paint(ctx, glitch, colors)
          ctx.restore()
          if (zv.phase === 'in') paintReveal(ctx, width, size, feetY, colors, zv, look2, calm)
        }
      } else if (glitch.active) {
        painter ??= new GlitchPainter(width, size, dpr)
        drawPosed(painter.begin())
        painter.paint(ctx, glitch, colors)
      } else {
        drawPosed(ctx)
      }
      if (showHolo && (!zv || zv.phase !== 'gap')) holo.drawFront(ctx, width, size, colors, t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [controller, size, width, fps, zap])

  return (
    <canvas
      ref={ref}
      className="mascot-canvas"
      style={{ width, height: size }}
      {...(pet ? {} : pointer)}
    />
  )
}
