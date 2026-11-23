import { describe, expect, it } from 'vitest'
import { ASK_GAP, ASK_SAME_COOLDOWN, AskGate, DIRTY_REMARK_AT, reactTo } from './ask'

describe('reactTo', () => {
  it('moves to a panel for a page', () => {
    expect(reactTo({ type: 'page', page: 'project' })?.targets).toContain('overview')
    expect(reactTo({ type: 'page', page: 'session' })?.targets).toEqual(['tabs'])
  })
  it('only remarks on a really dirty tree and asks with buttons', () => {
    expect(reactTo({ type: 'git', projectPath: 'C:/p', dirty: DIRTY_REMARK_AT - 1 })).toBeNull()
    const r = reactTo({ type: 'git', projectPath: 'C:/p', dirty: 12 })
    expect(r?.targets).toEqual(['git'])
    expect(r?.line).toBe('dirty')
    expect(r?.ask?.buttons.map((b) => b.action.id)).toEqual(['show-panel', 'dismiss'])
  })
  it('a new todo offers a session with the todo text', () => {
    const r = reactTo({ type: 'todo', projectPath: 'C:/p', text: 'write the readme' })
    const start = r?.ask?.buttons[0].action
    expect(start).toEqual({ id: 'start-session', projectPath: 'C:/p', text: 'write the readme' })
    expect(r?.ask?.text).toContain('write the readme')
  })
  it('long todo text is clipped in the question but not in the action', () => {
    const text = 'x'.repeat(200)
    const r = reactTo({ type: 'todo', projectPath: 'C:/p', text })
    expect(r?.ask?.text.length).toBeLessThan(90)
    expect(r?.ask?.buttons[0].action).toMatchObject({ text })
  })
  it('an error makes it jump', () => {
    expect(reactTo({ type: 'session', phase: 'error' })?.pose).toBe('surprised')
  })
})

describe('AskGate', () => {
  const make = (): { g: AskGate; adv: (ms: number) => void } => {
    let t = 1_000_000
    return { g: new AskGate(() => t), adv: (ms) => (t += ms) }
  }
  it('quiet never asks', () => {
    const { g } = make()
    g.level = 'quiet'
    expect(g.allow('a')).toBe(false)
  })
  it('one question at a time, then the global gap', () => {
    const { g, adv } = make()
    expect(g.allow('a')).toBe(true)
    expect(g.allow('b')).toBe(false) // still open
    g.closed(true)
    expect(g.allow('b')).toBe(false) // gap
    adv(ASK_GAP.normal)
    expect(g.allow('b')).toBe(true)
  })
  it('same key waits for its own cooldown; chatty has a shorter global gap', () => {
    const { g, adv } = make()
    g.level = 'chatty'
    expect(g.allow('a')).toBe(true)
    g.closed(true)
    adv(ASK_GAP.chatty)
    expect(g.allow('a')).toBe(false)
    adv(ASK_SAME_COOLDOWN)
    expect(g.allow('a')).toBe(true)
  })
  it('refusals slow it down, accepting resets', () => {
    const { g, adv } = make()
    expect(g.allow('a')).toBe(true)
    g.closed(false)
    adv(ASK_GAP.normal)
    expect(g.allow('b')).toBe(false) // gap doubled
    adv(ASK_GAP.normal)
    expect(g.allow('b')).toBe(true)
    g.closed(true)
    adv(ASK_GAP.normal)
    expect(g.allow('c')).toBe(true)
  })
})
