import { describe, expect, it } from 'vitest'
import { emptyOrg } from '@shared/projects/sessionOrg'
import type { SessionIndexEntry } from '@shared/ipc'
import { buildSwitcher, openTitle, relTime } from './switcherList'

const e = (id: string, title: string, lastUsed: number): SessionIndexEntry => ({ sessionId: id, cwd: 'c', title, lastUsed })
const past = [e('a', 'fix login', 10), e('b', 'add charts', 30), e('c', 'refactor store', 20)]

describe('buildSwitcher', () => {
  it('lists past sessions newest first', () => {
    const r = buildSwitcher({ tabs: [], activeTabId: null, past, org: emptyOrg(), query: '' })
    expect(r.past.map((p) => p.sessionId)).toEqual(['b', 'c', 'a'])
  })
  it('puts pinned sessions first', () => {
    const org = { ...emptyOrg(), pinned: ['a'] }
    const r = buildSwitcher({ tabs: [], activeTabId: null, past, org, query: '' })
    expect(r.past.map((p) => p.sessionId)).toEqual(['a', 'b', 'c'])
    expect(r.past[0].pinned).toBe(true)
  })
  it('lists a session that is open in a tab once, as open', () => {
    const tabs = [{ tabId: 't1', sessionId: 'b', title: 'add charts' }]
    const r = buildSwitcher({ tabs, activeTabId: 't1', past, org: emptyOrg(), query: '' })
    expect(r.open).toEqual([{ tabId: 't1', sessionId: 'b', title: 'add charts', active: true }])
    expect(r.past.map((p) => p.sessionId)).toEqual(['c', 'a'])
  })
  it('filters both lists by query, custom names included', () => {
    const org = { ...emptyOrg(), names: { a: 'Login rework' } }
    const tabs = [{ tabId: 't1', sessionId: null, title: 'New session' }]
    const r = buildSwitcher({ tabs, activeTabId: null, past, org, query: 'login' })
    expect(r.open).toEqual([])
    expect(r.past.map((p) => p.title)).toEqual(['Login rework'])
  })
})

describe('openTitle', () => {
  it('prefers the custom name, then the first prompt', () => {
    const org = { ...emptyOrg(), names: { a: 'Mine' } }
    expect(openTitle('a', 'x', past, org)).toBe('Mine')
    expect(openTitle('zz', '  hello   world ', past, emptyOrg())).toBe('hello world')
    expect(openTitle(null, undefined, past, emptyOrg())).toBe('New session')
  })
})

describe('relTime', () => {
  it('is compact', () => {
    const now = 1_000_000_000
    expect(relTime(now - 5_000, now)).toBe('now')
    expect(relTime(now - 5 * 60_000, now)).toBe('5 min')
    expect(relTime(now - 3 * 3600_000, now)).toBe('3 h')
    expect(relTime(now - 2 * 86400_000, now)).toBe('2 d')
  })
})
