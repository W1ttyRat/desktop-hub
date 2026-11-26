import { describe, expect, it } from 'vitest'
import { restoreBounds, sanitizeHudState, settleBounds } from './hudState'

const primary = { x: 0, y: 0, width: 1920, height: 1040 }
const second = { x: 1920, y: 0, width: 1920, height: 1040 }
const min = { width: 900, height: 600 }

describe('sanitizeHudState', () => {
  it('rejects unreadable values', () => {
    for (const raw of [null, undefined, 'x', {}, { x: 1, y: 2, width: NaN, height: 3 }]) expect(sanitizeHudState(raw)).toBeNull()
  })
  it('reads bounds and the maximized flag', () => {
    expect(sanitizeHudState({ x: 1, y: 2, width: 3, height: 4 })).toEqual({ x: 1, y: 2, width: 3, height: 4, maximized: false })
  })
})

describe('restoreBounds', () => {
  it('keeps a window that is on screen, on either monitor', () => {
    const a = { x: 100, y: 80, width: 1200, height: 800 }
    expect(restoreBounds(a, min, [primary, second], primary)).toEqual(a)
    const b = { x: 2100, y: 80, width: 1200, height: 800 }
    expect(restoreBounds(b, min, [primary, second], primary)).toEqual(b)
  })
  it('brings a window back when its monitor is gone', () => {
    const r = restoreBounds({ x: 2400, y: 100, width: 1200, height: 800 }, min, [primary], primary)
    expect(r).toEqual({ x: 720, y: 100, width: 1200, height: 800 })
  })
  it('recovers a title bar above the screen', () => {
    expect(restoreBounds({ x: 100, y: -500, width: 1200, height: 800 }, min, [primary], primary).y).toBe(0)
  })
  it('clamps the size to the minimum and the work area', () => {
    const r = restoreBounds({ x: 0, y: 0, width: 100, height: 5000 }, min, [primary], primary)
    expect(r).toMatchObject({ width: 900, height: 1040 })
  })
})

describe('settleBounds', () => {
  const known = { x: 100, y: 60, width: 1200, height: 760 }
  it('ignores rounding and takes real changes', () => {
    expect(settleBounds({ x: 100, y: 60, width: 1202, height: 761 }, known)).toBe(known)
    const moved = { ...known, x: 140 }
    expect(settleBounds(moved, known)).toBe(moved)
  })
})
