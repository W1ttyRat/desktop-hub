import { describe, expect, it } from 'vitest'
import { emptyChat, reduceChat, withHistory } from './chatState'

describe('reduceChat', () => {
  it('attaches a tool result to its tool call and tracks cost', () => {
    let s = emptyChat()
    s = reduceChat(s, { kind: 'tool_use', id: 't1', name: 'Read', input: '{}' })
    s = reduceChat(s, { kind: 'tool_result', id: 't1', text: 'abc', isError: false })
    s = reduceChat(s, { kind: 'result', costUsd: 0.5, isError: false })
    expect(s.items).toEqual([{ kind: 'tool', id: 't1', name: 'Read', input: '{}', result: { text: 'abc', isError: false } }])
    expect(s.costUsd).toBe(0.5)
  })

  it('adds a notice for a failed turn', () => {
    const s = reduceChat(emptyChat(), { kind: 'result', costUsd: 1, isError: true, error: 'error_max_turns' })
    expect(s.items[0]).toMatchObject({ kind: 'notice', text: expect.stringContaining('error_max_turns') })
  })

  it('puts resumed history before live events', () => {
    const live = reduceChat(emptyChat(), { kind: 'text', id: 'b', text: 'live' })
    const s = withHistory(live, [{ kind: 'user', id: 'a', text: 'old' }])
    expect(s.items.map((i) => i.id)).toEqual(['a', 'b'])
  })
})
