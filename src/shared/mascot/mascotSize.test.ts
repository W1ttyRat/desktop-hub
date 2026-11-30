import { describe, expect, it } from 'vitest'
import { initialMascot, reduceMascot } from './mascot'
import { sanitizePetOptions } from './petOptions'
import { MASCOT_ASPECT, MASCOT_LIMITS, canvasBleed, presetOf, presetSizes, sanitizeSizes } from './rig'
import { limitPerches, type Perch } from '../pet/roam'
import { petGeo } from './sprites'

describe('mascot sizes (phase 58)', () => {
  it('migrates the old saved preset and clamps custom sizes', () => {
    expect(sanitizeSizes('large')).toEqual(presetSizes('large'))
    expect(sanitizeSizes(null)).toEqual(presetSizes('medium'))
    expect(sanitizeSizes({ panel: 9999, roam: 1, pet: 333.4 })).toEqual({
      panel: MASCOT_LIMITS.panel.max,
      roam: MASCOT_LIMITS.roam.min,
      pet: 333
    })
  })
  it('names a preset only on an exact match', () => {
    expect(presetOf(presetSizes('small'))).toBe('small')
    expect(presetOf({ ...presetSizes('small'), pet: 301 })).toBeNull()
  })
  it('the reducer keeps the same object when nothing changes', () => {
    expect(reduceMascot(initialMascot, { type: 'sizes', sizes: presetSizes('medium') })).toBe(initialMascot)
  })
  it('pet geometry stays inside the window at both limits', () => {
    for (const h of [MASCOT_LIMITS.pet.min, MASCOT_LIMITS.pet.max]) {
      const g = petGeo(h, h, 1)
      expect(g.seat.y).toBeLessThan(g.feet.y)
      expect(g.feet.y).toBeLessThan(h)
      expect(g.feet.x).toBeGreaterThan(0)
      expect(g.feet.x).toBeLessThan(h)
    }
  })
  it('sanitizes pet options', () => {
    expect(sanitizePetOptions({ opacity: 5, monitor: 'x', onTop: false })).toEqual({
      opacity: 30,
      locked: false,
      monitor: null,
      stroll: true,
      onTop: false
    })
  })
  it('limits roaming to a side, the bottom, or nothing', () => {
    const vp = { w: 1000, h: 600 }
    const perches: Perch[] = [
      { id: 'floor', kind: 'floor', x0: 40, x1: 960, y: 594 },
      { id: 'l', kind: 'panel', x0: 50, x1: 300, y: 200 },
      { id: 'r', kind: 'panel', x0: 700, x1: 900, y: 500 }
    ]
    expect(limitPerches(perches, vp, 'left').map((p) => [p.id, p.x0, p.x1])).toEqual([
      ['floor', 40, 500],
      ['l', 50, 300]
    ])
    expect(limitPerches(perches, vp, 'right').map((p) => p.id)).toEqual(['floor', 'r'])
    expect(limitPerches(perches, vp, 'bottom').map((p) => p.id)).toEqual(['floor', 'r'])
    expect(limitPerches(perches, vp, 'off')).toEqual([])
  })
})

describe('canvasBleed', () => {
  it('keeps the widened canvas inside the square pet window at every size, in whole device px', () => {
    for (const h of [MASCOT_LIMITS.pet.min, 281, MASCOT_LIMITS.pet.max])
      for (const dpr of [1, 1.25, 1.5]) {
        const w = Math.round(h / MASCOT_ASPECT)
        const b = canvasBleed(w, dpr)
        expect(w + 2 * b).toBeLessThanOrEqual(h)
        expect(b * dpr).toBeCloseTo(Math.round(b * dpr))
      }
  })
})
