import { describe, expect, it } from 'vitest'
import { createSessionOrgStoreOn } from './sessionOrg'

describe('session org store', () => {
  it('stores per project (path-case-insensitive), sanitizes, and collects protected ids', () => {
    let data = {}
    const s = createSessionOrgStoreOn({ get: () => data, set: (v) => (data = v) })
    s.set('C:\Proj\A', { names: { a: 'x' }, pinned: ['p', 3], groups: 'bad', loose: [] })
    s.set('C:\Proj\b', { pinned: ['q'] })
    expect(s.get('c:\proj\a')).toEqual({ names: { a: 'x' }, pinned: ['p'], groups: [], loose: [] })
    expect(s.get('C:\Proj\none').pinned).toEqual([])
    expect(s.allProtected()).toEqual(new Set(['a', 'p', 'q']))
  })
})
