import { MASCOT_ASPECT } from '@shared/rig'
import { getCharacter, pictureOf } from './characters'
import { hitMask, pictureBox } from './pictureLayout'
import { spriteHit } from './spritePlayer'

/**
 * The pet's hit area: the drawn pixels. For the sprite Shard it is the alpha of the frame the player drew last
 * (phase 33); for the picture characters the picture's alpha mask. `height` is the character's height in px, standing
 * at the bottom centre of a square window of `size` px. Nothing is grabbable until a frame has been drawn.
 */
export function isOverMascot(x: number, y: number, size: number, height: number = size, facing: 1 | -1 = 1): boolean {
  const cw = height / MASCOT_ASPECT
  const nx = (x - (size - cw) / 2) / cw
  const ny = (y - (size - height)) / height
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return false
  const cx = (facing === 1 ? nx : 1 - nx) * cw
  const cy = ny * height
  const pic = pictureOf(getCharacter())
  if (pic) return hitMask(pic.mask, pictureBox(cw, height, pic.img.naturalWidth, pic.img.naturalHeight), cx, cy)
  return spriteHit(cx, cy) === true
}
