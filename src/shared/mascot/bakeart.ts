/**
 * Phase 37c: pure helpers of the Smooth / Pixel bake that derives from the packed Illustrated strips
 * (`scripts/bake-mascot.ts`): edge despill, alpha clean-up, alpha-weighted downscale, a deterministic median-cut
 * palette per character and nearest-colour quantizing (no dither) with an outline only where the art has none.
 * Straight-alpha RGBA bytes, no canvas, so everything is testable. Relative imports only (runs under tsx).
 */
import type { PaletteEntry } from './sprites'
import { rgb2hsv } from './aiart'

type Rgb3 = [number, number, number]

/**
 * Removes the chroma-key spill on the silhouette edge: opaque pixels within `radius` px of a transparent one that lean
 * magenta (min(r,b) above g) lose that excess. Interior colours (a magenta collar) are untouched. In place.
 */
export function despillEdge(d: Uint8ClampedArray, w: number, h: number, radius = 2, strength = 0.85): void {
  const edge = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] < 255) {
        for (let dy = -radius; dy <= radius; dy++)
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x + dx
            const ny = y + dy
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) edge[ny * w + nx] = 1
          }
      }
    }
  for (let i = 0; i < w * h; i++) {
    if (!edge[i] || !d[i * 4 + 3]) continue
    const r = d[i * 4]
    const g = d[i * 4 + 1]
    const b = d[i * 4 + 2]
    const m = Math.min(r, b)
    if (m <= g) continue
    const cut = (m - g) * strength
    d[i * 4] = r - cut
    d[i * 4 + 2] = b - cut
  }
}

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Soft edge clean-up: a 3x3 blur of alpha is pushed through a smoothstep (kills faint 1 px lines and fuzz, softens
 * stair-steps; interior stays opaque), then small loose specks are dropped (any 4-connected blob under `minArea` px,
 * and blobs touching the left/right cell border that are under `edgeFrac` of the largest = neighbour-cell slivers).
 * Colour of kept pixels is not changed. In place.
 */
export function cleanAlpha(d: Uint8ClampedArray, w: number, h: number, minArea = 24, edgeFrac = 0.12): void {
  const n = w * h
  const blur = new Float32Array(n)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      let wt = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const k = dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1
          s += d[(ny * w + nx) * 4 + 3] * k
          wt += k
        }
      blur[y * w + x] = s / wt / 255
    }
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3] / 255
    // never raise alpha, only shape the soft rim: min(original, curve of blurred)
    const out = Math.min(a, smoothstep(0.2, 0.8, blur[i]))
    d[i * 4 + 3] = Math.round(out * 255)
  }
  // loose specks
  const lab = new Int32Array(n)
  const comps: { px: number[]; edge: boolean }[] = []
  const stack: number[] = []
  for (let s = 0; s < n; s++) {
    if (lab[s] || d[s * 4 + 3] === 0) continue
    const c = { px: [] as number[], edge: false }
    comps.push(c)
    lab[s] = comps.length
    stack.push(s)
    while (stack.length) {
      const i = stack.pop() as number
      c.px.push(i)
      const x = i % w
      if (x === 0 || x === w - 1) c.edge = true
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1])
        if (j >= 0 && !lab[j] && d[j * 4 + 3] > 0) (lab[j] = comps.length), stack.push(j)
    }
  }
  const biggest = comps.reduce((m, c) => Math.max(m, c.px.length), 0)
  for (const c of comps) {
    const drop = c.px.length < minArea || (c.edge && c.px.length < biggest * edgeFrac)
    if (drop) for (const i of c.px) d[i * 4 + 3] = 0
  }
}

/**
 * Drops thin neutral-gray lines (the faint ledge remnant of a perched figure): runs of at most `maxThick` rows in
 * which more than `frac` of the cell width is mid-gray. Only where it floats free (clear rows above and below), only for perch clips. In place.
 */
export function removeThinLines(d: Uint8ClampedArray, w: number, h: number, frac = 0.15, maxThick = 5): void {
  const wide: boolean[] = []
  for (let y = 0; y < h; y++) {
    let c = 0
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const r = d[i]
      if (d[i + 3] > 40 && Math.max(r, d[i + 1], d[i + 2]) - Math.min(r, d[i + 1], d[i + 2]) < 26 && r > 70 && r < 220) c++
    }
    wide.push(c > w * frac)
  }
  for (let y = 0; y < h; ) {
    if (!wide[y]) {
      y++
      continue
    }
    let e = y
    while (e < h && wide[e]) e++
    if (e - y <= maxThick) {
      // only where the line floats free: nothing opaque just above or just below it (never through the figure itself)
      for (let r = y; r < e; r++)
        for (let x = 0; x < w; x++) {
          const above = y - 3 >= 0 ? d[((y - 3) * w + x) * 4 + 3] : 0
          const below = e + 2 < h ? d[((e + 2) * w + x) * 4 + 3] : 0
          if (above < 40 && below < 40) d[(r * w + x) * 4 + 3] = 0
        }
    }
    y = e
  }
}

/** Alpha-weighted box downscale by an integer factor `k` (w and h must be multiples of k). Straight-alpha result. */
export function boxDownscale(d: Uint8ClampedArray, w: number, h: number, k: number): Uint8ClampedArray {
  const ow = Math.floor(w / k)
  const oh = Math.floor(h / k)
  const out = new Uint8ClampedArray(ow * oh * 4)
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let dy = 0; dy < k; dy++)
        for (let dx = 0; dx < k; dx++) {
          const i = ((y * k + dy) * w + x * k + dx) * 4
          const al = d[i + 3]
          r += d[i] * al
          g += d[i + 1] * al
          b += d[i + 2] * al
          a += al
        }
      const o = (y * ow + x) * 4
      if (a > 0) {
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
      }
      out[o + 3] = Math.round(a / (k * k))
    }
  return out
}

/** Colour histogram (5 bits per channel) of the opaque pixels (alpha >= `threshold`) of several frames. */
export function histogram(frames: readonly Uint8ClampedArray[], threshold = 128): Map<number, number> {
  const hist = new Map<number, number>()
  for (const d of frames)
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < threshold) continue
      const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)
      hist.set(key, (hist.get(key) ?? 0) + 1)
    }
  return hist
}

interface Bucket {
  /** [key, count] */
  items: [number, number][]
}
const chan = (key: number, c: number): number => (c === 0 ? (key >> 10) & 31 : c === 1 ? (key >> 5) & 31 : key & 31)

/**
 * Deterministic median cut: `n` colours (count-weighted means of the final buckets) from a histogram. The bucket with
 * the biggest population x widest channel range is split at the count median along that channel; ties are broken by
 * the packed key, so the same input always gives the same palette (sorted dark to light).
 */
export function medianCut(hist: Map<number, number>, n: number): Rgb3[] {
  const all: [number, number][] = [...hist.entries()].sort((a, b) => a[0] - b[0])
  if (!all.length) return []
  const buckets: Bucket[] = [{ items: all }]
  const range = (b: Bucket): { c: number; span: number } => {
    let best = { c: 1, span: -1 }
    for (const c of [1, 0, 2]) {
      let lo = 31
      let hi = 0
      for (const [k] of b.items) {
        const v = chan(k, c)
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
      const span = (hi - lo) * (c === 1 ? 1.4 : c === 0 ? 1.1 : 0.9)
      if (span > best.span) best = { c, span }
    }
    return best
  }
  while (buckets.length < n) {
    let bi = -1
    let bs = 0
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i]
      if (b.items.length < 2) continue
      const pop = b.items.reduce((s, [, c]) => s + c, 0)
      const score = Math.sqrt(pop) * range(b).span
      if (score > bs) (bs = score), (bi = i)
    }
    if (bi < 0) break
    const b = buckets[bi]
    const { c } = range(b)
    const sorted = [...b.items].sort((p, q) => chan(p[0], c) - chan(q[0], c) || p[0] - q[0])
    const total = sorted.reduce((s, [, k]) => s + k, 0)
    let acc = 0
    let cut = 1
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i][1]
      cut = i + 1
      if (acc >= total / 2) break
    }
    buckets.splice(bi, 1, { items: sorted.slice(0, cut) }, { items: sorted.slice(cut) })
  }
  const cols: Rgb3[] = buckets.map((b) => {
    let r = 0
    let g = 0
    let bl = 0
    let t = 0
    for (const [k, cnt] of b.items) {
      r += chan(k, 0) * cnt
      g += chan(k, 1) * cnt
      bl += chan(k, 2) * cnt
      t += cnt
    }
    // 5-bit cell centre back to 8 bit
    return [Math.round((r / t) * 8 + 4), Math.round((g / t) * 8 + 4), Math.round((bl / t) * 8 + 4)] as Rgb3
  })
  return cols.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]) || a[0] - b[0] || a[1] - b[1])
}

/** Theme role of a palette colour, by hue like the Illustrated tint mask: cyan-ish primary, magenta-ish secondary. */
export function roleOf(rgb: Rgb3): PaletteEntry['role'] {
  const [hue, s, v] = rgb2hsv(rgb[0], rgb[1], rgb[2])
  if (s < 0.45 || v < 0.3) return 'fixed'
  if (hue >= 165 && hue <= 215) return v >= 0.6 ? 'primary' : 'primaryShade'
  if (hue >= 280 && hue <= 340) return v >= 0.6 ? 'secondary' : 'secondaryShade'
  return 'fixed'
}

export const INK: Rgb3 = [12, 10, 20]

/**
 * Per-character Pixel palette: entry 0 is the ink outline colour, then `size - 1` median-cut colours with theme roles.
 * Colours too close to ink are dropped from the cut (ink covers them), so the budget goes to real hues.
 */
export function buildPalette(frames: readonly Uint8ClampedArray[], size = 28): PaletteEntry[] {
  const hist = histogram(frames)
  for (const k of [...hist.keys()]) {
    const r = ((k >> 10) & 31) * 8 + 4
    const g = ((k >> 5) & 31) * 8 + 4
    const b = (k & 31) * 8 + 4
    if (r + g + b < 60) hist.delete(k)
  }
  const cols = medianCut(hist, size - 1)
  return [{ rgb: INK, role: 'fixed' }, ...cols.map((rgb) => ({ rgb, role: roleOf(rgb) }))]
}

const dist2 = (a: Rgb3, r: number, g: number, b: number): number => 2 * (r - a[0]) ** 2 + 4 * (g - a[1]) ** 2 + 3 * (b - a[2]) ** 2

/**
 * Snaps every pixel with alpha >= `threshold` to its nearest palette colour (no dither; ties to the lower index) and
 * makes the rest transparent. Where a transparent pixel touches an opaque one that is not already dark (luma < `dark`),
 * an ink outline pixel is added, so art with its own dark outline does not get a doubled one. Returns a new array.
 */
export function quantizeToPalette(d: Uint8ClampedArray, w: number, h: number, palette: readonly PaletteEntry[], threshold = 128, dark = 70): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d.length)
  const solid = new Uint8Array(w * h)
  const lumaOf = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] < threshold) continue
    let best = 0
    let bd = Infinity
    for (let p = 0; p < palette.length; p++) {
      const dd = dist2(palette[p].rgb, d[i * 4], d[i * 4 + 1], d[i * 4 + 2])
      if (dd < bd) (bd = dd), (best = p)
    }
    const c = palette[best].rgb
    solid[i] = 1
    lumaOf[i] = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
    out[i * 4] = c[0]
    out[i * 4 + 1] = c[1]
    out[i * 4 + 2] = c[2]
    out[i * 4 + 3] = 255
  }
  const ink = palette[0].rgb
  const add: number[] = []
  const bright = (j: number): boolean => solid[j] === 1 && lumaOf[j] >= dark
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (solid[i]) continue
      if ((x > 0 && bright(i - 1)) || (x < w - 1 && bright(i + 1)) || (y > 0 && bright(i - w)) || (y < h - 1 && bright(i + w))) add.push(i)
    }
  for (const i of add) {
    out[i * 4] = ink[0]
    out[i * 4 + 1] = ink[1]
    out[i * 4 + 2] = ink[2]
    out[i * 4 + 3] = 255
  }
  return out
}
