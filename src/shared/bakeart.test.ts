import { describe, expect, it } from 'vitest'
import { INK, removeThinLines, boxDownscale, buildPalette, cleanAlpha, despillEdge, histogram, medianCut, quantizeToPalette, roleOf } from './bakeart'

const px = (w: number, h: number, f: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray => {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y), (y * w + x) * 4)
  return d
}

describe('despillEdge', () => {
  it('removes magenta only near transparency', () => {
    const d = px(9, 3, (x) => (x === 0 ? [0, 0, 0, 0] : [200, 80, 200, 255]))
    despillEdge(d, 9, 3, 2, 1)
    expect(d[1 * 4]).toBeLessThan(100) // next to the gap: spill cut to g
    expect(d[8 * 4]).toBe(200) // far inside: a real magenta stays
  })
})

describe('cleanAlpha', () => {
  it('drops specks and a faint line, keeps the body', () => {
    const d = px(40, 40, (x, y) => (x >= 10 && x < 30 && y >= 5 && y < 35 ? [9, 9, 9, 255] : y === 38 ? [9, 9, 9, 40] : x === 3 && y === 3 ? [9, 9, 9, 255] : [0, 0, 0, 0]))
    cleanAlpha(d, 40, 40)
    expect(d[(20 * 40 + 20) * 4 + 3]).toBe(255)
    expect(d[(38 * 40 + 20) * 4 + 3]).toBe(0)
    expect(d[(3 * 40 + 3) * 4 + 3]).toBe(0)
  })
  it('drops a small blob on the cell border', () => {
    const d = px(60, 40, (x, y) => (x >= 20 && x < 50 && y < 40 ? [9, 9, 9, 255] : x < 3 && y < 12 ? [9, 9, 9, 255] : [0, 0, 0, 0]))
    cleanAlpha(d, 60, 40)
    expect(d[(5 * 60 + 1) * 4 + 3]).toBe(0)
    expect(d[(20 * 60 + 30) * 4 + 3]).toBe(255)
  })
})

describe('removeThinLines', () => {
  it('drops a wide thin line, keeps legs and thick bodies', () => {
    const d = px(60, 60, (x, y) => (y === 50 ? [90, 90, 90, 255] : (x === 25 || x === 35) && y < 50 ? [9, 9, 9, 255] : y < 20 && x > 10 && x < 50 ? [200, 40, 90, 255] : [0, 0, 0, 0]))
    removeThinLines(d, 60, 60)
    expect(d[(50 * 60 + 30) * 4 + 3]).toBe(0)
    expect(d[(40 * 60 + 25) * 4 + 3]).toBe(255)
    expect(d[(10 * 60 + 30) * 4 + 3]).toBe(255)
  })
})

describe('boxDownscale', () => {
  it('weights colour by alpha', () => {
    const d = px(2, 2, (x) => (x === 0 ? [255, 0, 0, 255] : [0, 255, 0, 0]))
    const o = boxDownscale(d, 2, 2, 2)
    expect(Array.from(o)).toEqual([255, 0, 0, 128])
  })
})

describe('palette', () => {
  const frame = px(16, 16, (x) => (x < 4 ? [0, 190, 255, 255] : x < 8 ? [255, 40, 200, 255] : x < 12 ? [236, 232, 247, 255] : [90, 60, 40, 255]))
  it('is deterministic and sized', () => {
    const a = buildPalette([frame], 8)
    const b = buildPalette([frame], 8)
    expect(a).toEqual(b)
    expect(a.length).toBeLessThanOrEqual(8)
    expect(a[0].rgb).toEqual(INK)
  })
  it('splits distinct colours and assigns roles', () => {
    const cols = medianCut(histogram([frame]), 4)
    expect(cols.length).toBe(4)
    expect(roleOf([0, 190, 255])).toBe('primary')
    expect(roleOf([200, 30, 160])).toBe('secondary')
    expect(roleOf([236, 232, 247])).toBe('fixed')
  })
  it('quantizes without dither, thresholds alpha, outlines only bright edges', () => {
    const pal = buildPalette([frame], 8)
    const d = px(6, 6, (x, y) => (x >= 2 && x < 4 && y >= 2 && y < 4 ? [236, 232, 247, 255] : [0, 0, 0, 0]))
    const q = quantizeToPalette(d, 6, 6, pal)
    expect(q[(2 * 6 + 1) * 4 + 3]).toBe(255) // outline added left of the light square
    expect(Array.from(q.slice((2 * 6 + 1) * 4, (2 * 6 + 1) * 4 + 3))).toEqual(INK)
    const dark = px(6, 6, (x, y) => (x >= 2 && x < 4 && y >= 2 && y < 4 ? [10, 8, 18, 255] : [0, 0, 0, 0]))
    expect(quantizeToPalette(dark, 6, 6, pal)[(2 * 6 + 1) * 4 + 3]).toBe(0) // already dark: no doubled outline
  })
})
