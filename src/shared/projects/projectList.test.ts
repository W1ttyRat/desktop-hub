import { describe, expect, it } from 'vitest'
import type { Project } from '../ipc'
import {
  DEFAULT_LIST_SETTINGS,
  applyFilters,
  buildActivity,
  groupProjects,
  holdGroups,
  isInactive,
  moveInOrder,
  orderProjects,
  sanitizeListSettings,
  sortProjects,
  type ProjectActivity
} from './projectList'

const DAY = 86_400_000
const NOW = 1_000 * DAY
const ago = (days: number): number => NOW - days * DAY

function project(name: string, activity: Partial<ProjectActivity> | null, extra: Partial<Project> = {}): Project {
  return {
    path: `C:\\p\\${name}`,
    name,
    source: 'documents',
    missing: false,
    pinned: false,
    hidden: false,
    activity: activity && { last: null, uses: 0, dirty: false, ...activity },
    ...extra
  }
}
const names = (ps: Project[]): string[] => ps.map((p) => p.name)

describe('buildActivity', () => {
  it('takes the latest of sessions and the last commit, and counts only the last 30 days', () => {
    const a = buildActivity([ago(40), ago(2)], { lastCommit: ago(1), commitTimes: [ago(1), ago(3), ago(31)], dirty: true }, NOW)
    expect(a).toEqual({ last: ago(1), uses: 3, dirty: true })
  })
  it('keeps an old last commit and handles no activity at all', () => {
    expect(buildActivity([], { lastCommit: ago(200), commitTimes: [], dirty: false }, NOW).last).toBe(ago(200))
    expect(buildActivity([], { lastCommit: null, commitTimes: [], dirty: false }, NOW)).toEqual({ last: null, uses: 0, dirty: false })
  })
})

describe('isInactive', () => {
  it('is inactive after N days or with no activity, never while unknown', () => {
    expect(isInactive(project('a', { last: ago(31) }), 30, NOW)).toBe(true)
    expect(isInactive(project('a', { last: ago(30) }), 30, NOW)).toBe(false)
    expect(isInactive(project('a', { last: null }), 30, NOW)).toBe(true)
    expect(isInactive(project('a', null), 30, NOW)).toBe(false)
  })
})

describe('sortProjects', () => {
  const list = [
    project('beta', { last: ago(5), uses: 9 }),
    project('alpha', { last: ago(9), uses: 2 }),
    project('Gamma', { last: ago(1), uses: 2 }),
    project('delta', null)
  ]
  it('sorts by recent activity, use and name', () => {
    expect(names(sortProjects(list, 'recent'))).toEqual(['Gamma', 'beta', 'alpha', 'delta'])
    expect(names(sortProjects(list, 'used'))).toEqual(['beta', 'Gamma', 'alpha', 'delta'])
    expect(names(sortProjects(list, 'name'))).toEqual(['alpha', 'beta', 'delta', 'Gamma'])
  })
  it('follows the manual order, new projects after it by name', () => {
    expect(names(sortProjects(list, 'manual', ['C:\\p\\delta', 'C:\\p\\beta']))).toEqual(['delta', 'beta', 'alpha', 'Gamma'])
  })
})

describe('groups and filters', () => {
  const list = [
    project('old', { last: ago(90) }),
    project('new', { last: ago(1), dirty: true }),
    project('pin-old', { last: ago(90) }, { pinned: true }),
    project('hand', { last: ago(2) }, { source: 'manual' }),
    project('secret', { last: ago(1) }, { hidden: true })
  ]
  const s = DEFAULT_LIST_SETTINGS

  it('puts pinned first and inactive last', () => {
    const g = groupProjects(list.slice(0, 4), s, NOW)
    expect(names(g.pinned)).toEqual(['pin-old'])
    expect(names(g.active)).toEqual(['new', 'hand'])
    expect(names(g.inactive)).toEqual(['old'])
    expect(names(orderProjects(list.slice(0, 4), s, NOW))).toEqual(['pin-old', 'new', 'hand', 'old'])
  })

  it('applies the chips', () => {
    expect(names(applyFilters(list, s, NOW))).toEqual(['old', 'new', 'pin-old', 'hand'])
    expect(names(applyFilters(list, { ...s, activity: 'active' }, NOW))).toEqual(['new', 'hand'])
    expect(names(applyFilters(list, { ...s, activity: 'inactive' }, NOW))).toEqual(['old', 'pin-old'])
    expect(names(applyFilters(list, { ...s, activity: 'inactive', inactiveDays: 100 }, NOW))).toEqual([])
    expect(names(applyFilters(list, { ...s, dirtyOnly: true }, NOW))).toEqual(['new'])
    expect(names(applyFilters(list, { ...s, source: 'manual' }, NOW))).toEqual(['hand'])
    expect(applyFilters(list, { ...s, showHidden: true }, NOW)).toHaveLength(5)
  })

  it('holds positions but shows new data, drops gone and appends new', () => {
    const held = groupProjects([project('a', { last: ago(1) }), project('b', { last: ago(2) }), project('c', { last: ago(3) })], s, NOW)
    const fresh = groupProjects(
      [project('b', { last: ago(0) }), project('a', { last: ago(90) }), project('d', { last: ago(1) })],
      s,
      NOW
    )
    const g = holdGroups(held, fresh)
    expect(names(g.active)).toEqual(['a', 'b', 'd'])
    expect(g.active[0]?.activity?.last).toBe(ago(90))
    expect(g.inactive).toEqual([])
  })
})

describe('moveInOrder', () => {
  it('moves before or after the target', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'c', 'a', false)).toEqual(['c', 'a', 'b'])
    expect(moveInOrder(['a', 'b', 'c'], 'a', 'c', true)).toEqual(['b', 'c', 'a'])
    expect(moveInOrder(['a', 'b'], 'a', 'a', true)).toEqual(['a', 'b'])
    expect(moveInOrder(['a', 'b'], 'x', 'a', true)).toEqual(['a', 'b'])
  })
})

describe('sanitizeListSettings', () => {
  it('falls back on bad values and clamps the days', () => {
    expect(sanitizeListSettings(null)).toEqual(DEFAULT_LIST_SETTINGS)
    expect(sanitizeListSettings({ sort: 'x', inactiveDays: -4, manualOrder: ['a', 5, ''] })).toEqual({
      ...DEFAULT_LIST_SETTINGS,
      inactiveDays: 1,
      manualOrder: ['a']
    })
    expect(sanitizeListSettings({ sort: 'name', activity: 'inactive', inactiveDays: 14, inactiveCollapsed: false })).toMatchObject({
      sort: 'name',
      activity: 'inactive',
      inactiveDays: 14,
      inactiveCollapsed: false
    })
  })
})
