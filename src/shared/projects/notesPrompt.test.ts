import { describe, expect, it } from 'vitest'
import { notesPrompt, todoPrompt, todosAsMarkdown } from './notesPrompt'

describe('todosAsMarkdown', () => {
  it('renders a checklist with done state and flattens newlines', () => {
    expect(
      todosAsMarkdown([
        { text: 'fix tray', done: false },
        { text: 'ship\n  installer', done: true }
      ])
    ).toBe('- [ ] fix tray\n- [x] ship installer')
  })
  it('is empty for no todos', () => {
    expect(todosAsMarkdown([])).toBe('')
  })
})

describe('todoPrompt', () => {
  it('uses the plain text for one todo', () => {
    expect(todoPrompt([{ text: ' fix tray ', done: false }])).toBe('Please work on this todo:\n\nfix tray')
  })
  it('uses a checklist for several', () => {
    expect(
      todoPrompt([
        { text: 'a', done: false },
        { text: 'b', done: false }
      ])
    ).toBe('Please work on these todos:\n\n- [ ] a\n- [ ] b')
  })
  it('skips blank items and returns empty for none', () => {
    expect(todoPrompt([{ text: '  ', done: false }])).toBe('')
  })
})

describe('notesPrompt', () => {
  it('wraps trimmed notes and leaves room to type', () => {
    expect(notesPrompt('\n# Ideas\n- x\n')).toBe('Here are my notes for this project:\n\n# Ideas\n- x\n\n')
  })
  it('is empty for blank notes', () => {
    expect(notesPrompt('  \n')).toBe('')
  })
})
