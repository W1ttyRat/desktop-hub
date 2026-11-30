import { describe, expect, it } from 'vitest'
import {
  BREAK_RESET_GAP,
  BreakTracker,
  DEFAULT_BREAK_SETTINGS,
  formatCountdown,
  isBreakAction,
  isBreakState,
  readBreakSettings,
  sanitizeBreakSettings
} from './breaks'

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
  it('is due after the work time of continuous activity (default 60 min)', () => {
    const s = setup()
    work(s, 59)
    expect(s.tr.due(false)).toBe(false)
    work(s, 2)
    expect(s.tr.due(false)).toBe(true)
  })
  it('follows the work time; disabled never fires', () => {
    const s = setup()
    s.tr.workMs = 20 * MIN
    work(s, 21)
    expect(s.tr.due(false)).toBe(true)
    s.tr.enabled = false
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
  it('fired() waits another full stretch; snooze delays', () => {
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
  it.each([1, 60])('postpone() brings a reminder back after the snooze time (work time %i min)', (mins) => {
    const s = setup()
    s.tr.workMs = mins * MIN
    work(s, mins + 1)
    s.tr.fired()
    s.tr.postpone(30 * MIN)
    work(s, 29)
    expect(s.tr.due(false)).toBe(false)
    work(s, 1)
    expect(s.tr.due(false)).toBe(true)
  })
  it('reset() starts the clock over', () => {
    const s = setup()
    work(s, 65)
    s.tr.reset()
    expect(s.tr.due(false)).toBe(false)
    expect(s.tr.activeFor()).toBe(0)
  })
})

describe('break settings', () => {
  it('migrates the old off / normal / often value', () => {
    expect(readBreakSettings(null, 'off')).toEqual({ ...DEFAULT_BREAK_SETTINGS, enabled: false })
    expect(readBreakSettings(null, 'often').workMinutes).toBe(30)
    expect(readBreakSettings(null, 'normal')).toEqual(DEFAULT_BREAK_SETTINGS)
    expect(readBreakSettings(null, null)).toEqual(DEFAULT_BREAK_SETTINGS)
    expect(DEFAULT_BREAK_SETTINGS.breakMinutes).toBe(5)
  })
  it('prefers the new value and survives a broken one', () => {
    const saved = JSON.stringify({ enabled: true, workMinutes: 45, breakMinutes: 10 })
    expect(readBreakSettings(saved, 'off')).toEqual({ enabled: true, workMinutes: 45, breakMinutes: 10 })
    expect(readBreakSettings('{', 'off')).toEqual(DEFAULT_BREAK_SETTINGS)
  })
  it('clamps minutes into range', () => {
    expect(sanitizeBreakSettings({ workMinutes: 0, breakMinutes: 999 })).toMatchObject({ workMinutes: 1, breakMinutes: 60 })
    expect(sanitizeBreakSettings({ workMinutes: 'x' }).workMinutes).toBe(60)
  })
})

describe('break messages', () => {
  it('formats the time left', () => {
    expect(formatCountdown(5 * MIN)).toBe('5:00')
    expect(formatCountdown(59_001)).toBe('1:00')
    expect(formatCountdown(500)).toBe('0:01')
    expect(formatCountdown(-10)).toBe('0:00')
  })
  it('validates states and actions', () => {
    expect(isBreakState({ phase: 'running', endsAt: 1 })).toBe(true)
    expect(isBreakState({ phase: 'running' })).toBe(false)
    expect(isBreakState({ phase: 'offer' })).toBe(true)
    expect(isBreakState(null)).toBe(false)
    expect(isBreakAction('start')).toBe(true)
    expect(isBreakAction('alarm')).toBe(false)
  })
})
