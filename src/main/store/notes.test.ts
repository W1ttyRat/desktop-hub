import { describe, expect, it } from 'vitest'
import { createNotesStoreOn } from './notes'

describe('notes store', () => {
  it('keeps per-project and scratch docs apart, path-case-insensitive on win', () => {
    let data = {}
    const s = createNotesStoreOn({ get: () => data, set: (v) => (data = v) })
    s.set('C:\Proj\a', { notes: 'hi', todos: [{ id: '1', text: 't', done: true }] })
    s.set(null, { notes: '', todos: [{ id: '2', text: 's', done: false }] })
    expect(s.get('C:\Proj\a').notes).toBe('hi')
    expect(s.get('C:\Proj\b').todos).toEqual([])
    expect(s.get(null).todos[0].text).toBe('s')
  })
})
