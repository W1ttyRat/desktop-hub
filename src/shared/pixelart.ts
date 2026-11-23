/**
 * Phase 33: the Pixel art style. The Smooth drawing is rendered small, then every opaque pixel is snapped to this
 * fixed palette (alpha thresholded, no antialiasing) and a 1 px ink outline is added. Palette entries carry a role
 * so the player can swap theme colours by exact match (`recolorPixel`). Pure and tested.
 */
import type { PaletteEntry } from './sprites'

export const PIXEL_PALETTE: readonly PaletteEntry[] = [
  { rgb: [12, 10, 20], role: 'fixed' }, // 0 ink
  { rgb: [34, 29, 51], role: 'fixed' }, // 1 suit
  { rgb: [25, 21, 38], role: 'fixed' }, // 2 suit shade
  { rgb: [236, 232, 247], role: 'fixed' }, // 3 skin
  { rgb: [198, 192, 218], role: 'fixed' }, // 4 skin shade
  { rgb: [255, 255, 255], role: 'fixed' }, // 5 white
  { rgb: [208, 64, 127], role: 'fixed' }, // 6 tongue
  { rgb: [0, 190, 255], role: 'primary' }, // 7
  { rgb: [0, 140, 189], role: 'primaryShade' }, // 8
  { rgb: [0, 111, 148], role: 'primaryShade' }, // 9 deep
  { rgb: [255, 40, 200], role: 'secondary' }, // 10
  { rgb: [189, 30, 148], role: 'secondaryShade' }, // 11
  { rgb: [140, 255, 255], role: 'glow' } // 12
]

export const INK_INDEX = 0

/** Index of the palette entry nearest to a colour (weighted RGB distance, ties to the lower index). */
export function nearestIndex(r: number, g: number, b: number, palette: readonly PaletteEntry[] = PIXEL_PALETTE): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i].rgb
    const dr = r - pr
    const dg = g - pg
    const db = b - pb
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/**
 * Straight-alpha RGBA `data` (w x h): alpha >= `threshold` becomes opaque palette colours (un-premultiplying is not
 * needed for straight data), the rest transparent; then every transparent pixel next to an opaque one (4-neighbours)
 * becomes ink. Returns a new array.
 */
export function quantizeFrame(data: Uint8ClampedArray, w: number, h: number, threshold = 128, palette: readonly PaletteEntry[] = PIXEL_PALETTE, outline = true): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length)
  const solid = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < threshold) continue
    solid[i] = 1
    const c = palette[nearestIndex(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], palette)].rgb
    out[i * 4] = c[0]
    out[i * 4 + 1] = c[1]
    out[i * 4 + 2] = c[2]
    out[i * 4 + 3] = 255
  }
  if (!outline) return out
  const ink = palette[INK_INDEX].rgb
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (solid[i]) continue
      const near = (x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])
      if (!near) continue
      out[i * 4] = ink[0]
      out[i * 4 + 1] = ink[1]
      out[i * 4 + 2] = ink[2]
      out[i * 4 + 3] = 255
    }
  }
  return out
}
