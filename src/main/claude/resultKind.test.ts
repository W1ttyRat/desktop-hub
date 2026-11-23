import { describe, expect, it } from 'vitest'
import { classifyResult } from './resultKind'

describe('classifyResult', () => {
  it('success is ok', () => expect(classifyResult({ subtype: 'success', isError: false }, false)).toEqual({ kind: 'ok' }))
  it('interrupt shows as stopped, not failed', () =>
    expect(classifyResult({ subtype: 'error_during_execution', isError: true }, true)).toEqual({ kind: 'stopped' }))
  it('the same subtype without an interrupt is a real failure', () =>
    expect(classifyResult({ subtype: 'error_during_execution', isError: true }, false)).toEqual({
      kind: 'failed',
      error: 'error_during_execution'
    }))
  it('other errors stay failures even after an interrupt', () =>
    expect(classifyResult({ subtype: 'error_max_turns', isError: true }, true).kind).toBe('failed'))
  it('success with is_error uses the result text', () =>
    expect(classifyResult({ subtype: 'success', isError: true, result: 'boom' }, false)).toEqual({ kind: 'failed', error: 'boom' }))
})
