import { describe, expect, it } from 'vitest'
import { blobBox, cutBackground, keyFromCorners, largestBlob, removeLedge, resampleFrames, tintMask , torsoCx, sharedBase, growBlob } from './aiart'

/** w x h image of the key colour with a filled rect of `fill`. */
function img(w: number, h: number, rect: [number, number, number, number], fill: [number, number, number], key: [number, number, number] = [255, 0, 255]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x >= rect[0] && x < rect[2] && y >= rect[1] && y < rect[3]
      const c = inside ? fill : key
      d.set([c[0], c[1], c[2], 255], (y * w + x) * 4)
    }
  return d
}

describe('aiart', () => {
  it('reads the key from the corners', () => {
    expect(keyFromCorners(img(20, 20, [5, 5, 15, 15], [0, 0, 0]), 20, 20).map(Math.round)).toEqual([255, 0, 255])
  })

  it('cuts the border-connected key but keeps key-like colour enclosed by the figure', () => {
    const w = 30
    const h = 30
    const d = img(w, h, [5, 5, 25, 25], [20, 20, 60])
    // a magenta-ish "collar" pixel block inside the figure (not hole-close to the key)
    for (let y = 10; y < 14; y++) for (let x = 10; x < 14; x++) d.set([225, 30, 200, 255], (y * w + x) * 4)
    const a = cutBackground(d, w, h, [255, 0, 255])
    expect(a[0]).toBe(0)
    expect(a[15 * w + 20]).toBe(255)
    expect(a[11 * w + 11]).toBe(255)
  })

  it('finds the largest blob and its box, ignoring specks and other columns', () => {
    const w = 40
    const h = 20
    const alpha = new Uint8Array(w * h)
    for (let y = 4; y < 18; y++) for (let x = 5; x < 12; x++) alpha[y * w + x] = 255
    alpha[1 * w + 30] = 255 // speck
    const blob = largestBlob(alpha, w, h, 0, 20)
    const b = blobBox(blob, w, h)
    expect(b).toMatchObject({ x0: 5, y0: 4, x1: 12, y1: 18 })
    expect(b?.cx).toBeCloseTo(8, 5)
    expect(largestBlob(alpha, w, h, 20, 40).some(Boolean)).toBe(true) // speck alone still counts in its own columns
    expect(blobBox(new Uint8Array(w * h), w, h)).toBeNull()
  })

  it('removes a gray ledge bar and reports its top row', () => {
    const w = 40
    const h = 30
    const d = img(w, h, [0, 20, 40, 24], [128, 128, 128])
    const top = removeLedge(d, w, h)
    expect(top).toBe(20)
    expect(d[(21 * w + 5) * 4 + 3]).toBe(0)
    expect(removeLedge(img(w, h, [0, 0, 1, 1], [0, 0, 0]), w, h)).toBeNull()
  })

  it('masks cyan and magenta, not skin or ink', () => {
    const d = new Uint8ClampedArray([0, 190, 255, 255, 255, 40, 200, 255, 230, 220, 245, 255, 15, 15, 30, 255, 0, 190, 255, 0])
    const m = tintMask(d)
    expect(m[0]).toBeGreaterThan(200)
    expect(m[1]).toBe(0)
    expect(m[4]).toBe(0)
    expect(m[5]).toBeGreaterThan(200)
    expect(m[8]).toBe(0)
    expect(m[9]).toBe(0)
    expect(m[12]).toBe(0)
    expect(m[16]).toBe(0) // transparent pixel
  })

  it('spreads the usable source frames evenly over the clip length', () => {
    expect(resampleFrames([0, 3, 5, 3], 8)).toEqual([0, 0, 3, 3, 5, 5, 3, 3])
    expect(resampleFrames([2], 4)).toEqual([2, 2, 2, 2])
    expect(resampleFrames([0, 1, 2, 3, 4, 5], 6)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('finds the torso axis even with a raised arm, and a shared base line', () => {
    const w = 40, h = 40
    const p = new Uint8Array(w * h)
    for (let y = 0; y < 40; y++) for (let x = 15; x < 25; x++) p[y * w + x] = 1 // body
    for (let y = 0; y < 12; y++) for (let x = 25; x < 38; x++) p[y * w + x] = 1 // arm out to the right, high
    const b = blobBox(p, w, h)!
    expect(b.cx).toBeGreaterThan(21)
    expect(torsoCx(p, w, b)).toBeGreaterThanOrEqual(19)
    expect(torsoCx(p, w, b)).toBeLessThanOrEqual(20)
    expect(sharedBase([100, 90, 100, 99, 100])).toBe(100)
  })

  it('grows a blob across the cell border but not into a far neighbour', () => {
    const w = 30, h = 4
    const a = new Uint8Array(w * h).fill(0)
    for (let x = 2; x < 14; x++) a[w + x] = 255 // figure whose arm crosses x = 10
    for (let x = 25; x < 29; x++) a[w + x] = 255 // far neighbour
    const seed = largestBlob(a, w, h, 0, 10, 1)
    const grown = growBlob(a, w, h, seed, 0, 20, 1)
    expect(grown[w + 13]).toBe(1)
    expect(grown[w + 26]).toBe(0)
    const wall = new Uint8Array(w * h)
    for (let x = 2; x < 28; x++) wall[w + x] = 255
    const s2 = largestBlob(wall, w, h, 0, 10, 1)
    expect(growBlob(wall, w, h, s2, 0, 20, 1)).toBe(s2) // merged with the neighbour: keep the strict cell
  })
})
