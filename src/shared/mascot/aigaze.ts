/**
 * Phase 36: eyes-only gaze for the Illustrated style. At pack time the two irises of every packed body frame are found,
 * lifted out of the body strip (replaced by the sclera colour) and stored as an iris layer; at runtime the iris is drawn
 * shifted by the look vector inside the eye opening, so the pupils follow the cursor without turning the body.
 * Pure functions on RGBA cell strips (shared by `scripts/pack-ai-art.ts` and the tests).
 */
import { rgb2hsv } from './aiart'

export interface EyeBox {
  x: number
  y: number
  w: number
  h: number
}
/** Per frame: the union box of both eyes (cell px) or null when no open eyes were found (closed, turned away). */
export type FrameEyes = EyeBox | null

const isIris = (r: number, g: number, b: number, a: number): boolean => {
  if (a < 200) return false
  const [h, s, v] = rgb2hsv(r, g, b)
  return h >= 165 && h <= 215 && s >= 0.35 && v >= 0.6
}
const isSclera = (r: number, g: number, b: number, a: number): boolean => {
  if (a < 200) return false
  const [, s, v] = rgb2hsv(r, g, b)
  return v >= 0.82 && s <= 0.22
}

interface Comp {
  px: number[]
  x0: number
  y0: number
  x1: number
  y1: number
}

function components(mask: Uint8Array, w: number, h: number, box: EyeBox): Comp[] {
  const seen = new Uint8Array(w * h)
  const out: Comp[] = []
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++) {
      const i = y * w + x
      if (!mask[i] || seen[i]) continue
      const c: Comp = { px: [], x0: x, y0: y, x1: x, y1: y }
      const st = [i]
      seen[i] = 1
      while (st.length) {
        const p = st.pop() as number
        c.px.push(p)
        const px = p % w
        const py = (p - px) / w
        c.x0 = Math.min(c.x0, px)
        c.x1 = Math.max(c.x1, px)
        c.y0 = Math.min(c.y0, py)
        c.y1 = Math.max(c.y1, py)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + dx
          const ny = py + dy
          if (nx < box.x || ny < box.y || nx >= box.x + box.w || ny >= box.y + box.h) continue
          const ni = ny * w + nx
          if (mask[ni] && !seen[ni]) (seen[ni] = 1), st.push(ni)
        }
      }
      out.push(c)
    }
  return out
}

export interface EyeLayers {
  /** body strip with the irises replaced by sclera colour (modified in place) */
  frames: FrameEyes[]
  /** iris pixels in place (RGBA strip, transparent elsewhere) */
  iris: Uint8ClampedArray
  /** alpha = where an iris may show (eye opening: sclera + iris area) */
  clip: Uint8ClampedArray
}

/**
 * Finds the iris pair in each cell (a cyan blob of eye size, two of them level with each other, with sclera around)
 * and splits it out of `strip` (RGBA, `frames` cells of cw x ch). `head` limits the search to the top part of the cell.
 */
export function extractEyes(strip: Uint8ClampedArray, cw: number, ch: number, frames: number, head = 0.5, skip: readonly number[] = []): EyeLayers {
  const W = cw * frames
  const iris = new Uint8ClampedArray(strip.length)
  const clip = new Uint8ClampedArray(strip.length)
  const res: FrameEyes[] = []
  for (let f = 0; f < frames; f++) {
    if (skip.includes(f)) {
      res.push(null)
      continue
    }
    const box: EyeBox = { x: f * cw, y: 0, w: cw, h: Math.floor(ch * head) }
    const m = new Uint8Array(W * ch)
    for (let y = box.y; y < box.y + box.h; y++)
      for (let x = box.x; x < box.x + box.w; x++) {
        const i = (y * W + x) * 4
        if (isIris(strip[i], strip[i + 1], strip[i + 2], strip[i + 3])) m[y * W + x] = 1
      }
    // eye-sized cyan blobs; the hair is far bigger and is dropped by the size bounds
    const cand = components(m, W, ch, box).filter((c) => {
      const bw = c.x1 - c.x0 + 1
      const bh = c.y1 - c.y0 + 1
      return c.px.length >= 60 && c.px.length <= 1100 && bw >= 8 && bw <= 42 && bh >= 8 && bh <= 46
    })
    let best: [Comp, Comp] | null = null
    let bestScore = Infinity
    for (let a = 0; a < cand.length; a++)
      for (let b = a + 1; b < cand.length; b++) {
        const A = cand[a]
        const B = cand[b]
        const ay = (A.y0 + A.y1) / 2
        const by = (B.y0 + B.y1) / 2
        const gap = Math.abs((A.x0 + A.x1) / 2 - (B.x0 + B.x1) / 2)
        if (Math.abs(ay - by) > 7 || gap < 25 || gap > 110) continue
        const score = Math.abs(A.px.length - B.px.length) + Math.abs(ay - by) * 10
        if (score < bestScore) (bestScore = score), (best = [A, B])
      }
    if (!best) {
      res.push(null)
      continue
    }
    let ux0 = Infinity, uy0 = Infinity, ux1 = 0, uy1 = 0
    // sclera colour: median of white-ish pixels around the irises
    const wr: number[] = [], wg: number[] = [], wb: number[] = []
    for (const c of best) {
      for (let y = c.y0 - 6; y <= c.y1 + 6; y++)
        for (let x = c.x0 - 6; x <= c.x1 + 6; x++) {
          const i = (y * W + x) * 4
          if (isSclera(strip[i], strip[i + 1], strip[i + 2], strip[i + 3])) (wr.push(strip[i]), wg.push(strip[i + 1]), wb.push(strip[i + 2]))
        }
    }
    if (wr.length < 10) {
      res.push(null)
      continue
    }
    const med = (v: number[]): number => v.sort((p, q) => p - q)[v.length >> 1]
    const sc = [med(wr), med(wg), med(wb)]
    const fillArea = new Uint8Array(W * ch)
    for (const c of best) {
      // iris area = bounding ellipse-ish fill: all pixels of the blob plus enclosed pupil / highlight (row spans)
      for (let y = c.y0; y <= c.y1; y++) {
        let xa = Infinity, xb = -1
        for (const p of c.px) if (((p / W) | 0) === y) (xa = Math.min(xa, p % W)), (xb = Math.max(xb, p % W))
        for (let x = xa; x <= xb; x++) {
          const i = (y * W + x) * 4
          iris.set(strip.subarray(i, i + 4), i)
          fillArea[y * W + x] = 1
        }
      }
      ux0 = Math.min(ux0, c.x0 - 4 - f * cw); uy0 = Math.min(uy0, c.y0 - 4)
      ux1 = Math.max(ux1, c.x1 + 4 - f * cw); uy1 = Math.max(uy1, c.y1 + 4)
    }
    // lift the iris out: its area grown by 1 px (takes the thin iris outline), except near-black lash pixels
    for (const c of best)
      for (let y = c.y0 - 1; y <= c.y1 + 1; y++)
        for (let x = c.x0 - 1; x <= c.x1 + 1; x++) {
          let near = false
          for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (fillArea[(y + dy) * W + x + dx]) (near = true)
          if (!near) continue
          const i = (y * W + x) * 4
          if (!fillArea[y * W + x] && strip[i] + strip[i + 1] + strip[i + 2] < 150) continue
          if (!fillArea[y * W + x]) iris.set(strip.subarray(i, i + 4), i)
          strip[i] = sc[0]; strip[i + 1] = sc[1]; strip[i + 2] = sc[2]; strip[i + 3] = 255
        }
    // eye opening the iris may slide in: the erased area grown by 4 px, sclera pixels only
    for (const c of best)
      for (let y = c.y0 - 4; y <= c.y1 + 4; y++)
        for (let x = c.x0 - 4; x <= c.x1 + 4; x++) {
          const i = (y * W + x) * 4
          if (isSclera(strip[i], strip[i + 1], strip[i + 2], strip[i + 3])) clip[i + 3] = 255
        }
    res.push({ x: ux0, y: uy0, w: ux1 - ux0 + 1, h: uy1 - uy0 + 1 })
  }
  return { frames: res, iris, clip }
}
