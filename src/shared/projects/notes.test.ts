import { describe, expect, it } from 'vitest'
import { addTodo, moveTodo, removeTodo, sanitizeDoc, toggleTodo } from './notes'

describe('notes helpers', () => {
  const base = addTodo(addTodo([], ' a ', '1'), 'b', '2')
  it('adds trimmed, ignores blank', () => {
    expect(base.map((t) => t.text)).toEqual(['a', 'b'])
    expect(addTodo(base, '   ', '3')).toBe(base)
  })
  it('toggles and removes', () => {
    expect(toggleTodo(base, '1')[0].done).toBe(true)
    expect(removeTodo(base, '1').map((t) => t.id)).toEqual(['2'])
  })
  it('moves within bounds only', () => {
    expect(moveTodo(base, '2', -1).map((t) => t.id)).toEqual(['2', '1'])
    expect(moveTodo(base, '1', -1)).toBe(base)
    expect(moveTodo(base, '2', 1)).toBe(base)
  })
  it('sanitizes garbage', () => {
    expect(sanitizeDoc(null)).toEqual({ notes: '', todos: [] })
    expect(sanitizeDoc({ notes: 5, todos: [1, { id: 'x', text: 't', done: 'yes' }, { id: 2 }] })).toEqual({
      notes: '',
      todos: [{ id: 'x', text: 't', done: false }]
    })
  })
})
