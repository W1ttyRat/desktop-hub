import { describe, expect, it } from 'vitest'
import { badgeColor, dotBitmap, paintBadge } from './badge'

describe('tray badge', () => {
  it('picks waiting > failed > running > none', () => {
    const z = { running: 0, waiting: 0, failed: 0, done: 0 }
    expect(badgeColor(z)).toBeNull()
    expect(badgeColor({ ...z, running: 1 })).toEqual([64, 220, 130])
    expect(badgeColor({ ...z, running: 1, failed: 1 })).toEqual([255, 64, 64])
    expect(badgeColor({ ...z, running: 1, failed: 1, waiting: 1 })).toEqual([255, 176, 0])
  })
  it('paints only the bottom-right corner of a copy, in BGRA order', () => {
    const w = 16
    const src = Buffer.alloc(w * w * 4, 0)
    const out = paintBadge(src, w, w, [255, 176, 0])
    expect(src.every((b) => b === 0)).toBe(true)
    expect(out[3]).toBe(0) // top-left untouched (transparent)
    const centre = ((w - 5) * w + (w - 5)) * 4
    expect([out[centre], out[centre + 1], out[centre + 2], out[centre + 3]]).toEqual([0, 176, 255, 255])
  })
})

describe('dotBitmap', () => {
  it('fills the middle and leaves the corners transparent', () => {
    const out = dotBitmap(32, [255, 176, 0])
    const middle = (16 * 32 + 16) * 4
    expect([...out.subarray(middle, middle + 4)]).toEqual([0, 176, 255, 255])
    expect(out[3]).toBe(0)
  })
})
