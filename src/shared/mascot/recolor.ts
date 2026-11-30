/**
 * Phase 33: theme recolouring of baked sprites. The art is drawn in three fixed key colours (primary, secondary,
 * glow). Smooth strips come with a tint mask (R/G/B = coverage of primary/secondary/glow, edges included): a pixel
 * becomes `base + coverage * (theme - key)`, which is exact for flat key fills and blends antialiased edges, so no
 * wrong-theme fringe stays. Pixel strips are hard-snapped to a palette, so palette entries swap directly.
 */
import type { PaletteEntry } from './sprites'

export interface Rgb {
  r: number
  g: number
  b: number
}

export interface ThemeKeys {
  primary: Rgb
  secondary: Rgb
  glow: Rgb
}

/** The key colours the art is drawn with (mid brightness, far from ink and skin). */
export const KEY = {
  primary: { r: 0, g: 190, b: 255 },
  secondary: { r: 255, g: 40, b: 200 },
  glow: { r: 140, g: 255, b: 255 }
} as const satisfies ThemeKeys

const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v)

/** `#rgb`, `#rrggbb`, `#rrggbbaa` or `rgb(a)(r, g, b[, a])` (alpha ignored); anything else gives `fallback`. */
export function parseColor(s: string, fallback: Rgb = KEY.primary): Rgb {
  const f = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(s.trim())
  if (f) return { r: clamp(Math.round(+f[1])), g: clamp(Math.round(+f[2])), b: clamp(Math.round(+f[3])) }
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s.trim())
  if (!m) return fallback
  let h = m[1]
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) }
}

export function themeKeys(primary: string, secondary: string, glow: string): ThemeKeys {
  return { primary: parseColor(primary, KEY.primary), secondary: parseColor(secondary, KEY.secondary), glow: parseColor(glow, KEY.glow) }
}

/** Cache key for a theme. */
export const themeId = (t: ThemeKeys): string => [t.primary, t.secondary, t.glow].map((c) => `${c.r},${c.g},${c.b}`).join('|')

/** Recolours straight-alpha RGBA `base` in place through the Smooth tint mask (same size, RGBA, R/G/B = coverage). */
export function recolorSmooth(base: Uint8ClampedArray, mask: Uint8ClampedArray, t: ThemeKeys): void {
  const dp = [t.primary.r - KEY.primary.r, t.primary.g - KEY.primary.g, t.primary.b - KEY.primary.b]
  const ds = [t.secondary.r - KEY.secondary.r, t.secondary.g - KEY.secondary.g, t.secondary.b - KEY.secondary.b]
  const dg = [t.glow.r - KEY.glow.r, t.glow.g - KEY.glow.g, t.glow.b - KEY.glow.b]
  for (let i = 0; i < base.length; i += 4) {
    const a = base[i + 3]
    if (a === 0) continue
    const cp = mask[i]
    const cs = mask[i + 1]
    const cg = mask[i + 2]
    if (cp === 0 && cs === 0 && cg === 0) continue
    // coverage is relative to the pixel area; the straight colour needs it relative to the opaque part
    const norm = 255 / a
    const kp = Math.min(1, (cp / 255) * norm)
    const ks = Math.min(1, (cs / 255) * norm)
    const kg = Math.min(1, (cg / 255) * norm)
    for (let c = 0; c < 3; c++) base[i + c] = clamp(base[i + c] + kp * dp[c] + ks * ds[c] + kg * dg[c])
  }
}

const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => ({ r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k })
const BLACK: Rgb = { r: 0, g: 0, b: 0 }
const WHITE: Rgb = { r: 255, g: 255, b: 255 }

/** The theme colour a palette role stands for (null = fixed colour, unchanged). */
export function roleColor(role: PaletteEntry['role'], t: ThemeKeys): Rgb | null {
  switch (role) {
    case 'primary':
      return t.primary
    case 'primaryShade':
      return mixRgb(t.primary, BLACK, 0.3)
    case 'primaryLit':
      return mixRgb(t.primary, WHITE, 0.45)
    case 'secondary':
      return t.secondary
    case 'secondaryShade':
      return mixRgb(t.secondary, BLACK, 0.3)
    case 'glow':
      return t.glow
    default:
      return null
  }
}

/** Swaps every pixel that exactly equals a themed palette entry. Straight-alpha RGBA, in place. */
export function recolorPixel(data: Uint8ClampedArray, palette: readonly PaletteEntry[], t: ThemeKeys): void {
  const map = new Map<number, Rgb>()
  for (const e of palette) {
    const c = roleColor(e.role, t)
    if (c) map.set((e.rgb[0] << 16) | (e.rgb[1] << 8) | e.rgb[2], c)
  }
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const c = map.get((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
    if (!c) continue
    data[i] = Math.round(c.r)
    data[i + 1] = Math.round(c.g)
    data[i + 2] = Math.round(c.b)
  }
}
