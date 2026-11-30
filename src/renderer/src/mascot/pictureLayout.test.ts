import { describe, expect, it } from 'vitest'
import { GROUND } from '@shared/mascot/rig'
import { hitMask, isMascotCharacter, maskFromAlpha, pictureBox } from './pictureLayout'

describe('pictureBox', () => {
  it('fits a slim figure by height with the soles on the ground line', () => {
    const b = pictureBox(200, 310, 340, 720)
    expect(b.y + b.h).toBeCloseTo(310 * GROUND)
    expect(b.w).toBeLessThan(200)
    expect(b.x).toBeCloseTo((200 - b.w) / 2)
  })

  it('narrows a wide figure to the canvas width', () => {
    const b = pictureBox(200, 310, 500, 720)
    expect(b.w).toBeCloseTo(200)
    expect(b.x).toBeCloseTo(0)
    expect(b.y + b.h).toBeCloseTo(310 * GROUND)
  })
})

describe('hitMask', () => {
  const mask = maskFromAlpha([0, 255, 0, 0, 255, 0], 3, 2)
  const box = { x: 10, y: 20, w: 30, h: 20 }
  it('hits opaque cells only', () => {
    expect(hitMask(mask, box, 25, 25)).toBe(true) // middle column, top row
    expect(hitMask(mask, box, 12, 25)).toBe(false)
    expect(hitMask(mask, box, 25, 35)).toBe(true)
  })
  it('misses outside the box', () => {
    expect(hitMask(mask, box, 5, 25)).toBe(false)
    expect(hitMask(mask, box, 25, 41)).toBe(false)
  })
})

describe('isMascotCharacter', () => {
  it('accepts known ids only', () => {
    expect(isMascotCharacter('nyx')).toBe(true)
    expect(isMascotCharacter('wisp')).toBe(false)
    expect(isMascotCharacter(null)).toBe(false)
  })
})
