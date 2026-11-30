// Tests how log lines and hook events from outside sessions show up as tasks, and the hook event parser.
import { beforeEach, describe, expect, it } from 'vitest'
import { TaskTracker } from '../tasks/tracker'
import { HubSessions } from './hubSessions'
import { parseHookEvent } from './hookPipe'
import { EXPIRE_MS, OutsideSessions } from './outsideSessions'
import { parseLogLine, type OutsideSignal } from './parser'

let time: number
let tracker: TaskTracker
let hub: HubSessions
let outside: OutsideSessions
const get = (id = 's1') => tracker.list().find((t) => t.id === `outside:${id}`)
const log = (signal: OutsideSignal, at = time, sessionId = 's1', entrypoint = 'cli'): void =>
  outside.onRecord({ sessionId, cwd: 'C:\\code\\proj', time: at, entrypoint, sidechain: false, signals: [signal] })
const ask = (sessionId = 's1'): void =>
  outside.onPermissionHook({ sessionId, cwd: 'C:\\code\\proj', toolName: 'Bash', input: '{"command":"npm test"}' })

beforeEach(() => {
  time = 1_000_000
  tracker = new TaskTracker(() => time)
  hub = new HubSessions(() => time)
  outside = new OutsideSessions(tracker, (id, e, cwd) => hub.owns(id, e, cwd), () => time)
})

describe('outside sessions', () => {
  it('shows a turn as an outside task: running, then done', () => {
    log({ kind: 'prompt' })
    expect(get()).toMatchObject({ outside: true, kind: 'session', name: 'proj', state: 'running' })
    log({ kind: 'tool', id: 'r', name: 'Read', input: '{"file_path":"C:\\\\a\\\\b.ts"}' })
    expect(get()?.summary).toBe('Reading b.ts')
    log({ kind: 'text', text: 'All good.' })
    log({ kind: 'finish' })
    expect(get()).toMatchObject({ state: 'done', summary: 'All good.' })
  })

  it('shows an error as failed and an interrupt as idle', () => {
    log({ kind: 'prompt' })
    log({ kind: 'error', error: 'API Error' })
    expect(get()).toMatchObject({ state: 'failed', summary: 'API Error' })
    log({ kind: 'prompt' })
    log({ kind: 'interrupted' })
    expect(get()?.state).toBe('idle')
  })

  it('waits on a hook until a later tool result; a line from before the question does not answer it', () => {
    log({ kind: 'prompt' })
    time += 1000
    ask()
    expect(get()).toMatchObject({ state: 'waiting', summary: 'Waiting: allow Bash?' })
    log({ kind: 'tool', id: 'b', name: 'Bash', input: '{}' }, time - 500)
    log({ kind: 'tool_result', ids: ['b'] }, time - 500)
    expect(get()?.state).toBe('waiting')
    log({ kind: 'tool_result', ids: ['b'] }, time + 500)
    expect(get()).toMatchObject({ state: 'running', permission: null })
  })

  it("takes a subagent's tool result as the answer, without listing an unseen session", () => {
    const side = JSON.stringify({
      type: 'user', isSidechain: true, sessionId: 's1', cwd: 'C:\\code\\proj', timestamp: new Date(2_000_000).toISOString(),
      message: { content: [{ type: 'tool_result', content: 'x' }] }
    })
    outside.onRecord(parseLogLine(side)!)
    expect(tracker.list()).toEqual([])
    log({ kind: 'prompt' })
    ask()
    outside.onRecord(parseLogLine(side)!)
    expect(get()).toMatchObject({ state: 'running', permission: null })
    expect(tracker.list()).toHaveLength(1)
  })

  it("keeps waiting when another tool's result arrives", () => {
    const call = (id: string, name: string, input: string): void => log({ kind: 'tool', id, name, input })
    const result = (id: string): void => log({ kind: 'tool_result', ids: [id] })
    log({ kind: 'prompt' })
    ask()
    time += 500
    call('read', 'Read', '{}')
    call('other', 'Bash', '{"command":"ls"}')
    call('asked', 'Bash', '{"command":"npm test"}')
    result('read')
    result('other')
    expect(get()?.state).toBe('waiting')
    result('asked')
    expect(get()?.state).toBe('running')
  })

  it('does not list a session for a stray result or interrupt', () => {
    log({ kind: 'tool_result', ids: ['b'] })
    log({ kind: 'interrupted' })
    expect(tracker.list()).toEqual([])
  })

  it('drops sessions that went quiet', () => {
    log({ kind: 'prompt' })
    time += EXPIRE_MS.running - 1000
    outside.sweep()
    expect(get()).toBeDefined()
    time += 2000
    outside.sweep()
    expect(get()).toBeUndefined()
  })

  it("ignores the hub's own sessions, also before a new tab knows its id", () => {
    hub.open('tab', 'C:/Code/Proj')
    log({ kind: 'prompt' }, time, 'early', 'sdk-ts')
    expect(tracker.list()).toEqual([])
    expect(hub.owns('elsewhere', 'sdk-ts', 'C:\\code\\another')).toBe(false)
    hub.add('tab', 'mine')
    log({ kind: 'prompt' }, time, 'mine', 'sdk-ts')
    ask('mine')
    expect(tracker.list()).toEqual([])
    log({ kind: 'prompt' }, time, 'other', 'sdk-ts')
    expect(get('other')).toBeDefined()
    hub.close('tab')
    log({ kind: 'finish' }, time, 'mine', 'sdk-ts')
    expect(get('mine')).toBeUndefined()
  })
})

describe('parseHookEvent', () => {
  const event = { hook_event_name: 'PermissionRequest', session_id: 's', cwd: 'C:\\p', tool_name: 'Bash', tool_input: { command: 'ls' } }

  it('reads a permission request, with or without a byte order mark', () => {
    const want = { sessionId: 's', cwd: 'C:\\p', toolName: 'Bash', input: '{"command":"ls"}' }
    expect(parseHookEvent(JSON.stringify(event))).toEqual(want)
    expect(parseHookEvent(`\uFEFF${JSON.stringify(event)}`)).toEqual(want)
  })

  it('rejects other events, missing fields and junk', () => {
    expect(parseHookEvent(JSON.stringify({ ...event, hook_event_name: 'Stop' }))).toBeNull()
    expect(parseHookEvent(JSON.stringify({ ...event, session_id: 5 }))).toBeNull()
    expect(parseHookEvent('nope')).toBeNull()
    expect(parseHookEvent('null')).toBeNull()
  })
})
