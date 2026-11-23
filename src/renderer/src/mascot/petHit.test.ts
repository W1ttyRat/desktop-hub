import { describe, expect, it, vi } from 'vitest'
import { MASCOT_ASPECT } from '@shared/rig'
import { isOverMascot } from './petHit'

// The sprite player is mocked with a figure-shaped alpha (head disc, torso box, legs box in canvas fractions);
// picture characters are tested in pictureLayout.test.ts.
vi.mock('./characters', () => ({ getCharacter: () => 'shard', pictureOf: () => null }))
vi.mock('./spritePlayer', () => ({
  spriteHit: (x: number, y: number): boolean => {
    const nx = x / (280 / 1.55)
    const ny = y / 280
    if (Math.hypot(nx - 0.5, (ny - 0.2) * 1.55 * 0.7) < 0.3) return true
    if (ny >= 0.35 && ny <= 0.6 && nx > 0.3 && nx < 0.7) return true
    return ny > 0.6 && ((nx > 0.32 && nx < 0.46) || (nx > 0.54 && nx < 0.68))
  }
}))

// A 360 px square window with a 280 px tall character: it is 160 px wide, centred, standing on the bottom edge.
const WIN = 360
const H = 280
const W = H / MASCOT_ASPECT
const left = (WIN - W) / 2
const top = WIN - H
const at = (nx: number, ny: number): boolean => isOverMascot(left + nx * W, top + ny * H, WIN, H)

describe('isOverMascot (full body)', () => {
  it('hits head, torso and legs', () => {
    expect(at(0.5, 0.2)).toBe(true)
    expect(at(0.5, 0.5)).toBe(true)
    expect(at(0.4, 0.9)).toBe(true)
  })
  it('misses the gap between the legs and the empty corners of the character box', () => {
    expect(at(0.5, 0.9)).toBe(false)
    expect(at(0.05, 0.9)).toBe(false)
    expect(at(0.02, 0.02)).toBe(false)
  })
  it('misses everything outside the character box, including the empty window area above the head', () => {
    expect(isOverMascot(2, 2, WIN, H)).toBe(false)
    expect(isOverMascot(WIN / 2, top - 10, WIN, H)).toBe(false)
    expect(isOverMascot(left - 5, top + H / 2, WIN, H)).toBe(false)
    expect(isOverMascot(WIN / 2, WIN + 5, WIN, H)).toBe(false)
  })
  it('scales with the character height', () => {
    expect(isOverMascot(WIN / 2 - 0.1 * (220 / MASCOT_ASPECT), WIN - 20, WIN, 220)).toBe(false) // mock is sized for H = 280
    expect(isOverMascot(WIN / 2, WIN - 240, WIN, 220)).toBe(false)
  })
})
