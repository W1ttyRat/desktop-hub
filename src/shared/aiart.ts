/**
 * Phase 35: pure helpers of the AI art pack script (`scripts/pack-ai-art.ts`): chroma-key cut, figure box, feet/ledge
 * anchoring, tint mask and frame resampling. Operates on straight-alpha RGBA bytes so it is testable without canvas.
 * Relative imports only (the script runs under tsx, outside the Vite aliases).
 */

export type Rgb3 = [number, number, number]

/** Key colour = mean of the four corner pixels (the sheets are on a flat chroma background). */
export function keyFromCorners(d: Uint8ClampedArray | Uint8Array, w: number, h: number): Rgb3 {
  const pts = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3]
  ]
  const s: Rgb3 = [0, 0, 0]
  for (const [x, y] of pts) for (let c = 0; c < 3; c++) s[c] += d[(y * w + x) * 4 + c] / pts.length
  return s
}

export interface CutOpts {
  /** key distance: below `t0` fully transparent, above `t1` fully opaque (background region only) */
  t0?: number
  t1?: number
  /** enclosed pixels this close to the key are background holes (between arm and body) */
  hole?: number
}

/**
 * Removes the flat key background in place: only background connected to the image border (plus near-exact key holes)
 * goes, so costume colours near the key (Shard's magenta collar and boots) survive inside the outline. Soft edges are
 * un-mixed from the key. Returns the alpha plane (0..255).
 */
export function cutBackground(d: Uint8ClampedArray, w: number, h: number, key: Rgb3, o: CutOpts = {}): Uint8Array {
  const t0 = o.t0 ?? 40
  const t1 = o.t1 ?? 110
  const hole = o.hole ?? 30
  const n = w * h
  const dist = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const dr = d[i * 4] - key[0]
    const dg = d[i * 4 + 1] - key[1]
    const db = d[i * 4 + 2] - key[2]
    dist[i] = Math.sqrt(dr * dr + dg * dg + db * db)
  }
  const bg = new Uint8Array(n)
  const stack: number[] = []
  const push = (i: number): void => {
    if (!bg[i] && dist[i] < t1) {
      bg[i] = 1
      stack.push(i)
    }
  }
  for (let x = 0; x < w; x++) {
    push(x)
    push((h - 1) * w + x)
  }
  for (let y = 0; y < h; y++) {
    push(y * w)
    push(y * w + w - 1)
  }
  while (stack.length) {
    const i = stack.pop() as number
    const x = i % w
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (i >= w) push(i - w)
    if (i < n - w) push(i + w)
  }
  const alpha = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    let a = 1
    if (bg[i] || dist[i] < hole) a = Math.min(1, Math.max(0, (dist[i] - t0) / (t1 - t0)))
    alpha[i] = Math.round(a * 255)
    if (a < 1) {
      const safe = Math.max(a, 1e-3)
      for (let c = 0; c < 3; c++) {
        const v = (d[i * 4 + c] - key[c] * (1 - a)) / safe
        d[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v
      }
    }
    d[i * 4 + 3] = alpha[i]
  }
  return alpha
}

export interface Box {
  x0: number
  y0: number
  /** exclusive */
  x1: number
  y1: number
}

/** Pixels of the largest 4-connected blob of `alpha > thr` inside columns [x0, x1) (ignores specks and neighbour cells' spill). */
export function largestBlob(alpha: Uint8Array, w: number, h: number, x0: number, x1: number, thr = 128): Uint8Array {
  const lab = new Int32Array(w * h)
  let best = 0
  let bestN = 0
  let next = 0
  const stack: number[] = []
  for (let y = 0; y < h; y++)
    for (let x = x0; x < x1; x++) {
      const s = y * w + x
      if (lab[s] || alpha[s] <= thr) continue
      next++
      let cnt = 0
      lab[s] = next
      stack.push(s)
      while (stack.length) {
        const i = stack.pop() as number
        cnt++
        const px = i % w
        for (const j of [px > x0 ? i - 1 : -1, px < x1 - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * h - w ? i + w : -1]) {
          if (j >= 0 && !lab[j] && alpha[j] > thr) {
            lab[j] = next
            stack.push(j)
          }
        }
      }
      if (cnt > bestN) {
        bestN = cnt
        best = next
      }
    }
  const out = new Uint8Array(w * h)
  if (best) for (let i = 0; i < out.length; i++) if (lab[i] === best) out[i] = 1
  return out
}

/** Bounding box of a 0/1 plane, plus the mean x of its pixels (the figure's axis). Null when empty. */
export function blobBox(plane: Uint8Array, w: number, h: number): (Box & { cx: number }) | null {
  let x0 = w
  let y0 = h
  let x1 = 0
  let y1 = 0
  let sx = 0
  let n = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (plane[y * w + x]) {
        if (x < x0) x0 = x
        if (x >= x1) x1 = x + 1
        if (y < y0) y0 = y
        if (y >= y1) y1 = y + 1
        sx += x
        n++
      }
  return n ? { x0, y0, x1, y1, cx: sx / n } : null
}

/**
 * A neutral gray bar (the prompt asks for the perch ledge as a plain gray bar): clears it from the alpha plane and
 * returns the row of its top edge (median over the columns it covers), or null when there is none.
 */
export function removeLedge(d: Uint8ClampedArray, w: number, h: number, cells = 1): number | null {
  const isGray = (i: number): boolean => {
    const r = d[i * 4]
    const g = d[i * 4 + 1]
    const b = d[i * 4 + 2]
    return d[i * 4 + 3] > 0 && Math.max(r, g, b) - Math.min(r, g, b) < 22 && r > 80 && r < 215
  }
  const rows: number[] = []
  const rowCount = new Int32Array(h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isGray(y * w + x)) rowCount[y]++
  for (let y = 0; y < h; y++) if (rowCount[y] > w * 0.6) rows.push(y)
  if (!rows.length && cells > 1) {
    // a separate short bar under each figure (not one bar across the sheet): a row counts when most cells have a gray run in it
    const cw = Math.floor(w / cells)
    for (let y = 0; y < h; y++) {
      let hit = 0
      for (let k = 0; k < cells; k++) {
        let n = 0
        for (let x = k * cw; x < (k + 1) * cw; x++) if (isGray(y * w + x)) n++
        if (n > cw * 0.15) hit++
      }
      if (hit >= Math.ceil(cells / 2)) rows.push(y)
    }
  }
  if (!rows.length) return null
  const top = rows[0]
  const bottom = rows[rows.length - 1]
  for (let y = Math.max(0, top - 2); y <= Math.min(h - 1, bottom + 2); y++)
    for (let x = 0; x < w; x++) if (isGray(y * w + x)) d[(y * w + x) * 4 + 3] = 0
  // the ledge's own dark outline lines just above / below the gray band (long thin rows; legs are never that wide)
  const isDark = (i: number): boolean => d[i * 4 + 3] > 0 && d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] < 200
  for (const [from, to] of [[top - 8, top - 1], [bottom + 1, bottom + 8]]) {
    for (let y = Math.max(0, from); y <= Math.min(h - 1, to); y++) {
      let n = 0
      for (let x = 0; x < w; x++) if (isDark(y * w + x) || isGray(y * w + x)) n++
      if (n > w * 0.35) for (let x = 0; x < w; x++) if (isDark(y * w + x) || isGray(y * w + x)) d[(y * w + x) * 4 + 3] = 0
    }
  }
  return top
}

export const rgb2hsv = (r: number, g: number, b: number): [number, number, number] => {
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const dl = mx - mn
  let hh = 0
  if (dl) hh = mx === r ? ((g - b) / dl + 6) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4
  return [hh * 60, mx ? dl / mx : 0, mx / 255]
}

const ramp = (v: number, a: number, b: number): number => (v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a))

/**
 * Tint mask for theme recolour (R = primary / cyan coverage, G = secondary / magenta coverage, B = glow), the same
 * contract as the baked Smooth masks. AI art is not flat key colour, so coverage comes from hue and saturation.
 */
export function tintMask(d: Uint8ClampedArray | Uint8Array): Uint8ClampedArray {
  const m = new Uint8ClampedArray(d.length)
  for (let i = 0; i < d.length; i += 4) {
    m[i + 3] = 255
    const a = d[i + 3]
    if (!a) continue
    const [hue, s, v] = rgb2hsv(d[i], d[i + 1], d[i + 2])
    const sv = ramp(s, 0.3, 0.55) * ramp(v, 0.3, 0.5)
    const cyan = ramp(hue, 165, 180) * (1 - ramp(hue, 205, 220)) * sv
    const mag = ramp(hue, 275, 290) * (1 - ramp(hue, 330, 345)) * sv
    m[i] = Math.round(cyan * a)
    m[i + 1] = Math.round(mag * a)
  }
  return m
}

/** Source frame index for each of `target` output frames: `use` (clean frames, in loop order) spread evenly. */
export function resampleFrames(use: readonly number[], target: number): number[] {
  return Array.from({ length: target }, (_, i) => use[Math.min(use.length - 1, Math.floor((i * use.length) / target))])
}

/**
 * Figure axis that does not move when an arm is raised or swung: the median x of the blob's pixels in a band of the
 * body (45-62 % of the figure's height, chest to hips). `b` is the blob's box. Falls back to the box centre.
 */
export function torsoCx(plane: Uint8Array, w: number, b: Box): number {
  const h = b.y1 - b.y0
  const xs: number[] = []
  for (let y = b.y0 + Math.floor(h * 0.45); y < b.y0 + Math.ceil(h * 0.62); y++)
    for (let x = b.x0; x < b.x1; x++) if (plane[y * w + x]) xs.push(x)
  if (!xs.length) return (b.x0 + b.x1) / 2
  xs.sort((p, q) => p - q)
  return xs[xs.length >> 1]
}

/** One ground line for a whole clip (hops stay hops): the 80th percentile of the frames' bottom edges. */
export function sharedBase(bottoms: readonly number[]): number {
  const s = [...bottoms].sort((p, q) => p - q)
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.8))]
}

/**
 * Grows a seed blob (e.g. the largest blob inside a sheet cell) to the whole connected figure, so an arm or hair lock
 * that crosses the cell border is kept. Returns the seed unchanged if the figure would reach beyond [minX, maxX).
 */
export function growBlob(alpha: Uint8Array, w: number, h: number, seed: Uint8Array, minX: number, maxX: number, thr = 128, clampOnly = false): Uint8Array {
  const out = new Uint8Array(seed)
  const st: number[] = []
  for (let i = 0; i < seed.length; i++) if (seed[i]) st.push(i)
  while (st.length) {
    const p = st.pop() as number
    const x = p % w
    const y = (p - x) / w
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      if (nx < minX || nx >= maxX) {
        if (clampOnly) continue // wide hair touching a neighbour: stay inside the window instead of dropping the growth
        return seed
      }
      const ni = ny * w + nx
      if (!out[ni] && alpha[ni] > thr) (out[ni] = 1), st.push(ni)
    }
  }
  return out
}
