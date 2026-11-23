import { MASCOT_ASPECT, shardSilhouette } from '@shared/rig'
import { getCharacter, pictureOf } from './characters'
import { hitMask, pictureBox } from './pictureLayout'

const SIL = shardSilhouette()

/**
 * The pet's hit area (phases 29, 32): the slim full-body silhouette (head and crest ellipse, shoulders/torso box,
 * legs box; numbers from `shardSilhouette`) of a character `height` px tall, standing at the bottom centre of a
 * square window of `size` px.
 */
export function isOverMascot(x: number, y: number, size: number, height: number = size, facing: 1 | -1 = 1): boolean {
  const cw = height / MASCOT_ASPECT
  const nx = (x - (size - cw) / 2) / cw
  const ny = (y - (size - height)) / height
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return false
  // AI-drawn characters: the picture's own alpha (pose transforms are small, so the resting box is used).
  const pic = pictureOf(getCharacter())
  if (pic) return hitMask(pic.mask, pictureBox(cw, height, pic.img.naturalWidth, pic.img.naturalHeight), (facing === 1 ? nx : 1 - nx) * cw, ny * height)
  const { head, torso, legs } = SIL
  const ex = (nx - head.cx) / head.rx
  const ey = (ny - head.cy) / head.ry
  if (ex * ex + ey * ey <= 1) return true // head + crest
  if (ny >= torso.y0 && ny <= torso.y1 && nx >= torso.x0 && nx <= torso.x1) return true // torso + arms
  return ny > legs.y0 && nx >= legs.x0 && nx <= legs.x1 // legs
}
