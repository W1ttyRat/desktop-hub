import { describe, expect, it } from 'vitest'
import { MOODS, MOOD_PERIOD, MOOD_VARIANTS, isMood, moodFrame, track } from './mood'
import { ClipPlayback } from './sprites'

const frames = (mood: (typeof MOODS)[number], variant: number, calm = false) =>
  Array.from({ length: Math.ceil(MOOD_PERIOD[mood] * 30) }, (_, i) => moodFrame(mood, variant, i / 30, calm))

describe('moods', () => {
  it('knows which clips are moods', () => {
    expect(isMood('happy')).toBe(true)
    expect(isMood('walk')).toBe(false)
  })
  it('eases between keys and holds the ends', () => {
    const keys = [[1, 0], [2, 1]] as const
    expect([track(0, keys), track(1.5, keys), track(3, keys)]).toEqual([0, 0.5, 1])
  })
  it('moves smoothly, also from one gesture to the next, with values in range', () => {
    for (const mood of MOODS)
      for (let v = 0; v < MOOD_VARIANTS; v++) {
        let prev = moodFrame(mood, v, 0)
        for (let i = 1; i <= MOOD_PERIOD[mood] * 60 + 30; i++) {
          const f = moodFrame(mood, v, i / 60)
          for (const k of ['headX', 'headY', 'headZ', 'bodyZ', 'eyeX', 'eyeY'] as const) {
            expect(Math.abs(f.face[k])).toBeLessThanOrEqual(1)
            expect(Math.abs(f.face[k] - prev.face[k])).toBeLessThan(0.2)
          }
          expect(Math.abs(f.motion.dy - prev.motion.dy)).toBeLessThan(0.008)
          expect(Math.abs(f.motion.dx - prev.motion.dx)).toBeLessThan(0.008)
          for (const p of f.fx) {
            expect(p.alpha).toBeGreaterThanOrEqual(0)
            expect(p.alpha).toBeLessThanOrEqual(1)
            expect(p.x).toBeGreaterThan(0)
            expect(p.x).toBeLessThan(1)
            expect(p.y).toBeGreaterThan(0)
          }
          prev = f
        }
      }
  })
  it('gives each mood two different variants, with effects', () => {
    for (const mood of MOODS) {
      expect(frames(mood, 0)).not.toEqual(frames(mood, 1))
      for (let v = 0; v < MOOD_VARIANTS; v++) expect(frames(mood, v).some((f) => f.fx.length > 0)).toBe(true)
    }
  })
  it('stays quiet in calm mode: no effects, no body motion, open eyes', () => {
    for (const mood of MOODS)
      for (const f of frames(mood, 0, true)) {
        expect(f.fx).toEqual([])
        expect(f.motion).toEqual({ dy: 0, dx: 0, rot: 0, sx: 1, sy: 1 })
        expect(f.face.shut).toBe(false)
      }
  })
  it('alternates the variant every time the clip starts again', () => {
    const p = new ClipPlayback()
    const play = (now: number): number => {
      p.set('happy', 1, now)
      const v = p.variant % MOOD_VARIANTS
      p.set('idle', 1, now + 1)
      return v
    }
    expect([play(0), play(2), play(4)]).toEqual([0, 1, 0])
    p.set('happy', 1, 10)
    expect(p.elapsed(11.5)).toBeCloseTo(1.5)
  })
})
