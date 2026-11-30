import { describe, expect, it } from 'vitest'
import {
  classifySource, DEFAULT_PCNOTIFY, NewNotificationDetector, parseListenerLine, sanitizePcNotify, shouldReact
} from './pcnotify'

describe('classifySource', () => {
  it('recognizes Outlook variants', () => {
    expect(classifySource('Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows')).toBe('outlook')
    expect(classifySource('Microsoft.Office.OUTLOOK.EXE.15')).toBe('outlook')
    expect(classifySource('FirefoxToast-308046B0AF4A39CB')).toBe('other')
  })
})

describe('shouldReact', () => {
  it('needs the master switch and the source switch', () => {
    expect(shouldReact(DEFAULT_PCNOTIFY, 'outlook')).toBe(false)
    expect(shouldReact({ enabled: true, outlook: true, other: false }, 'outlook')).toBe(true)
    expect(shouldReact({ enabled: true, outlook: true, other: false }, 'other')).toBe(false)
    expect(shouldReact({ enabled: false, outlook: true, other: true }, 'outlook')).toBe(false)
  })
  it('sanitizes junk to defaults', () => {
    expect(sanitizePcNotify(null)).toEqual(DEFAULT_PCNOTIFY)
    expect(sanitizePcNotify({ enabled: 'yes', other: true })).toEqual({ ...DEFAULT_PCNOTIFY, other: true })
  })
})

describe('NewNotificationDetector', () => {
  const n = (id: number, app = 'a'): { id: number; app: string } => ({ id, app })
  it('treats the first snapshot as a baseline', () => {
    const d = new NewNotificationDetector()
    expect(d.push([n(1), n(2)])).toEqual([])
    expect(d.push([n(1), n(2), n(3)])).toEqual([n(3)])
    expect(d.push([n(1), n(2), n(3)])).toEqual([])
  })
  it('counts a reused id as new once it was dismissed in between', () => {
    const d = new NewNotificationDetector()
    d.push([n(1)])
    d.push([])
    expect(d.push([n(1)])).toEqual([n(1)])
  })
  it('reset starts a new baseline', () => {
    const d = new NewNotificationDetector()
    d.push([n(1)])
    d.reset()
    expect(d.push([n(1)])).toEqual([])
  })
})

describe('parseListenerLine', () => {
  it('parses poll/status/error and ignores noise', () => {
    expect(parseListenerLine('{"t":"status","value":"Allowed"}')).toEqual({ t: 'status', value: 'Allowed' })
    expect(parseListenerLine('{"t":"poll","items":[{"id":5,"app":"x"},{"id":"bad"}]}')).toEqual({ t: 'poll', items: [{ id: 5, app: 'x' }] })
    expect(parseListenerLine('{"t":"error","message":"boom"}')).toEqual({ t: 'error', message: 'boom' })
    expect(parseListenerLine('garbage')).toBeNull()
  })
  it('handles the single-object and null forms of a PowerShell array', () => {
    expect(parseListenerLine('{"t":"poll","items":{"id":7,"app":"y"}}')).toEqual({ t: 'poll', items: [{ id: 7, app: 'y' }] })
    expect(parseListenerLine('{"t":"poll","items":null}')).toEqual({ t: 'poll', items: [] })
  })
})
