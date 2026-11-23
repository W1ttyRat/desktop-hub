import type { MascotInputs } from '@shared/mascot'
import type { Rig } from '@shared/rig'
import type { Picture } from './characters'
import { pictureBox } from './pictureLayout'

/**
 * Draws an AI-drawn character picture (a single still) with life added by transforms only: breathing, talk bounce,
 * walk bob, hops and lean from the pose rig, a sleepy tilt, and a wobble on poke. Facing and the glitch/zap effects
 * are applied by the caller, the same as for the code-drawn figure.
 */
export function drawPicture(
  ctx: CanvasRenderingContext2D,
  pic: Picture,
  width: number,
  size: number,
  s: MascotInputs,
  t: number,
  look: { x: number; y: number },
  pokeAge: number,
  rig: Rig
): void {
  const box = pictureBox(width, size, pic.img.naturalWidth, pic.img.naturalHeight)
  const feetX = width / 2
  const feetY = box.y + box.h
  const u = width * 0.3 // rig units (head width) in px, as the code-drawn figure uses

  const asleep = s.state === 'sleeping' || s.pose === 'sleep'
  const breathe = Math.sin(t * (asleep ? 1.2 : 2.2)) * (asleep ? 0.02 : 0.012)
  const moving = s.pose === 'walk' || s.pose === 'run'
  const bob = moving ? Math.abs(Math.sin(t * (s.pose === 'run' ? 12 : 8))) * size * 0.015 : 0
  const talk = s.isTalking ? Math.abs(Math.sin(t * 9)) * 0.012 * (s.visemeIndex > 0 ? 1 : 0.4) : 0
  const happy = s.emotion === 'happy' || s.state === 'happy' ? Math.max(0, Math.sin(t * 5)) * size * 0.01 : 0
  const wobble = pokeAge >= 0 && pokeAge < 1 ? Math.sin(pokeAge * 30) * 0.08 * Math.exp(-pokeAge * 5) : 0
  const lean = rig.lean * 0.5 + wobble + (asleep ? 0.07 : 0) + look.x * 0.03

  ctx.save()
  ctx.translate(feetX + look.x * 2, feetY - rig.lift * u - bob - happy)
  ctx.rotate(lean)
  ctx.scale(1 - breathe * 0.5 + talk * 0.5, 1 + breathe + talk)
  if (asleep) ctx.globalAlpha *= 0.85
  ctx.drawImage(pic.img, box.x - feetX, -box.h, box.w, box.h)
  ctx.restore()
}
