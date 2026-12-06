import { FrameLimiter } from '@shared/mascot/frameLimiter'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { mascotController, MascotController, useFakeVisemes } from './MascotController'
import { usePointerInteractions } from './usePointerInteractions'
import { clearLive2dHit, drawLive2d, live2dAnchor, live2dFx, live2dClipReady } from './live2d/live2dPlayer'
import { drawSprite, isPacked, spriteFigure, stripSet } from './spritePlayer'
import { getArtStyle } from './artStyle'
import { getCharacter } from './characters'
import { Glitch } from './glitch'
import { GlitchPainter } from './glitchPaint'
import { patFx } from '@shared/mascot/bond'
import { presentMedia } from '@shared/pet/media'
import { drawMediaFx, drawMoodFx } from './effects'
import { loadCalm, loadSignatureFx, petFps } from './roamSettings'
import { paintSignature, type FigureAnchor } from './signaturePaint'
import { signatureOf } from './packs'
import { DEFAULT_CHARACTER, isBuiltinCharacter } from './pictureLayout'
import { Signature, signatureMood, stillFrame } from '@shared/mascot/signature'
import { isMood, moodFrame, zzzFx, type MoodFrame } from '@shared/mascot/mood'
import { nowPlaying } from './mediaState'
import { themeKeys } from '@shared/mascot/recolor'
import { isLive2dCharacter, isSeatedModel, LIVE2D_FALLBACK, usesStrip } from '@shared/mascot/live2d'
import { ClipPlayback, clipFor, clipMotion } from '@shared/mascot/sprites'
import { SHARD_AXIS_FRAC } from '@shared/mascot/sprites'
import { GROUND, MASCOT_ASPECT, canvasBleed, type MascotPlace } from '@shared/mascot/rig'
import { useDpr } from './useDpr'
import { paintGap, paintReveal, zapLook, type MascotColors, type ZapSource } from './zapPaint'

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

function readColors(): MascotColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string): string => cs.getPropertyValue(n).trim() || d
  return { primary: v('--primary', '#a56bff'), secondary: v('--secondary', '#4dffc3'), glow: v('--glow', '#a56bff88') }
}

export function SpriteMascot({ controller = mascotController, size: sizeProp, place = 'panel', pet = false, fps = 0, zap }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  // Kept across restarts of the draw loop (size, controller), so mood variants keep alternating.
  const playbackRef = useRef<ClipPlayback | null>(null)
  useFakeVisemes(controller)
  const pointer = usePointerInteractions(ref)
  const placeSize = useSyncExternalStore(controller.subscribe, () => controller.getInputs().sizes[place])
  const size = sizeProp ?? placeSize
  const dpr = useDpr()
  const width = Math.round(size / MASCOT_ASPECT)
  // The canvas is wider than the figure box so tilted hair is not cut; negative margins keep the layout at `width`.
  const bleed = canvasBleed(width, dpr)
  const fullWidth = width + 2 * bleed

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = Math.round(fullWidth * dpr)
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)
    ctx.translate(bleed, 0) // x = 0 stays the figure box's left edge

    const glitch = new Glitch()
    let painter: GlitchPainter | null = null
    let lastMood = ''
    let colors = readColors()
    let calmMood = loadCalm()
    let signatureOn = loadSignatureFx()
    const signature = new Signature()
    const look = { x: 0, y: 0 }
    const playback = (playbackRef.current ??= new ClipPlayback())
    let lastModel = ''
    let lastPoke = controller.getInputs().poke
    let lastPat = controller.getInputs().pat
    let patAt = -Infinity
    let last = performance.now()
    let frame = 0
    let raf = 0

    const limiter = new FrameLimiter(fps)
    const loop = (now: number): void => {
      if (fps > 0) limiter.setFps(petFps())
      if (document.hidden) {
        limiter.reset()
        raf = requestAnimationFrame(loop)
        return
      }
      if (!limiter.shouldRun(now)) {
        raf = requestAnimationFrame(loop)
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      // Only the in-app mascot picks media up here; the pet gets its pose from main, tests their own.
      const s = presentMedia(controller.getInputs(), controller === mascotController ? nowPlaying.kind : 'none')
      if (frame++ % 60 === 0) {
        colors = readColors()
        calmMood = loadCalm()
        signatureOn = loadSignatureFx()
      }
      if (s.poke !== lastPoke) {
        lastPoke = s.poke
        glitch.trigger(1)
      }
      if (s.pat !== lastPat) {
        lastPat = s.pat
        patAt = t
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

      ctx.clearRect(-bleed, 0, fullWidth, size)
      const zv = zap?.view() ?? null
      const calm = zap?.calm ?? false
      const look2 = zv ? zapLook(zv, calm) : null
      const feetY = size * GROUND
      let playing: MoodFrame | null = null
      // Calm mode shows a still picture of the effect.
      const moving = signature.step(s, dt)
      const effect = !signatureOn ? null : calmMood ? stillFrame(signatureMood(s)) : moving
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
          // A saved pack before the pack list has arrived: nothing yet, rather than someone else.
          if (!isBuiltinCharacter(character) && !isLive2dCharacter(character)) {
            clearLive2dHit()
            target.restore()
            return
          }
          // Whose strips are drawn when the model cannot be: a pack has none of its own.
          const art = isBuiltinCharacter(character) ? character : DEFAULT_CHARACTER
          const pick = clipFor(s.state, s.emotion, s.pose)
          playback.set(pick.clip, pick.rate, t)
          const cur = playback.at(t)
          playing = isMood(cur.clip) ? moodFrame(cur.clip, playback.variant, playback.elapsed(t), calmMood) : null
          const motion = playing?.motion ?? clipMotion(cur.clip, t)
          const style = getArtStyle(character)
          // The model stays up until the strip has loaded, so a switch to perch or sleep never shows an empty frame.
          const strip =
            style === 'live2d' &&
            isLive2dCharacter(character) &&
            usesStrip(character, cur.clip, art === character && isPacked(art, cur.clip), live2dClipReady(character, cur.clip)) &&
            stripSet(art, LIVE2D_FALLBACK).get(cur.clip, t) !== null
          const live =
            style === 'live2d' && isLive2dCharacter(character) && !strip
              ? drawLive2d(target, {
                  char: character,
                  owner: controller,
                  inputs: s,
                  clip: cur.clip,
                  rate: pick.rate,
                  motion,
                  face: playing?.face,
                  calm: calmMood,
                  width,
                  bleed,
                  size,
                  dpr,
                  now: t,
                  jumping: zv !== null
                })
              : null
          if (live) {
            const anchor = live === 'loading' ? null : live2dAnchor()
            if (effect && anchor && live !== 'loading') paintSignature(target, signatureOf(character), anchor, effect, isSeatedModel(live))
            if (live !== 'loading' && live !== lastModel) {
              // A glitch covers the swap between a character's models (standing, walking, seated).
              if (lastModel) glitch.trigger(0.8)
              lastModel = live
            }
            target.restore()
            return
          }
          clearLive2dHit()
          const drawn = drawSprite(
            target,
            {
              char: art,
              style: style === 'live2d' ? LIVE2D_FALLBACK : style,
              theme: themeKeys(colors.primary, colors.secondary, colors.glow),
              clip: cur.clip,
              frame: cur.frame,
              motion,
              width,
              size,
              dpr,
              now: t,
              look: { x: look.x, y: look.y }
            },
            SHARD_AXIS_FRAC,
            GROUND
          )
          const fig = effect && drawn ? spriteFigure() : null
          if (effect && fig) {
            const anchor: FigureAnchor = {
              x: width * SHARD_AXIS_FRAC,
              headX: fig.headX,
              top: fig.top,
              bottom: fig.bottom,
              motion: fig.motion ?? { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 },
              pivotY: feetY,
              size,
              lie: 0
            }
            const seated = (cur.clip === 'perch' || cur.clip === 'perch_music') && isPacked(art, cur.clip)
            paintSignature(target, signatureOf(art), anchor, effect, seated)
          }
        }
        target.restore()
      }
      if (zv && look2) {
        // Phase 30: the zap beats draw the whole figure through the glitch painter; the gap draws only static.
        if (zv.phase === 'gap') paintGap(ctx, width, size, feetY, colors, calm)
        else {
          glitch.trigger(look2.glitch)
          painter ??= new GlitchPainter(width, bleed, size, dpr)
          drawPosed(painter.begin())
          ctx.save()
          ctx.globalAlpha = look2.alpha
          if (look2.reveal < 1) {
            ctx.beginPath()
            ctx.rect(-bleed, 0, fullWidth, size * look2.reveal)
            ctx.clip()
          }
          painter.paint(ctx, glitch, colors)
          ctx.restore()
          if (zv.phase === 'in') paintReveal(ctx, width, size, feetY, colors, zv, look2, calm)
        }
      } else if (glitch.active) {
        painter ??= new GlitchPainter(width, bleed, size, dpr)
        drawPosed(painter.begin())
        painter.paint(ctx, glitch, colors)
      } else {
        drawPosed(ctx)
      }
      if (!zv) {
        drawMediaFx(ctx, s.pose, t, width, size, bleed, colors)
        // The cast: TypeScript does not see the assignment inside `drawPosed`.
        const shown = playing as MoodFrame | null
        if (shown) drawMoodFx(ctx, shown.fx, s.facing, width, size, colors)
        const asleep = s.state === 'sleeping' || s.pose === 'sleep' || s.pose === 'laydown_sleep'
        if (!calmMood) drawMoodFx(ctx, [...(asleep ? zzzFx(t, s.pose.startsWith('laydown')) : []), ...live2dFx()], s.facing, width, size, colors)
        if (!calmMood) drawMoodFx(ctx, patFx(t - patAt, s.patLevel), s.facing, width, size, colors)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [controller, size, width, bleed, fullWidth, dpr, fps, zap])

  return (
    <canvas
      ref={ref}
      className="mascot-canvas"
      style={{ width: fullWidth, height: size, margin: `0 ${-bleed}px` }}
      {...(pet ? {} : pointer)}
    />
  )
}
