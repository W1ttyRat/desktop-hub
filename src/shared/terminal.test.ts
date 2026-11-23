import { describe, expect, it } from 'vitest'
import { appendReplay, runningCount, sanitizeCommands, termId } from './terminal'

describe('sanitizeCommands', () => {
  it('drops junk, dedupes ids, defaults name', () => {
    const out = sanitizeCommands([
      { id: 'a', name: ' Dev ', command: 'npm run dev', cwd: ' web ' },
      { id: 'a', name: 'dup', command: 'x' },
      { id: 'b', command: '   ' },
      { id: 'c', command: 'ls' },
      null,
      { id: 5, command: 'x' }
    ])
    expect(out).toEqual([
      { id: 'a', name: 'Dev', command: 'npm run dev', cwd: 'web' },
      { id: 'c', name: 'ls', command: 'ls', cwd: '' }
    ])
    expect(sanitizeCommands('nope')).toEqual([])
  })
})

describe('replay + counts', () => {
  it('keeps the tail', () => expect(appendReplay('abcd', 'ef', 4)).toBe('cdef'))
  it('counts running scripts only for the path', () => {
    const runs = [
      { id: '1', path: 'p', commandId: 'a', running: true, exitCode: null },
      { id: '2', path: 'p', commandId: 'b', running: false, exitCode: 0 },
      { id: '3', path: 'p', commandId: null, running: true, exitCode: null },
      { id: '4', path: 'q', commandId: 'a', running: true, exitCode: null }
    ]
    expect(runningCount(runs, 'p')).toBe(1)
  })
  it('ids differ by kind', () => expect(termId('p', null)).not.toBe(termId('p', 'x')))
})
