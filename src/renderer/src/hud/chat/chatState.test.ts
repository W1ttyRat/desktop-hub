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

describe('permission events', () => {
  const req = { kind: 'permission_request', requestId: 'r1', toolName: 'Edit', input: '{}', canAlwaysAllow: true } as const
  it('queues requests, ignores duplicates, clears on resolve, tracks mode', () => {
    let s = reduceChat(emptyChat(), req)
    s = reduceChat(s, req)
    s = reduceChat(s, { ...req, requestId: 'r2' })
    expect(s.pending.map((p) => p.requestId)).toEqual(['r1', 'r2'])
    s = reduceChat(s, { kind: 'permission_resolved', requestId: 'r1' })
    expect(s.pending.map((p) => p.requestId)).toEqual(['r2'])
    expect(reduceChat(s, { kind: 'mode', mode: 'plan' }).mode).toBe('plan')
  })
})

describe('rewound', () => {
  it('drops the message and everything after it, also for suffixed history ids', () => {
    const s = [
      { kind: 'user', id: 'a', text: '1' },
      { kind: 'text', id: 'b', text: '2' },
      { kind: 'user', id: 'c:0', text: '3' },
      { kind: 'text', id: 'd', text: '4' }
    ].reduce((st, e) => reduceChat(st, e as Parameters<typeof reduceChat>[1]), emptyChat())
    expect(reduceChat(s, { kind: 'rewound', messageId: 'c' }).items.map((i) => i.id)).toEqual(['a', 'b'])
    expect(reduceChat(s, { kind: 'rewound', messageId: 'x' })).toBe(s)
  })
})

describe('changes card', () => {
  it('adds a card and marks a file reverted', () => {
    const file = { path: 'a.ts', status: 'modified' as const, added: 1, removed: 0, diff: '+x', revertable: true }
    let s = reduceChat(emptyChat(), { kind: 'changes', id: 'c1', files: [file, { ...file, path: 'b.ts' }] })
    s = reduceChat(s, { kind: 'reverted', id: 'c1', path: 'a.ts' })
    const card = s.items[0]
    expect(card?.kind === 'changes' && card.files.map((f) => f.reverted ?? false)).toEqual([true, false])
  })
})
