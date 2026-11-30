import { HEAD_FRAC } from '@shared/mascot/bond'
import { CANVAS_BLEED, MASCOT_ASPECT } from '@shared/mascot/rig'
import { live2dHit } from './live2d/live2dPlayer'
import { spriteHit } from './spritePlayer'

/** Phase 72: is `y` (window px) at head height? The figure stands at the bottom of the window. */
export const isAtHead = (y: number, size: number, height: number = size): boolean => y - (size - height) <= height * HEAD_FRAC

/**
 * The pet's hit area: the drawn pixels, i.e. the alpha of the frame the sprite player drew last (phase 33) or of the Live2D figure (phase 40). `height` is the character's height in px, standing
 * at the bottom centre of a square window of `size` px. Nothing is grabbable until a frame has been drawn.
 */
export function isOverMascot(x: number, y: number, size: number, height: number = size, facing: 1 | -1 = 1): boolean {
  const cw = height / MASCOT_ASPECT
  const nx = (x - (size - cw) / 2) / cw
  const ny = (y - (size - height)) / height
  if (nx < -CANVAS_BLEED || nx > 1 + CANVAS_BLEED || ny < 0 || ny > 1) return false
  const cx = (facing === 1 ? nx : 1 - nx) * cw
  const cy = ny * height
  return (live2dHit(cx, cy) ?? spriteHit(cx, cy)) === true
}
