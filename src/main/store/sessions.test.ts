import { describe, expect, it } from 'vitest'
import type { SessionIndexEntry } from '@shared/ipc'
import { createSessionIndexOn, MAX_ENTRIES } from './sessions'

describe('session index', () => {
  it('caps at MAX_ENTRIES but never evicts protected ids', () => {
    let data: SessionIndexEntry[] = []
    const idx = createSessionIndexOn({ get: () => data, set: (v) => (data = v) }, () => new Set(['s0']))
    for (let i = 0; i <= MAX_ENTRIES + 5; i++) idx.upsert({ sessionId: `s${i}`, cwd: 'C:\p', title: 't', lastUsed: i })
    expect(data.length).toBe(MAX_ENTRIES + 1)
    expect(idx.get('s0')).toBeDefined()
    expect(idx.get('s1')).toBeUndefined()
    expect(idx.list('c:\P')[0].sessionId).toBe(`s${MAX_ENTRIES + 5}`)
  })
})
