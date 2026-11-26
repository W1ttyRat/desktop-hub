import { describe, expect, it } from 'vitest'
import { DEFAULT_COMPANION, NIGHT_NAP_S, forcedPoseWins, fullscreenOnTop,parseDesktopLine, sanitizeCompanion, shouldDance, shouldNap, toWinRects } from './desktop'

describe('parseDesktopLine', () => {
  it('parses window lists, dropping malformed entries', () => {
    const e = parseDesktopLine(JSON.stringify({ t: 'wins', list: [{ id: 5, x: 10, y: 20, w: 300, h: 200, max: false }, { id: 'x' }, { id: 6, x: 0, y: 0, w: 0, h: 5 }, null] }))
    expect(e).toEqual({ t: 'wins', list: [{ id: 5, x: 10, y: 20, w: 300, h: 200, max: false }] })
  })
  it('parses ready, media and error, and rejects the rest', () => {
    expect(parseDesktopLine('{"t":"ready"}')).toEqual({ t: 'ready' })
    expect(parseDesktopLine('{"t":"media","playing":true}')).toEqual({ t: 'media', playing: true })
    expect(parseDesktopLine('{"t":"media","playing":"yes"}')).toEqual({ t: 'media', playing: false })
    expect(parseDesktopLine('{"t":"error","message":"boom"}')).toEqual({ t: 'error', message: 'boom' })
    expect(parseDesktopLine('nope')).toBeNull()
    expect(parseDesktopLine('{"t":"other"}')).toBeNull()
    expect(parseDesktopLine('[1]')).toBeNull()
  })
  it('never carries anything but rects: unknown fields (titles) are dropped', () => {
    const e = parseDesktopLine(JSON.stringify({ t: 'wins', list: [{ id: 1, x: 0, y: 0, w: 5, h: 5, title: 'secret', exe: 'a.exe' }] }))
    expect(JSON.stringify(e)).not.toMatch(/secret|a\.exe/)
  })
})

describe('window helpers', () => {
  it('assigns z in list order', () => {
    const r = toWinRects([{ id: 1, x: 0, y: 0, w: 5, h: 5, max: false }, { id: 2, x: 0, y: 0, w: 5, h: 5, max: true }])
    expect(r.map((w) => [w.id, w.z, w.maximized])).toEqual([[1, 0, false], [2, 1, true]])
  })
  it('detects a full-screen window on top, not a maximized one', () => {
    const d = [{ x: 0, y: 0, width: 1920, height: 1080 }]
    const full = { id: 1, x: 0, y: 0, w: 1920, h: 1080, z: 0, maximized: false }
    expect(fullscreenOnTop([full], d)).toBe(true)
    expect(fullscreenOnTop([{ ...full, maximized: true }], d)).toBe(false)
    expect(fullscreenOnTop([{ ...full, h: 1040 }], d)).toBe(false)
    expect(fullscreenOnTop([], d)).toBe(false)
  })
})

describe('companion settings', () => {
  it('defaults all three on and clamps the nap minutes', () => {
    expect(sanitizeCompanion(undefined)).toEqual(DEFAULT_COMPANION)
    expect(DEFAULT_COMPANION).toMatchObject({ perch: true, nap: true, dance: true })
    expect(sanitizeCompanion({ napMinutes: 0 }).napMinutes).toBe(1)
    expect(sanitizeCompanion({ napMinutes: 9999 }).napMinutes).toBe(120)
    expect(sanitizeCompanion({ napMinutes: 'x', perch: 'no' })).toEqual(DEFAULT_COMPANION)
  })
  it('naps after the configured idle minutes, or sooner in night quiet hours', () => {
    const quiet = { enabled: true, from: '22:00', to: '08:00' }
    const off = { enabled: false, from: '22:00', to: '08:00' }
    const s = { ...DEFAULT_COMPANION, napMinutes: 10 }
    expect(shouldNap(s, 599, 12 * 60, off)).toBe(false)
    expect(shouldNap(s, 600, 12 * 60, off)).toBe(true)
    expect(shouldNap(s, NIGHT_NAP_S, 23 * 60, quiet)).toBe(true)
    expect(shouldNap(s, NIGHT_NAP_S, 12 * 60, quiet)).toBe(false)
    expect(shouldNap({ ...s, nap: false }, 9999, 23 * 60, quiet)).toBe(false)
  })
  it('dances only while music plays, enabled, and not calm', () => {
    expect(shouldDance(DEFAULT_COMPANION, true, false)).toBe(true)
    expect(shouldDance(DEFAULT_COMPANION, false, false)).toBe(false)
    expect(shouldDance(DEFAULT_COMPANION, true, true)).toBe(false)
    expect(shouldDance({ ...DEFAULT_COMPANION, dance: false }, true, false)).toBe(false)
  })
  it('walking beats the dance, but no other forced pose', () => {
    expect(forcedPoseWins('dance', true)).toBe(false)
    expect(forcedPoseWins('dance', false)).toBe(true)
    expect(forcedPoseWins('dangle', true)).toBe(true)
  })
})
