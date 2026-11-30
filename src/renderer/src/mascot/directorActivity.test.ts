import { beforeEach, describe, expect, it } from 'vitest'
import type { Task, TaskState } from '@shared/notifications/tasks'
import { T } from './director'
import { advance, c, d, ev, setup } from './directorHarness'

beforeEach(setup)

describe('6a Claude activity', () => {
  it('thinks while running, talks while text streams, then goes happy and back to idle', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    expect(c.getInputs().state).toBe('thinking')
    d.onSession(ev({ kind: 'text', id: '1', text: 'hi' }))
    expect(c.getInputs().state).toBe('talking')
    advance(T.talkingGrace + 10)
    expect(c.getInputs().state).toBe('thinking')
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    expect(c.getInputs().state).toBe('happy')
    advance(T.happyHold + 10)
    expect(c.getInputs().state).toBe('idle')
  })

  it('is worried while a permission is pending, thinking again once resolved', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    d.onSession(
      ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '', canAlwaysAllow: false })
    )
    expect(c.getInputs().state).toBe('worried')
    d.onSession(ev({ kind: 'permission_resolved', requestId: 'r' }))
    expect(c.getInputs().state).toBe('thinking')
  })

  it('is sad on a failed turn and on session error', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: true, error: 'x' }))
    expect(c.getInputs().state).toBe('sad')
    advance(T.sadHold + 10)
    d.onSession(ev({ kind: 'status', status: 'error', error: 'boom' }))
    expect(c.getInputs().state).toBe('sad')
  })

  it('a busy second tab keeps the mascot busy when the first finishes', () => {
    d.onSession(ev({ kind: 'status', status: 'running', tabId: 'a' }))
    d.onSession(ev({ kind: 'status', status: 'running', tabId: 'b' }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false, tabId: 'a' }))
    expect(c.getInputs().state).toBe('thinking')
  })

  it('ignores sessions when the toggle is off', () => {
    d.setToggle('activity', false)
    d.onSession(ev({ kind: 'status', status: 'running' }))
    expect(c.getInputs().state).toBe('idle')
  })
})

describe('phase 15 cross-project summary', () => {
  const task = (id: string, kind: 'session' | 'script', state: Task['state']): Task => ({
    id, kind, path: `C:\p\${id}`, name: id, state, summary: '', permission: null, since: 0
  })

  it('treats a running script like a busy tab and reacts when it finishes or fails', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    d.onTasks([task('s1', 'script', 'running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('s1', 'script', 'failed')])
    expect(c.getInputs().state).toBe('sad')
    expect(said).toContain('error')
    d.onTasks([task('s1', 'script', 'running')])
    advance(1000)
    d.onTasks([task('s1', 'script', 'done')])
    expect(c.getInputs().state).toBe('happy')
    expect(said).toContain('done')
  })

  it('remarks once when active tasks rise to two or more, across kinds', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    d.onTasks([task('a', 'session', 'running')])
    expect(said).not.toContain('multitask')
    d.onTasks([task('a', 'session', 'running'), task('b', 'script', 'running')])
    d.onTasks([task('a', 'session', 'running'), task('b', 'script', 'waiting')])
    expect(said.filter((x) => x === 'multitask')).toHaveLength(1)
  })

  it('does nothing when the activity layer is off, and forgets scripts that vanished', () => {
    d.setToggle('activity', false)
    d.onTasks([task('s1', 'script', 'running')])
    expect(c.getInputs().state).toBe('idle')
    d.setToggle('activity', true)
    d.onTasks([task('s1', 'script', 'running')])
    d.onTasks([])
    expect(c.getInputs().state).not.toBe('thinking')
  })
})

describe('phase 70 outside sessions', () => {
  const task = (state: TaskState, requestId?: string): Task => ({
    id: 'outside:s', kind: 'session', outside: true, path: 'C:\p', name: 'p', state, summary: '', since: 0,
    permission: requestId ? { requestId, toolName: 'Bash', label: 'x' } : null
  })

  it('thinks, worries while waiting, then goes happy', () => {
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('waiting', 'hook-1')])
    expect(c.getInputs().state).toBe('worried')
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('done')])
    expect(c.getInputs().state).toBe('happy')
  })

  it('wakes a sleeping mascot and lets go when the task disappears', () => {
    advance(T.sleepAfter + 10)
    expect(c.getInputs().state).toBe('sleeping')
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([])
    expect(c.getInputs().state).toBe('idle')
  })

  it('leaves the hub sessions to their event stream', () => {
    d.onTasks([{ ...task('running'), outside: undefined }])
    expect(c.getInputs().state).toBe('idle')
  })
})
