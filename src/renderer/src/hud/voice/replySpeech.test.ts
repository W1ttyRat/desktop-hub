import { describe, expect, it } from 'vitest'
import type { SessionEvent, SessionEventBody } from '@shared/ipc'
import { ReplySpeechTracker } from './replySpeech'

const ev = (e: SessionEventBody, tabId = 'a'): SessionEvent => ({ tabId, ...e })
const result = { kind: 'result', costUsd: 0, isError: false } as const

describe('ReplySpeechTracker', () => {
  it('speaks only the last text block of a finished turn, without markdown', () => {
    const t = new ReplySpeechTracker()
    t.feed(ev({ kind: 'user', id: 'u', text: 'hi' }), 'a')
    t.feed(ev({ kind: 'text', id: '1', text: 'Let me look.' }), 'a')
    t.feed(ev({ kind: 'tool_use', id: 't', name: 'Read', input: '{}' }), 'a')
    t.feed(ev({ kind: 'text', id: '2', text: 'All **done**. See `x.ts`.' }), 'a')
    expect(t.feed(ev(result), 'a')).toEqual({ kind: 'speak', text: 'All done. See x.ts.' })
    expect(t.feed(ev(result), 'a')).toBeNull()
  })
  it('stays quiet for background tabs, failed turns and code-only replies', () => {
    const t = new ReplySpeechTracker()
    t.feed(ev({ kind: 'text', id: '1', text: 'hello' }, 'b'), 'a')
    expect(t.feed(ev(result, 'b'), 'a')).toBeNull()
    t.feed(ev({ kind: 'text', id: '2', text: 'hello' }), 'a')
    expect(t.feed(ev({ kind: 'result', costUsd: 0, isError: true, error: 'x' }), 'a')).toBeNull()
    t.feed(ev({ kind: 'text', id: '3', text: '```\ncode\n```' }), 'a')
    expect(t.feed(ev(result), 'a')).toBeNull()
  })
  it('stops speech when the user sends a new prompt in the active tab', () => {
    const t = new ReplySpeechTracker()
    expect(t.feed(ev({ kind: 'user', id: 'u', text: 'again' }), 'a')).toEqual({ kind: 'stop' })
    expect(t.feed(ev({ kind: 'user', id: 'u', text: 'again' }, 'b'), 'a')).toBeNull()
  })
})
