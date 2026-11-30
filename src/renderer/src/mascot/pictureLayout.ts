import type { Live2dCharacter } from '@shared/mascot/live2d'
import { GROUND } from '@shared/mascot/rig'
import { isPackId } from '@shared/packs/manifest'

/** Mascot characters: the sprite Shard (phase 33) and the AI-drawn pictures Volt and Nyx (cut from Gemini character sheets). */
export const MASCOT_CHARACTERS = ['shard', 'volt', 'nyx'] as const
/** The characters with art in the app; installed packs add Live2D-only ones. */
export type BuiltinCharacter = (typeof MASCOT_CHARACTERS)[number]
export type MascotCharacter = Live2dCharacter
export const DEFAULT_CHARACTER: BuiltinCharacter = 'shard'

export const CHARACTER_LABELS: Record<BuiltinCharacter, string> = {
  shard: 'Shard',
  volt: 'Volt',
  nyx: 'Nyx'
}

export const isBuiltinCharacter = (v: unknown): v is BuiltinCharacter => typeof v === 'string' && (MASCOT_CHARACTERS as readonly string[]).includes(v)
export const isMascotCharacter = (v: unknown): v is MascotCharacter => isBuiltinCharacter(v) || isPackId(v)

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Where a picture of `imgW` x `imgH` sits in a `width` x `size` mascot canvas: as tall as the canvas allows (soles on
 * the `GROUND` line), narrowed to the canvas width if needed, centred horizontally.
 */
export function pictureBox(width: number, size: number, imgW: number, imgH: number): Box {
  const feet = size * GROUND
  const maxH = feet * 0.98
  const h = Math.min(maxH, (width * imgH) / imgW)
  const w = (h * imgW) / imgH
  return { x: (width - w) / 2, y: feet - h, w, h }
}

/** A coarse alpha mask of a picture for hit-testing (1 = opaque enough to grab). */
export interface AlphaMask {
  w: number
  h: number
  bits: Uint8Array
}

export function maskFromAlpha(alpha: ArrayLike<number>, w: number, h: number, threshold = 40): AlphaMask {
  const bits = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) bits[i] = alpha[i] > threshold ? 1 : 0
  return { w, h, bits }
}

/** Is the point (x, y) in canvas px over an opaque pixel of the picture drawn in `box`? */
export function hitMask(mask: AlphaMask, box: Box, x: number, y: number): boolean {
  const u = (x - box.x) / box.w
  const v = (y - box.y) / box.h
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return false
  return mask.bits[Math.floor(v * mask.h) * mask.w + Math.floor(u * mask.w)] === 1
}
