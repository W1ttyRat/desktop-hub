import { describe, expect, it } from 'vitest'
import { appendEvent, MAX_EVENTS, parseRequest, sanitizeEvents } from './stats'

describe('sanitizeEvents', () => {
  it('keeps only whitelisted kinds and drops extra fields (no text can sneak in)', () => {
    const out = sanitizeEvents([
      { t: 5, kind: 'poke', project: 'p', text: 'secret prompt' },
      { t: 6, kind: 'keystroke', project: null },
      { t: 'x', kind: 'tool' },
      null
    ])
    expect(out).toEqual([{ t: 5, kind: 'poke', project: 'p' }])
    expect(sanitizeEvents('nope')).toEqual([])
  })
})

describe('appendEvent', () => {
  it('caps the size (oldest out) and drops old events', () => {
    const now = 1_800_000_000_000
    let ev = sanitizeEvents([{ t: 1000, kind: 'tool', project: null }])
    ev = appendEvent(ev, { t: now, kind: 'tool', project: null }, now)
    expect(ev).toHaveLength(1) // the 1000 ms one is older than the age cap
    for (let i = 0; i < MAX_EVENTS + 5; i++) ev = appendEvent(ev, { t: now + i, kind: 'tool', project: null }, now)
    expect(ev).toHaveLength(MAX_EVENTS)
    expect(ev[ev.length - 1].t).toBe(now + MAX_EVENTS + 4)
  })
})

describe('parseRequest', () => {
  it('defaults and validates', () => {
    expect(parseRequest(null)).toEqual({ days: 30, project: null })
    expect(parseRequest({ days: 7, project: 'C:\\a' })).toEqual({ days: 7, project: 'C:\\a' })
    expect(parseRequest({ days: 12345, project: 3 })).toEqual({ days: 30, project: null })
  })
})
