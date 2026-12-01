import { describe, expect, it } from 'vitest'
import { FrameLimiter } from './frameLimiter'

const rate = (hz: number, fps: number, seconds = 10): number => {
  const l = new FrameLimiter(fps)
  let n = 0
  const frames = Math.round(hz * seconds)
  for (let i = 0; i < frames; i++) if (l.shouldRun((i * 1000) / hz)) n++
  return n / seconds
}

describe('FrameLimiter', () => {
  it('gives the requested frame rate at 60, 75 and 144 Hz', () => {
    for (const hz of [60, 75, 144]) {
      expect(rate(hz, 30)).toBeGreaterThan(29.5)
      expect(rate(hz, 30)).toBeLessThanOrEqual(30.2)
      expect(rate(hz, 60)).toBeGreaterThan(hz === 60 ? 59.5 : 59)
    }
  })
  it('does not cap at 0', () => {
    expect(rate(144, 0)).toBeCloseTo(144, 0)
  })
  it('drops a long gap instead of bursting', () => {
    const l = new FrameLimiter(30)
    l.shouldRun(0)
    expect(l.shouldRun(5000)).toBe(true)
    expect(l.shouldRun(5007)).toBe(false)
    expect(l.shouldRun(5014)).toBe(false)
  })
  it('switches rate on the fly', () => {
    const l = new FrameLimiter(30)
    let n = 0
    for (let i = 0; i < 600; i++) {
      if (i === 300) l.setFps(60)
      if (l.shouldRun((i * 1000) / 144)) n++
    }
    // 300 frames at 144 Hz is 2.08 s: about 62 at 30 fps, then 2.08 s at 60 fps is about 125.
    expect(n).toBeGreaterThan(180)
    expect(n).toBeLessThan(195)
  })
})
