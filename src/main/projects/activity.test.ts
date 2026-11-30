import { describe, expect, it } from 'vitest'
import type { GitActivity } from '@shared/projects/projectList'
import { ACTIVITY_TTL_MS, createActivityCache } from './activity'

const git = (lastCommit: number): GitActivity => ({ lastCommit, commitTimes: [], dirty: false })

describe('createActivityCache', () => {
  it('serves the saved cache, reads only stale projects and reports changes', async () => {
    let saved: Record<string, GitActivity> = { a: git(1) }
    let clock = 0
    const reads: string[] = []
    const value: Record<string, number> = { A: 1, B: 2 }
    const cache = createActivityCache(
      { get: () => saved, set: (v) => (saved = v) },
      async (path) => (reads.push(path), git(value[path] ?? 0)),
      () => clock
    )
    const list = [
      { key: 'a', path: 'A' },
      { key: 'b', path: 'B' }
    ]
    expect(cache.get('a')).toEqual(git(1))
    expect(await cache.refresh(list)).toBe(true)
    expect(saved).toEqual({ a: git(1), b: git(2) })

    expect(await cache.refresh(list)).toBe(false)
    expect(reads).toHaveLength(2)

    clock = ACTIVITY_TTL_MS
    expect(await cache.refresh(list)).toBe(false)
    expect(reads).toHaveLength(4)

    clock *= 2
    value.A = 9
    expect(await cache.refresh(list)).toBe(true)
    expect(cache.get('a')).toEqual(git(9))
  })

  it('keeps going when one project fails', async () => {
    const cache = createActivityCache({ get: () => ({}), set: () => {} }, async (path) => {
      if (path === 'bad') throw new Error('boom')
      return git(3)
    })
    expect(await cache.refresh([{ key: 'bad', path: 'bad' }, { key: 'ok', path: 'ok' }])).toBe(true)
    expect(cache.get('ok')).toEqual(git(3))
    expect(cache.get('bad')).toBeUndefined()
  })
})
