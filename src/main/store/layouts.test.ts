import { describe, expect, it } from 'vitest'
import { createLayoutStoreOn } from './layouts'
import type { Layout } from '@shared/layout'
import { defaultShell } from '@shared/shell'

const mem = (): ReturnType<typeof createLayoutStoreOn> => {
  let v: Record<string, Layout> = {}
  let shell: unknown
  return createLayoutStoreOn({ get: () => v, set: (n) => (v = n), getShell: () => shell, setShell: (n) => (shell = n) })
}

describe('layout store', () => {
  it('saves, reads and resets per page', () => {
    const s = mem()
    expect(s.get('home')).toBeNull()
    s.set('home', { items: [{ id: 'a', x: 0, y: 0, w: 4, h: 3 }], hidden: [] })
    s.set('project', { items: [], hidden: ['x'] })
    expect(s.get('home')?.items).toHaveLength(1)
    s.reset('home')
    expect(s.get('home')).toBeNull()
    expect(s.get('project')?.hidden).toEqual(['x'])
  })
  it('sanitizes the shell and resets it with every page', () => {
    const s = mem()
    expect(s.setShell({ sizes: { aside: 9999 } }).sizes.aside).toBe(520)
    s.set('home', { items: [], hidden: [] })
    expect(s.resetAll()).toEqual(defaultShell())
    expect(s.getShell()).toEqual(defaultShell())
    expect(s.get('home')).toBeNull()
  })
  it('rejects garbage', () => {
    expect(() => mem().set('home', { items: 'x' })).toThrow()
  })
})
