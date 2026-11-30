import { describe, expect, it } from 'vitest'
import { appendReplay, DONE_PREFIX, runningCount, sanitizeCommands, scanDone, termId } from './terminal'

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

describe('scanDone', () => {
  const M = (n: number): string => `${DONE_PREFIX}${n}\x07`
  it('passes plain output through', () => expect(scanDone('', 'hello')).toEqual({ text: 'hello', carry: '', exitCode: null }))
  it('strips a marker and reads the code', () =>
    expect(scanDone('', `out\r\n${M(3)}PS> `)).toEqual({ text: 'out\r\nPS> ', carry: '', exitCode: 3 }))
  it('handles a marker split across chunks', () => {
    const a = scanDone('', `x${DONE_PREFIX.slice(0, 5)}`)
    expect(a).toEqual({ text: 'x', carry: DONE_PREFIX.slice(0, 5), exitCode: null })
    const b = scanDone(a.carry, `${DONE_PREFIX.slice(5)}0\x07rest`)
    expect(b).toEqual({ text: 'rest', carry: '', exitCode: 0 })
  })
  it('holds a marker body until its terminator', () => {
    const a = scanDone('', `${DONE_PREFIX}1`)
    expect(a.exitCode).toBeNull()
    expect(scanDone(a.carry, '\x07').exitCode).toBe(1)
  })
  it('does not swallow other escapes', () => expect(scanDone('', '\x1b[31mred').text).toBe('\x1b[31mred'))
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
