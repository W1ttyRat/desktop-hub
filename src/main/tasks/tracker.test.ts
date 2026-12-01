import { beforeEach, describe, expect, it } from 'vitest'
import type { SessionEvent, SessionEventBody } from '@shared/ipc'
import type { ToastKind } from '@shared/notifications/tasks'
import { TaskTracker, type TaskChange } from './tracker'

let tr: TaskTracker
let toasts: ToastKind[]
let time: number
const ev = (e: SessionEventBody, tabId = 'a'): SessionEvent => ({ ...e, tabId })
const get = (id = 'a') => tr.list().find((t) => t.id === id)

beforeEach(() => {
  time = 100
  toasts = []
  tr = new TaskTracker(() => ++time)
  tr.onChange((c: TaskChange) => {
    if (c.toast) toasts.push(c.toast.kind)
  })
  tr.openSession('a', 'C:\\Users\\me\\proj')
})

describe('session tasks', () => {
  it('starts idle with the project name', () => {
    expect(get()).toMatchObject({ kind: 'session', name: 'proj', state: 'idle' })
  })

  it('follows a turn: running with a live summary, then done with the last text, and toasts the finish', () => {
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    expect(get()).toMatchObject({ state: 'running', summary: 'Thinking…' })
    tr.onSessionEvent(ev({ kind: 'tool_use', id: 't', name: 'Edit', input: JSON.stringify({ file_path: 'C:\\x\\app.ts' }) }))
    expect(get()?.summary).toBe('Editing app.ts')
    tr.onSessionEvent(ev({ kind: 'text', id: '2', text: 'All set.\nmore' }))
    expect(get()?.summary).toBe('All set.')
    tr.onSessionEvent(ev({ kind: 'result', costUsd: 0, isError: false }))
    tr.onSessionEvent(ev({ kind: 'status', status: 'idle' }))
    expect(get()).toMatchObject({ state: 'done', summary: 'All set.' })
    expect(toasts).toEqual(['finished'])
  })

  it('waits on a permission request, exposes it for an inline answer and resumes afterwards', () => {
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    tr.onSessionEvent(ev({ kind: 'permission_request', requestId: 'r1', toolName: 'Bash', input: JSON.stringify({ command: 'npm test' }), canAlwaysAllow: true }))
    expect(get()).toMatchObject({ state: 'waiting', summary: 'Waiting: allow Bash?', permission: { requestId: 'r1', label: 'Running npm test' } })
    expect(toasts).toEqual(['permission'])
    // chatter while waiting does not hide the wait
    tr.onSessionEvent(ev({ kind: 'text', id: '2', text: 'hmm' }))
    expect(get()?.state).toBe('waiting')
    tr.onSessionEvent(ev({ kind: 'permission_resolved', requestId: 'r1' }))
    expect(get()).toMatchObject({ state: 'running', permission: null })
  })

  it('a second request keeps waiting on the first until it is answered', () => {
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    tr.onSessionEvent(ev({ kind: 'permission_request', requestId: 'r1', toolName: 'Bash', input: '{}', canAlwaysAllow: false }))
    tr.onSessionEvent(ev({ kind: 'permission_request', requestId: 'r2', toolName: 'Write', input: '{}', canAlwaysAllow: false }))
    expect(get()?.permission?.requestId).toBe('r1')
    tr.onSessionEvent(ev({ kind: 'permission_resolved', requestId: 'r1' }))
    expect(get()).toMatchObject({ state: 'waiting', permission: { requestId: 'r2' } })
  })

  it('fails on an error result and toasts it', () => {
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    tr.onSessionEvent(ev({ kind: 'result', costUsd: 0, isError: true, error: 'boom' }))
    expect(get()).toMatchObject({ state: 'failed', summary: 'boom' })
    tr.onSessionEvent(ev({ kind: 'status', status: 'idle' }))
    expect(get()?.state).toBe('failed')
    expect(toasts).toEqual(['failed'])
  })

  it('an interrupted turn without a result returns to idle, a new prompt starts again', () => {
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    tr.onSessionEvent(ev({ kind: 'status', status: 'idle' }))
    expect(get()?.state).toBe('idle')
    tr.onSessionEvent(ev({ kind: 'user', id: '2', text: 'again' }))
    expect(get()?.state).toBe('running')
  })

  it('tracks two sessions in parallel and drops a closed one', () => {
    tr.openSession('b', 'C:\\Users\\me\\other')
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'x' }, 'a'))
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'y' }, 'b'))
    tr.onSessionEvent(ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '{}', canAlwaysAllow: false }, 'b'))
    expect(get('a')?.state).toBe('running')
    expect(get('b')?.state).toBe('waiting')
    tr.closeSession('b')
    expect(get('b')).toBeUndefined()
  })

  it('does not emit when nothing changed', () => {
    let n = 0
    tr.onChange(() => n++)
    tr.onSessionEvent(ev({ kind: 'user', id: '1', text: 'go' }))
    const after = n
    tr.onSessionEvent(ev({ kind: 'user', id: '2', text: 'go' }))
    expect(n).toBe(after)
  })
})

describe('dismiss', () => {
  const id = 'cmd|c1|C:\\p'
  it('removes a finished script, ignoring a running one or a stale `since`', () => {
    tr.scriptState({ id, path: 'C:\\p', running: true, exitCode: null }, 'build')
    tr.dismiss(id, get(id)!.since)
    expect(get(id)).toMatchObject({ state: 'running' })
    tr.scriptState({ id, path: 'C:\\p', running: false, exitCode: 1 }, 'build')
    tr.dismiss(id, get(id)!.since - 1)
    expect(get(id)).toMatchObject({ state: 'failed' })
    tr.dismiss(id, get(id)!.since)
    expect(get(id)).toBeUndefined()
  })

  it('puts a failed session back to idle and keeps following it', () => {
    tr.onSessionEvent(ev({ kind: 'result', costUsd: 0, isError: true, error: 'boom' }))
    const failed = tr.list()[0]!
    tr.dismiss(failed.id, failed.since)
    expect(tr.list()[0]).toMatchObject({ state: 'idle', summary: '' })
    tr.onSessionEvent(ev({ kind: 'user', id: '2', text: 'again' }))
    expect(tr.list()[0]).toMatchObject({ state: 'running' })
  })
})

describe('script tasks', () => {
  const id = 'cmd|c1|C:\\p'
  const run = (running: boolean, exitCode: number | null) => ({ id, path: 'C:\\p', running, exitCode })
  it('runs, finishes and fails with exit codes; a stopped script just leaves', () => {
    tr.scriptState(run(true, null), 'build')
    expect(get(id)).toMatchObject({ kind: 'script', state: 'running', summary: 'Running build' })
    tr.scriptState(run(false, 0), 'build')
    expect(get(id)?.state).toBe('done')
    tr.scriptState(run(true, null), 'build')
    tr.scriptState(run(false, 2), 'build')
    expect(get(id)).toMatchObject({ state: 'failed', summary: 'build exited with code 2' })
    expect(toasts).toEqual(['finished', 'failed'])
    tr.scriptState(run(true, null), 'build')
    tr.scriptStopped(id)
    expect(get(id)).toBeUndefined()
  })
})
