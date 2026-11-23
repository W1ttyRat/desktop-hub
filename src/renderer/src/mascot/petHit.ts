import { MASCOT_ASPECT } from '@shared/rig'

/**
 * The pet's hit area (phase 29): the full-body silhouette (head and crest ellipse, shoulders/torso box, legs box) of a
 * character `height` px tall, standing at the bottom centre of a square window of `size` px.
 */
export function isOverMascot(x: number, y: number, size: number, height: number = size): boolean {
  const cw = height / MASCOT_ASPECT
  const nx = (x - (size - cw) / 2) / cw
  const ny = (y - (size - height)) / height
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return false
  const ex = (nx - 0.5) / 0.44
  const ey = (ny - 0.22) / 0.2
  if (ex * ex + ey * ey <= 1) return true // head + crest
  if (ny >= 0.4 && ny <= 0.64 && nx >= 0.1 && nx <= 0.9) return true // torso + arms
  return ny > 0.64 && nx >= 0.27 && nx <= 0.73 // legs
}
