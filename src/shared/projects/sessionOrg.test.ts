import { describe, expect, it } from 'vitest'
import {
  arrangeSessions,
  emptyOrg,
  moveItem,
  protectedIds,
  reduceOrg,
  sanitizeOrg,
  searchSessions,
  type OrgEntry,
  type SessionOrg
} from './sessionOrg'

const e = (id: string, lastUsed: number, title = `t-${id}`, firstPrompt?: string): OrgEntry => ({
  sessionId: id,
  title,
  lastUsed,
  ...(firstPrompt ? { firstPrompt } : {})
})
const ids = (l: OrgEntry[]): string[] => l.map((x) => x.sessionId)
const ENTRIES = [e('a', 1), e('b', 2), e('c', 3), e('d', 4)]

const withGroup = (org: SessionOrg, gid = 'g1', name = 'bugfix'): SessionOrg =>
  reduceOrg(org, { type: 'addGroup', groupId: gid, name })

describe('arrangeSessions', () => {
  it('lists unplaced sessions newest first, then the manual loose order', () => {
    const org = { ...emptyOrg(), loose: ['a', 'b'] }
    expect(ids(arrangeSessions(ENTRIES, org).loose)).toEqual(['d', 'c', 'a', 'b'])
  })
  it('puts pinned first in each container and skips ids not in the index', () => {
    let org = withGroup({ ...emptyOrg(), loose: ['a', 'b', 'c', 'd'] })
    org = reduceOrg(org, { type: 'togglePin', id: 'c' })
    org = { ...org, groups: [{ ...org.groups[0], items: ['zzz', 'd'] }], loose: ['a', 'b', 'c'] }
    const r = arrangeSessions(ENTRIES, org)
    expect(ids(r.loose)).toEqual(['c', 'a', 'b'])
    expect(ids(r.groups[0].entries)).toEqual(['d'])
  })
})

describe('reduceOrg', () => {
  it('renames, clears a name with blank, and clamps whitespace', () => {
    let org = reduceOrg(emptyOrg(), { type: 'rename', id: 'a', name: '  fix   login  ' })
    expect(org.names.a).toBe('fix login')
    org = reduceOrg(org, { type: 'rename', id: 'a', name: '   ' })
    expect(org.names.a).toBeUndefined()
  })

  it('toggles pins', () => {
    const org = reduceOrg(emptyOrg(), { type: 'togglePin', id: 'a' })
    expect(org.pinned).toEqual(['a'])
    expect(reduceOrg(org, { type: 'togglePin', id: 'a' }).pinned).toEqual([])
  })

  it('moves into a group, between groups and back out', () => {
    let org = withGroup(withGroup({ ...emptyOrg(), loose: ['a', 'b', 'c'] }, 'g2', 'feature X'))
    org = reduceOrg(org, { type: 'move', id: 'a', to: 'g1', index: 0, displayed: [] })
    expect(org.loose).toEqual(['b', 'c'])
    expect(org.groups.find((g) => g.id === 'g1')?.items).toEqual(['a'])
    org = reduceOrg(org, { type: 'move', id: 'a', to: 'g2', index: 0, displayed: [] })
    expect(org.groups.find((g) => g.id === 'g1')?.items).toEqual([])
    expect(org.groups.find((g) => g.id === 'g2')?.items).toEqual(['a'])
    org = reduceOrg(org, { type: 'move', id: 'a', to: null, index: 1, displayed: ['b', 'c'] })
    expect(org.loose).toEqual(['b', 'a', 'c'])
    expect(org.groups.every((g) => g.items.length === 0)).toBe(true)
  })

  it('reorders within a container and ignores a move to an unknown group', () => {
    let org: SessionOrg = { ...emptyOrg(), loose: ['a', 'b', 'c'] }
    org = reduceOrg(org, { type: 'move', id: 'c', to: null, index: 0, displayed: ['a', 'b', 'c'] })
    expect(org.loose).toEqual(['c', 'a', 'b'])
    // drag 'c' down to the slot before 'b' (slot 2 of the shown list)
    expect(reduceOrg(org, { type: 'move', id: 'c', to: null, index: 2, displayed: ['c', 'a', 'b'] }).loose).toEqual(['a', 'c', 'b'])
    expect(reduceOrg(org, { type: 'move', id: 'c', to: null, index: 3, displayed: ['c', 'a', 'b'] }).loose).toEqual(['a', 'b', 'c'])
    expect(reduceOrg(org, { type: 'move', id: 'a', to: 'nope', index: 0, displayed: [] })).toBe(org)
  })

  it('a drop above pinned sessions lands below them (pinned stay on top)', () => {
    let org: SessionOrg = { ...emptyOrg(), loose: ['a', 'b', 'c'], pinned: ['a'] }
    org = reduceOrg(org, { type: 'move', id: 'c', to: null, index: 0, displayed: ['a', 'b', 'c'] })
    expect(org.loose).toEqual(['a', 'c', 'b'])
    expect(ids(arrangeSessions([e('a', 1), e('b', 2), e('c', 3)], org).loose)).toEqual(['a', 'c', 'b'])
  })

  it('keyboard step swaps within the pin class and stops at the ends', () => {
    let org: SessionOrg = { ...emptyOrg(), loose: ['a', 'b', 'c'], pinned: ['a'] }
    const shown = ['a', 'b', 'c']
    expect(reduceOrg(org, { type: 'step', id: 'b', dir: -1, displayed: shown })).toBe(org)
    org = reduceOrg(org, { type: 'step', id: 'b', dir: 1, displayed: shown })
    expect(org.loose).toEqual(['a', 'c', 'b'])
    expect(reduceOrg(org, { type: 'step', id: 'b', dir: 1, displayed: ['a', 'c', 'b'] })).toBe(org)
  })

  it('keyboard step works inside a group', () => {
    let org = withGroup(emptyOrg())
    org = { ...org, groups: [{ ...org.groups[0], items: ['x', 'y'] }] }
    org = reduceOrg(org, { type: 'step', id: 'y', dir: -1, displayed: ['x', 'y'] })
    expect(org.groups[0].items).toEqual(['y', 'x'])
  })

  it('removing a group returns its sessions to the top of the ungrouped list', () => {
    let org = withGroup({ ...emptyOrg(), loose: ['a', 'b'] })
    org = reduceOrg(org, { type: 'move', id: 'b', to: 'g1', index: 0, displayed: [] })
    org = reduceOrg(org, { type: 'removeGroup', groupId: 'g1' })
    expect(org.groups).toEqual([])
    expect(org.loose).toEqual(['b', 'a'])
  })

  it('adds, renames, collapses and reorders groups; rejects blank names and duplicate ids', () => {
    let org = withGroup(withGroup(withGroup(emptyOrg(), 'g1', 'one'), 'g2', 'two'), 'g3', 'three')
    expect(withGroup(org, 'g1', 'dup')).toBe(org)
    expect(reduceOrg(org, { type: 'addGroup', groupId: 'g4', name: '  ' })).toBe(org)
    org = reduceOrg(org, { type: 'renameGroup', groupId: 'g2', name: 'deux' })
    org = reduceOrg(org, { type: 'toggleCollapse', groupId: 'g2' })
    expect(org.groups[1]).toMatchObject({ name: 'deux', collapsed: true })
    org = reduceOrg(org, { type: 'moveGroup', groupId: 'g3', index: 0 })
    expect(org.groups.map((g) => g.id)).toEqual(['g3', 'g1', 'g2'])
    org = reduceOrg(org, { type: 'moveGroup', groupId: 'g3', index: 99 })
    expect(org.groups.map((g) => g.id)).toEqual(['g1', 'g2', 'g3'])
  })
})

describe('searchSessions', () => {
  const list = [e('a', 1, 'Fix the login bug', 'Fix the login bug where the token expires after an hour'), e('b', 2, 'Add dark theme')]
  it('finds by title, custom name and later words of the first prompt (all terms, any case)', () => {
    const org = reduceOrg(emptyOrg(), { type: 'rename', id: 'b', name: 'Theme work' })
    expect(ids(searchSessions(list, org, 'LOGIN'))).toEqual(['a'])
    expect(ids(searchSessions(list, org, 'token expires'))).toEqual(['a'])
    expect(ids(searchSessions(list, org, 'theme work'))).toEqual(['b'])
    expect(ids(searchSessions(list, org, 'login dark'))).toEqual([])
    expect(ids(searchSessions(list, org, '  '))).toEqual(['a', 'b'])
  })
})

describe('sanitizeOrg', () => {
  it('returns an empty org for junk', () => {
    expect(sanitizeOrg(null)).toEqual(emptyOrg())
    expect(sanitizeOrg('x')).toEqual(emptyOrg())
    expect(sanitizeOrg({ names: [], pinned: 'a', groups: {}, loose: 3 })).toEqual(emptyOrg())
  })
  it('drops bad items, keeps unknown ids, and puts each session in one container only', () => {
    const org = sanitizeOrg({
      names: { a: ' A  name ', b: 5, c: '' },
      pinned: ['a', 'a', 7, 'gone'],
      groups: [
        { id: 'g1', name: 'one', items: ['a', 'b', 'a'] },
        { id: 'g1', name: 'dup', items: [] },
        { id: 'g2', name: '', items: [] },
        { id: 'g3', name: 'three', collapsed: true, items: ['b', 'c'] }
      ],
      loose: ['c', 'd', null]
    })
    expect(org.names).toEqual({ a: 'A name' })
    expect(org.pinned).toEqual(['a', 'gone'])
    expect(org.groups).toEqual([
      { id: 'g1', name: 'one', collapsed: false, items: ['a', 'b'] },
      { id: 'g3', name: 'three', collapsed: true, items: ['c'] }
    ])
    expect(org.loose).toEqual(['d'])
  })
  it('protectedIds covers pinned, named and grouped sessions', () => {
    let org = withGroup({ ...emptyOrg(), loose: ['x'] })
    org = reduceOrg(org, { type: 'togglePin', id: 'p' })
    org = reduceOrg(org, { type: 'rename', id: 'n', name: 'n' })
    org = reduceOrg(org, { type: 'move', id: 'x', to: 'g1', index: 0, displayed: [] })
    expect(new Set(protectedIds(org))).toEqual(new Set(['p', 'n', 'x']))
  })
})

describe('moveItem (tabs)', () => {
  it('moves to the clamped index and returns the same array for no-ops', () => {
    const l = ['a', 'b', 'c']
    expect(moveItem(l, (x) => x === 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(l, (x) => x === 'c', -5)).toEqual(['c', 'a', 'b'])
    expect(moveItem(l, (x) => x === 'b', 1)).toBe(l)
    expect(moveItem(l, (x) => x === 'z', 0)).toBe(l)
  })
})
