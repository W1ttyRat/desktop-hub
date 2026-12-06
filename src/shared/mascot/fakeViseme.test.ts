import { describe, expect, it } from 'vitest'
import { fakeViseme, STALE_MS } from './fakeViseme'

describe('fakeViseme', () => {
  it('makes a shape only when talking with a stale mirrored shape', () => {
    expect(fakeViseme(false, 0, STALE_MS * 5, () => 0.5)).toBeNull()
    expect(fakeViseme(true, 1000, 1000 + STALE_MS - 1, () => 0.5)).toBeNull()
    expect(fakeViseme(true, 0, STALE_MS, () => 0.5)).toBe(4)
  })
  it('stays within the 8 shapes', () => {
    expect(fakeViseme(true, 0, 9999, () => 0.999999)).toBe(7)
    expect(fakeViseme(true, 0, 9999, () => 0)).toBe(0)
  })
})
