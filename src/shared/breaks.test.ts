import { describe, expect, it } from 'vitest'
import { BREAK_INTERVAL, BREAK_RESET_GAP, BreakTracker } from './breaks'

const MIN = 60_000
function setup(): { tr: BreakTracker; adv: (ms: number) => void } {
  let t = 1_000_000
  const tr = new BreakTracker(() => t)
  return { tr, adv: (ms: number) => void (t += ms) }
}
/** Activity every minute for `mins` minutes. */
const work = (s: ReturnType<typeof setup>, mins: number): void => {
  for (let i = 0; i < mins; i++) {
    s.tr.activity()
    s.adv(MIN)
  }
}

describe('BreakTracker', () => {
  it('is due after the interval of continuous activity (normal = 60 min)', () => {
    const s = setup()
    work(s, 59)
    expect(s.tr.due(false)).toBe(false)
    work(s, 2)
    expect(s.tr.due(false)).toBe(true)
  })
  it('often = 30 min, off never fires', () => {
    const s = setup()
    s.tr.mode = 'often'
    work(s, 31)
    expect(s.tr.due(false)).toBe(true)
    s.tr.mode = 'off'
    expect(s.tr.due(false)).toBe(false)
  })
  it('a long pause counts as a break and restarts the clock', () => {
    const s = setup()
    work(s, 50)
    s.adv(BREAK_RESET_GAP + MIN)
    work(s, 20)
    expect(s.tr.due(false)).toBe(false)
  })
  it('is blocked while something more important is pending, and still due afterwards', () => {
    const s = setup()
    work(s, 65)
    expect(s.tr.due(true)).toBe(false)
    expect(s.tr.due(false)).toBe(true)
  })
  it('fired() waits another full interval; snooze delays', () => {
    const s = setup()
    work(s, 65)
    s.tr.fired()
    expect(s.tr.due(false)).toBe(false)
    work(s, 61)
    expect(s.tr.due(false)).toBe(true)
    s.tr.snooze(10 * MIN)
    expect(s.tr.due(false)).toBe(false)
    expect(s.tr.snoozed).toBe(true)
    work(s, 11)
    expect(s.tr.due(false)).toBe(true)
  })
  it('force() makes it due right away', () => {
    const s = setup()
    s.tr.force()
    expect(s.tr.due(false)).toBe(true)
  })
  it('exposes the intervals', () => expect(BREAK_INTERVAL.normal).toBe(60 * MIN))
})
